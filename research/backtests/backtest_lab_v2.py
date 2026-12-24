#!/usr/bin/env python3
"""
Research Lab v2 on 180-Day Cache (25 pairs, 100% OKX OI & Taker Volume).
Strict Zero-Lookahead, SL-First, Fee-Adjusted (0.08% round-trip), Portfolio Concurrency Cap,
ATR Trailing Stop (fat-tail capture), Relative Strength vs BTC, and 6-Month OOS Audit.
"""

import bisect
import json
import math
import os
import sys
import time
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf
import backtest_gerchik_lab as lab

CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_lab_v2_180d.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D
FEE_RT_PCT = 0.08


# =============================================================================
# Strict Zero-Lookahead / SL-First Trailing-Stop Simulator (15m execution)
# =============================================================================

def simulate_trade_trail(entry: float, stop_p: float, side: str, sig_ts: int,
                         bars_15m: list, ts_15m: list,
                         rr_mult: float = 0.0, trail_r: float = 2.0,
                         activate_r: float = 1.5, ttl_hours: int = 120) -> dict:
    """
    If rr_mult > 0 and trail_r <= 0: fixed RR target (same as simulate_trade no-BE).
    If trail_r > 0: once max_r >= activate_r (strictly AFTER entry bar), trails stop at
      (peak_r - trail_r) in R units (never moves backward, checked SL-First on every 15m bar!).
      If rr_mult > 0 as well, caps profit at rr_mult; if rr_mult == 0, lets winners run to trail/TTL.
    Strict Zero-Lookahead: entry bar k==i0 only checks initial SL (no TP, no trail activation).
    """
    is_long = (side == "LONG")
    risk = abs(entry - stop_p)
    if risk <= 0 or entry <= 0:
        return {"r": 0.0, "status": "INVALID", "exit_ts": sig_ts, "max_r": 0.0}

    tp_p = (entry + rr_mult * risk) if (rr_mult > 0 and is_long) else (
        (entry - rr_mult * risk) if (rr_mult > 0 and not is_long) else None
    )
    ttl_end = sig_ts + ttl_hours * 3_600_000
    i0 = bisect.bisect_left(ts_15m, sig_ts)
    i1 = bisect.bisect_right(ts_15m, ttl_end - IV_15M)
    if i0 >= len(bars_15m):
        return {"r": 0.0, "status": "NO_DATA", "exit_ts": sig_ts, "max_r": 0.0}

    max_r = 0.0
    eff_sl_r = -1.0  # in R units relative to entry
    last_close = entry
    last_ts = sig_ts
    stop_idx = min(i1, len(bars_15m))

    for k in range(i0, stop_idx):
        b = bars_15m[k]
        h, l, c, bt = b["h"], b["l"], b["c"], b["t"]
        last_close = c
        last_ts = bt

        eff_sl = (entry + eff_sl_r * risk) if is_long else (entry - eff_sl_r * risk)
        if is_long:
            sl_hit = (l <= eff_sl)
            tp_hit = (tp_p is not None) and (h >= tp_p)
            fav_r = (h - entry) / risk
        else:
            sl_hit = (h >= eff_sl)
            tp_hit = (tp_p is not None) and (l <= tp_p)
            fav_r = (entry - l) / risk

        # Strict SL-First
        if sl_hit:
            st = "TP" if eff_sl_r > 0.0 else ("BE" if eff_sl_r == 0.0 else "SL")
            return {"r": eff_sl_r, "status": st, "exit_ts": bt + IV_15M, "max_r": max_r}

        # Entry bar: NO TP and NO trail lock
        if k == i0:
            if fav_r > max_r:
                max_r = fav_r
            continue

        if fav_r > max_r:
            max_r = fav_r
        if trail_r > 0 and max_r >= activate_r:
            new_sl_r = max_r - trail_r
            if new_sl_r > eff_sl_r:
                eff_sl_r = new_sl_r

        if tp_hit:
            return {"r": float(rr_mult), "status": "TP", "exit_ts": bt + IV_15M, "max_r": max_r}

    cur_r = ((last_close - entry) / risk) if is_long else ((entry - last_close) / risk)
    is_eof = last_ts < (ttl_end - 2 * IV_15M)
    return {"r": cur_r, "status": "OPEN_EOF" if is_eof else "TTL", "exit_ts": last_ts + IV_15M, "max_r": max_r}


def apply_portfolio_cap(simmed: list, max_open: int = 3, max_per_bar: int = 2) -> list:
    """
    Enforces:
      - At most 1 open position per (sym, side)
      - At most `max_open` concurrent open positions across the whole portfolio
      - At most `max_per_bar` new entries on the same timestamp, prioritized by `score` descending
    """
    by_ts = {}
    for s in simmed:
        by_ts.setdefault(s["sig_ts"], []).append(s)

    open_pos = []  # list of (exit_ts, sym, side)
    out = []
    for ts in sorted(by_ts.keys()):
        # Prune closed positions strictly <= ts
        open_pos = [p for p in open_pos if p[0] > ts]
        cands = sorted(by_ts[ts], key=lambda x: x.get("score", 0.0), reverse=True)
        added = 0
        for s in cands:
            if len(open_pos) >= max_open or added >= max_per_bar:
                break
            if any(p[1] == s["sym"] and p[2] == s["side"] for p in open_pos):
                continue
            out.append(s)
            open_pos.append((s["sim"]["exit_ts"], s["sym"], s["side"]))
            added += 1
    return out


# =============================================================================
# Precompute BTC 24h Return Map (for Relative Strength vs BTC)
# =============================================================================

def precompute_btc_ret24_1h(btc_1h: list) -> dict:
    out = {}
    for i in range(24, len(btc_1h)):
        c0 = btc_1h[i - 24]["c"]
        if c0 > 0:
            out[btc_1h[i]["t"]] = (btc_1h[i]["c"] / c0 - 1.0) * 100.0
    return out


def precompute_btc_ret24_4h(btc_4h: list) -> dict:
    out = {}
    for i in range(6, len(btc_4h)):
        c0 = btc_4h[i - 6]["c"]
        if c0 > 0:
            out[btc_4h[i]["t"]] = (btc_4h[i]["c"] / c0 - 1.0) * 100.0
    return out


# =============================================================================
# Signal Generators (v2)
# =============================================================================

def generate_v2_signals(cache: dict) -> dict:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    syms = cache["symbols"]
    data = cache["data"]

    btc_tr_1h = lab.precompute_btc_trend_1h(data["BTCUSDT"]["1h"])
    btc_ret24_1h = precompute_btc_ret24_1h(data["BTCUSDT"]["1h"])
    btc_ret24_4h = precompute_btc_ret24_4h(data["BTCUSDT"]["4h"])

    buckets = {
        "A1_BASE_CH24_1H": [],       # Tight 6h base breaking 24h channel + D1 trend
        "A2_BASE_CH24_OI_1H": [],    # A1 + OKX OI rising & taker aligned
        "A3_BASE_CH24_RS_1H": [],    # A1 + Relative Strength vs BTC
        "A4_BASE_CH24_RS_OI_1H": [], # A1 + RS vs BTC + OKX OI rising
        "B1_SQUEEZE_DON20_4H": [],   # 4H volatility squeeze + Donchian-20 breakout + D1 trend
        "B2_SQUEEZE_DON20_OI_4H": [],# B1 + OKX OI rising + RS vs BTC
        "C1_SWEEP_MR_1H": [],        # Overextended (>=1.0*ATR_D1 from EMA50) 24h sweep reversal
        "C2_SWEEP_MR_OI_1H": [],     # C1 + OKX trapped delta / OI flush
    }

    for sym in syms:
        d = data[sym]
        c1h = d["1h"]
        c4h = d["4h"]
        c1d = d["1d"]
        oi4 = d["oi_4h"]
        tk4 = d["taker_4h"]
        if len(c1h) < 100 or len(c4h) < 80 or len(c1d) < 30:
            continue

        d1_info = lab.precompute_d1_levels(c1d)
        atr1h = bgf.calc_atr(c1h, 14)
        cl1h = [x["c"] for x in c1h]
        e50_1h = lab.calc_ema(cl1h, 50)
        vol1h = [x["v"] for x in c1h]
        oi_ts = [x["t"] for x in oi4]
        tk_ts = [x["t"] for x in tk4]

        # ---- 1H Strategies (A1..A4, C1..C2) ----
        cur_day = -1
        day_hi = 0.0
        day_lo = 1e18

        for i in range(55, len(c1h)):
            bar = c1h[i]
            bt = bar["t"]
            sig_ts = bt + IV_1H
            day_t = (bt // IV_1D) * IV_1D

            if day_t != cur_day:
                cur_day = day_t
                day_hi = bar["h"]
                day_lo = bar["l"]
            else:
                if bar["h"] > day_hi:
                    day_hi = bar["h"]
                if bar["l"] < day_lo:
                    day_lo = bar["l"]

            if bt < start_ms or sig_ts > end_ms:
                continue
            di = d1_info.get(day_t)
            if not di:
                continue
            a1d = di["a1d"]
            a1h = atr1h[i]
            price = bar["c"]
            if a1d <= 0 or a1h <= 0 or price <= 0:
                continue

            atr_used = ((day_hi - day_lo) / a1d) * 100.0
            avg_v20 = sum(vol1h[i - 20 : i]) / 20.0
            if bar["v"] < 10_000.0 or avg_v20 <= 0:
                continue
            vr_1h = bar["v"] / avg_v20
            rng_b = bar["h"] - bar["l"]
            if rng_b <= 0:
                continue

            # Relative strength vs BTC over last 24h
            c24_ago = c1h[i - 24]["c"]
            ret24 = (price / c24_ago - 1.0) * 100.0 if c24_ago > 0 else 0.0
            btc_r24 = btc_ret24_1h.get(bt, 0.0)
            rs_vs_btc = ret24 - btc_r24
            btc_tr = btc_tr_1h.get(bt, "FLAT")

            # Strictly closed 4H OKX OI & Taker <= sig_ts - IV_4H
            max_4h_open = sig_ts - IV_4H
            oe = bisect.bisect_right(oi_ts, max_4h_open)
            te = bisect.bisect_right(tk_ts, max_4h_open)
            oi_chg3 = 0.0
            oi_chg1 = 0.0
            if oe >= 4 and oi4[oe - 4]["oi"] > 0 and oi4[oe - 2]["oi"] > 0:
                oi_chg3 = (oi4[oe - 1]["oi"] / oi4[oe - 4]["oi"] - 1.0) * 100.0
                oi_chg1 = (oi4[oe - 1]["oi"] / oi4[oe - 2]["oi"] - 1.0) * 100.0
            tk_buy = tk4[te - 1]["buy"] if te >= 1 else 0.0
            tk_sell = tk4[te - 1]["sell"] if te >= 1 else 0.0

            def add_sig(key, side, stop_p, score, min_sp=0.6, max_sp=3.5):
                sp = abs(price - stop_p) / price * 100.0
                if not (min_sp <= sp <= max_sp):
                    return
                if abs(price - stop_p) < 0.08 * a1d:
                    return
                buckets[key].append({
                    "sym": sym, "rule": key, "side": side, "bt": bt, "sig_ts": sig_ts,
                    "price": price, "stopP": stop_p, "stopPct": sp, "score": score,
                })

            # ---- A: Gerchik 6h Tight Base + 24h Channel Breakout ----
            if atr_used <= 70.0 and vr_1h >= 1.5 and abs(bar["c"] - bar["o"]) / rng_b >= 0.55:
                base6 = c1h[i - 6 : i]
                b_hi = max(x["h"] for x in base6)
                b_lo = min(x["l"] for x in base6)
                hi24 = max(x["h"] for x in c1h[i - 24 : i])
                lo24 = min(x["l"] for x in c1h[i - 24 : i])

                if (b_hi - b_lo) <= 0.45 * a1d:
                    # LONG: base breaks 24h high in D1 uptrend
                    if di["d1_up"] and btc_tr != "DOWN" and bar["c"] > hi24 and c1h[i - 1]["c"] <= hi24:
                        stop_p = b_lo - 0.1 * a1h
                        sc = rs_vs_btc + vr_1h * 2.0 + max(0.0, oi_chg3)
                        add_sig("A1_BASE_CH24_1H", "LONG", stop_p, sc)
                        if oi_chg3 > 0.5 and tk_buy > tk_sell:
                            add_sig("A2_BASE_CH24_OI_1H", "LONG", stop_p, sc)
                        if rs_vs_btc > 1.0:
                            add_sig("A3_BASE_CH24_RS_1H", "LONG", stop_p, sc)
                            if oi_chg3 > 0.5:
                                add_sig("A4_BASE_CH24_RS_OI_1H", "LONG", stop_p, sc)

                    # SHORT: base breaks 24h low in D1 downtrend
                    if di["d1_dn"] and btc_tr != "UP" and bar["c"] < lo24 and c1h[i - 1]["c"] >= lo24:
                        stop_p = b_hi + 0.1 * a1h
                        sc = (-rs_vs_btc) + vr_1h * 2.0 + max(0.0, oi_chg3)
                        add_sig("A1_BASE_CH24_1H", "SHORT", stop_p, sc)
                        if oi_chg3 > 0.5 and tk_sell > tk_buy:
                            add_sig("A2_BASE_CH24_OI_1H", "SHORT", stop_p, sc)
                        if rs_vs_btc < -1.0:
                            add_sig("A3_BASE_CH24_RS_1H", "SHORT", stop_p, sc)
                            if oi_chg3 > 0.5:
                                add_sig("A4_BASE_CH24_RS_OI_1H", "SHORT", stop_p, sc)

            # ---- C: Overextended 24h Liquidity Sweep Mean-Reversion ----
            hi24 = max(x["h"] for x in c1h[i - 24 : i])
            lo24 = min(x["l"] for x in c1h[i - 24 : i])
            dist_ema50 = (price - e50_1h[i]) / a1d
            if dist_ema50 >= 0.9 and bar["h"] > hi24 and bar["c"] < hi24:
                wick_r = (bar["h"] - max(bar["o"], bar["c"])) / rng_b
                if (bar["c"] < bar["o"]) or (wick_r >= 0.45):
                    stop_p = bar["h"] + 0.15 * a1h
                    sc = dist_ema50 * 5.0 + wick_r * 3.0
                    add_sig("C1_SWEEP_MR_1H", "SHORT", stop_p, sc, 0.6, 3.5)
                    if oi_chg1 < -0.3 or (oi_chg1 > 0 and tk_buy > tk_sell):
                        add_sig("C2_SWEEP_MR_OI_1H", "SHORT", stop_p, sc, 0.6, 3.5)

            if dist_ema50 <= -0.9 and bar["l"] < lo24 and bar["c"] > lo24:
                wick_r = (min(bar["o"], bar["c"]) - bar["l"]) / rng_b
                if (bar["c"] > bar["o"]) or (wick_r >= 0.45):
                    stop_p = bar["l"] - 0.15 * a1h
                    sc = (-dist_ema50) * 5.0 + wick_r * 3.0
                    add_sig("C1_SWEEP_MR_1H", "LONG", stop_p, sc, 0.6, 3.5)
                    if oi_chg1 < -0.3 or (oi_chg1 > 0 and tk_sell > tk_buy):
                        add_sig("C2_SWEEP_MR_OI_1H", "LONG", stop_p, sc, 0.6, 3.5)

        # ---- 4H Trend-Following Squeeze + Donchian-20 Breakout (B1, B2) ----
        atr4h = bgf.calc_atr(c4h, 14)
        cl4h = [x["c"] for x in c4h]
        e20_4h = lab.calc_ema(cl4h, 20)
        e50_4h = lab.calc_ema(cl4h, 50)
        # Precompute 4H ATR% width for squeeze percentile
        atr4_pct = [(atr4h[k] / cl4h[k] if cl4h[k] > 0 else 0.0) for k in range(len(c4h))]

        for i in range(65, len(c4h)):
            bar = c4h[i]
            bt = bar["t"]
            sig_ts = bt + IV_4H
            if bt < start_ms or sig_ts > end_ms:
                continue
            day_t = (bt // IV_1D) * IV_1D
            di = d1_info.get(day_t)
            if not di:
                continue
            a1d = di["a1d"]
            a4 = atr4h[i]
            price = bar["c"]
            if a1d <= 0 or a4 <= 0 or price <= 0:
                continue

            # Squeeze: prior bar's ATR% in bottom 40% of last 60 4H bars (10 days)
            win_w = sorted(atr4_pct[i - 60 : i])
            is_squeeze = atr4_pct[i - 1] <= win_w[int(0.40 * len(win_w))]
            if not is_squeeze:
                continue

            hi20 = max(x["h"] for x in c4h[i - 20 : i])
            lo20 = min(x["l"] for x in c4h[i - 20 : i])

            oe = bisect.bisect_right(oi_ts, bt)
            oi_chg3 = 0.0
            if oe >= 4 and oi4[oe - 4]["oi"] > 0:
                oi_chg3 = (oi4[oe - 1]["oi"] / oi4[oe - 4]["oi"] - 1.0) * 100.0

            c6_ago = c4h[i - 6]["c"]
            ret24 = (price / c6_ago - 1.0) * 100.0 if c6_ago > 0 else 0.0
            rs4 = ret24 - btc_ret24_4h.get(bt, 0.0)

            def add_4h(key, side, stop_p, score):
                sp = abs(price - stop_p) / price * 100.0
                if not (0.8 <= sp <= 4.5):
                    return
                buckets[key].append({
                    "sym": sym, "rule": key, "side": side, "bt": bt, "sig_ts": sig_ts,
                    "price": price, "stopP": stop_p, "stopPct": sp, "score": score,
                })

            if di["d1_up"] and e20_4h[i] > e50_4h[i] and bar["c"] > hi20 and c4h[i - 1]["c"] <= hi20:
                stop_p = min(bar["l"], c4h[i - 1]["l"]) - 0.15 * a4
                sc = rs4 + max(0.0, oi_chg3)
                add_4h("B1_SQUEEZE_DON20_4H", "LONG", stop_p, sc)
                if oi_chg3 > 0.5 and rs4 > 0.5:
                    add_4h("B2_SQUEEZE_DON20_OI_4H", "LONG", stop_p, sc)

            if di["d1_dn"] and e20_4h[i] < e50_4h[i] and bar["c"] < lo20 and c4h[i - 1]["c"] >= lo20:
                stop_p = max(bar["h"], c4h[i - 1]["h"]) + 0.15 * a4
                sc = (-rs4) + max(0.0, oi_chg3)
                add_4h("B1_SQUEEZE_DON20_4H", "SHORT", stop_p, sc)
                if oi_chg3 > 0.5 and rs4 < -0.5:
                    add_4h("B2_SQUEEZE_DON20_OI_4H", "SHORT", stop_p, sc)

    return buckets


def run_eval(signals: list, cache: dict, rr_mult: float, trail_r: float,
             activate_r: float, max_open: int, ttl_h: int = 96):
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    simmed = []
    for s in signals:
        sym = s["sym"]
        sim = simulate_trade_trail(
            s["price"], s["stopP"], s["side"], s["sig_ts"],
            cache["data"][sym]["15m"], c15_ts[sym],
            rr_mult=rr_mult, trail_r=trail_r, activate_r=activate_r, ttl_hours=ttl_h,
        )
        fee_r = FEE_RT_PCT / max(s["stopPct"], 0.1)
        rec = dict(s)
        rec["sim"] = sim
        rec["sim_net"] = dict(sim, r=sim["r"] - fee_r)
        simmed.append(rec)

    trades = apply_portfolio_cap(simmed, max_open=max_open, max_per_bar=2)
    sg = bgf.compute_stats(trades, "sim")
    sn = bgf.compute_stats(trades, "sim_net")
    pos_m, m_strs = lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
    st_l = bgf.compute_stats([t for t in trades if t["side"] == "LONG"], "sim_net")
    st_s = bgf.compute_stats([t for t in trades if t["side"] == "SHORT"], "sim_net")
    return trades, sg, sn, pos_m, m_strs, st_l, st_s


def main():
    t0 = time.time()
    with open(CACHE_PATH, "r", encoding="utf-8") as f:
        cache = json.load(f)

    buckets = generate_v2_signals(cache)
    print(f"[GEN v2] Generated in {time.time() - t0:.1f}s:")
    for k, v in buckets.items():
        print(f"  {k:24s}: {len(v):4d} raw")

    configs = [
        ("1:3 no-BE (cap=3)",          3.0, 0.0, 0.0, 3, 96),
        ("1:4 no-BE (cap=3)",          4.0, 0.0, 0.0, 3, 96),
        ("Trail 1.5R @+1.5R (cap=3)",  0.0, 1.5, 1.5, 3, 120),
        ("Trail 2.0R @+2.0R (cap=3)",  0.0, 2.0, 2.0, 3, 120),
    ]
    mr_configs = [
        ("1:2 no-BE (cap=3)",          2.0, 0.0, 0.0, 3, 48),
        ("1:2.5 no-BE (cap=3)",        2.5, 0.0, 0.0, 3, 48),
        ("Trail 1.0R @+1.2R (cap=3)",  0.0, 1.0, 1.2, 3, 48),
    ]

    results = []
    for k, raw in buckets.items():
        cfgs = mr_configs if k.startswith("C") else configs
        for lbl, rr, tr, act, cap, ttl in cfgs:
            trades, sg, sn, pos_m, m_strs, st_l, st_s = run_eval(raw, cache, rr, tr, act, cap, ttl)
            results.append((k, lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s))

    results.sort(key=lambda x: (x[4]["total_r"], x[4]["pf"]), reverse=True)

    lines = [
        "# Лаборатория стратегий v2 (180 дней × 25 пар, PortCap=3, Net после 0.08% комиссий)",
        "",
        "| Стратегия | Выход | Сделок | WR % | Gross R | **Net R** | Net Exp | Net DD | Net PF | Стоп% | +Мес/6 | LONG Net | SHORT Net |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | ---: |",
    ]
    for k, lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s in results:
        lines.append(
            f"| `{k}` | {lbl} | {sn['n']} | {sn['wr']:.1f}% | {sg['total_r']:+.1f}R | "
            f"**{sn['total_r']:+.1f}R** | {sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | "
            f"{bgf.fmt_pf(sn['pf'])} | {sn['avg_stop']:.2f}% | {pos_m}/6 | "
            f"{st_l['total_r']:+.1f}R({st_l['n']}) | {st_s['total_r']:+.1f}R({st_s['n']}) |"
        )

    lines.append("")
    lines.append("## Помесячная Net R стабильность (Топ-12)")
    lines.append("")
    lines.append("| Стратегия | Выход | M1 | M2 | M3 | M4 | M5 | M6 |")
    lines.append("| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for k, lbl, trades, sg, sn, pos_m, m_strs, st_l, st_s in results[:12]:
        lines.append(f"| `{k}` | {lbl} | " + " | ".join(m_strs) + " |")

    md = "\n".join(lines) + "\n"
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write(md)

    print(f"\n[DONE] Saved {REPORT_PATH} in {time.time() - t0:.1f}s\n")
    print("\n".join(lines[2:18]))
    print("\n" + "\n".join(lines[-14:]))


if __name__ == "__main__":
    main()
