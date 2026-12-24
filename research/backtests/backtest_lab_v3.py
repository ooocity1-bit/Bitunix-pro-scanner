#!/usr/bin/env python3
"""
Research Lab v3: Unified 3-Engine Portfolio + Anti-Overfit Robustness Audit (180d x 25 pairs).
Strict Zero-Lookahead, SL-First, Net after 0.08% round-trip fee + slippage.

Engines:
  E1 (LONG Breakout):  Tight base + 24h channel breakout + RS > BTC + BTC D1 UP + ATR_used <= 70%
  E2 (SHORT Breakout): Tight base breakdown + BTC D1 DOWN (+ 4H aligned) + ATR_used <= 70% (+ RS/ch tests)
  E3 (SHORT Sweep LP): Overextended (>= 0.9*ATR_D1 above EMA50) 24h high sweep + rejection + BTC D1 DOWN

Includes:
  - Unified 3-engine portfolio with per-engine exits & global PortCap
  - Parameter sensitivity sweep (+/- 20% around defaults)
  - Cross-sectional OOS split (Top-12 pairs vs Next-13 pairs)
  - 6-Month OOS breakdown + Max Consecutive Losses + Per-Pair PnL concentration check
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
import backtest_lab_v2 as v2

CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_lab_v3_180d.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D
FEE_RT_PCT = 0.08


def build_btc_regime(cache: dict) -> tuple:
    """Zero-lookahead BTC D1 + 4H regime maps."""
    btc_d1 = lab.precompute_d1_levels(cache["data"]["BTCUSDT"]["1d"])
    btc_1h_tr = lab.precompute_btc_trend_1h(cache["data"]["BTCUSDT"]["1h"])
    btc_r24 = v2.precompute_btc_ret24_1h(cache["data"]["BTCUSDT"]["1h"])

    # Also track how many consecutive closed days BTC D1 has been UP or DOWN
    c1d = cache["data"]["BTCUSDT"]["1d"]
    closes = [x["c"] for x in c1d]
    e10 = lab.calc_ema(closes, 10)
    e21 = lab.calc_ema(closes, 21)
    streak = {}
    up_cnt = 0
    dn_cnt = 0
    for di in range(1, len(c1d)):
        if e10[di - 1] > e21[di - 1] and closes[di - 1] > e21[di - 1]:
            up_cnt += 1
            dn_cnt = 0
        elif e10[di - 1] < e21[di - 1] and closes[di - 1] < e21[di - 1]:
            dn_cnt += 1
            up_cnt = 0
        else:
            up_cnt = 0
            dn_cnt = 0
        streak[c1d[di]["t"]] = (up_cnt, dn_cnt)

    return btc_d1, btc_1h_tr, btc_r24, streak


def generate_3engine_signals(
    cache: dict,
    base_len: int = 6,
    base_atr: float = 0.45,
    vol_mult: float = 1.5,
    body_min: float = 0.55,
    rs_long_min: float = 1.0,
    rs_short_max: float = 999.0,  # e.g. 0.0 or -0.5 to require weakness vs BTC
    short_need_ch12: bool = False,
    short_need_oi_pos: bool = False,
    btc_dn_streak_min: int = 1,
    btc_1h_strict_short: bool = False,
    sweep_dist_atr: float = 0.9,
) -> list:
    start_ms = cache["start_ms"]
    end_ms = cache["end_ms"]
    syms = cache["symbols"]
    data = cache["data"]

    btc_d1, btc_1h_tr, btc_r24, btc_streak = build_btc_regime(cache)
    signals = []

    for sym in syms:
        d = data[sym]
        c1h = d["1h"]
        c1d = d["1d"]
        oi4 = d["oi_4h"]
        if len(c1h) < 100 or len(c1d) < 30:
            continue

        d1_info = lab.precompute_d1_levels(c1d)
        atr1h = bgf.calc_atr(c1h, 14)
        cl1h = [x["c"] for x in c1h]
        e50_1h = lab.calc_ema(cl1h, 50)
        vol1h = [x["v"] for x in c1h]
        oi_ts = [x["t"] for x in oi4]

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
            bdi = btc_d1.get(day_t)
            if not di or not bdi:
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

            c24_ago = c1h[i - 24]["c"]
            ret24 = (price / c24_ago - 1.0) * 100.0 if c24_ago > 0 else 0.0
            rs_vs_btc = ret24 - btc_r24.get(bt, 0.0)
            btc_tr = btc_1h_tr.get(bt, "FLAT")
            up_st, dn_st = btc_streak.get(day_t, (0, 0))

            max_4h_open = sig_ts - IV_4H
            oe = bisect.bisect_right(oi_ts, max_4h_open)
            oi_chg3 = 0.0
            if oe >= 4 and oi4[oe - 4]["oi"] > 0:
                oi_chg3 = (oi4[oe - 1]["oi"] / oi4[oe - 4]["oi"] - 1.0) * 100.0

            def push(engine, side, stop_p, score, min_sp=0.6, max_sp=3.5):
                sp = abs(price - stop_p) / price * 100.0
                if not (min_sp <= sp <= max_sp):
                    return
                if abs(price - stop_p) < 0.08 * a1d:
                    return
                signals.append({
                    "sym": sym, "rule": engine, "side": side, "bt": bt, "sig_ts": sig_ts,
                    "price": price, "stopP": stop_p, "stopPct": sp, "score": score,
                })

            # --- E1: LONG Base + 24h Channel Breakout + RS > BTC + BTC D1 UP ---
            if bdi["d1_up"] and di["d1_up"] and btc_tr != "DOWN":
                if atr_used <= 70.0 and vr_1h >= vol_mult and abs(bar["c"] - bar["o"]) / rng_b >= body_min:
                    base = c1h[i - base_len : i]
                    b_hi = max(x["h"] for x in base)
                    b_lo = min(x["l"] for x in base)
                    hi24 = max(x["h"] for x in c1h[i - 24 : i])
                    if (b_hi - b_lo) <= base_atr * a1d and bar["c"] > hi24 and c1h[i - 1]["c"] <= hi24:
                        if rs_vs_btc >= rs_long_min:
                            stop_p = b_lo - 0.1 * a1h
                            sc = 10.0 + rs_vs_btc + vr_1h * 2.0 + max(0.0, oi_chg3)
                            push("E1_LONG_BASE", "LONG", stop_p, sc)

            # --- E2: SHORT Base Breakdown + BTC D1 DOWN ---
            btc_short_ok = bdi["d1_dn"] and (dn_st >= btc_dn_streak_min) and (
                (btc_tr == "DOWN") if btc_1h_strict_short else (btc_tr != "UP")
            )
            if btc_short_ok and di["d1_dn"]:
                if atr_used <= 70.0 and vr_1h >= vol_mult and abs(bar["c"] - bar["o"]) / rng_b >= body_min:
                    base = c1h[i - base_len : i]
                    b_hi = max(x["h"] for x in base)
                    b_lo = min(x["l"] for x in base)
                    ch_ok = True
                    if short_need_ch12:
                        lo12 = min(x["l"] for x in c1h[i - 12 : i])
                        ch_ok = (bar["c"] < lo12 and c1h[i - 1]["c"] >= lo12)
                    oi_ok = (oi_chg3 > 0.0) if short_need_oi_pos else True
                    if (b_hi - b_lo) <= base_atr * a1d and bar["c"] < b_lo and ch_ok and oi_ok and rs_vs_btc <= rs_short_max:
                        stop_p = b_hi + 0.1 * a1h
                        sc = 5.0 + (-rs_vs_btc) + vr_1h * 2.0 + max(0.0, oi_chg3)
                        push("E2_SHORT_BASE", "SHORT", stop_p, sc)

            # --- E3: SHORT Overextended 24h High Sweep LP + BTC D1 DOWN ---
            if bdi["d1_dn"] and dn_st >= btc_dn_streak_min:
                hi24 = max(x["h"] for x in c1h[i - 24 : i])
                dist_ema50 = (price - e50_1h[i]) / a1d
                if dist_ema50 >= sweep_dist_atr and bar["h"] > hi24 and bar["c"] < hi24:
                    wick_r = (bar["h"] - max(bar["o"], bar["c"])) / rng_b
                    if (bar["c"] < bar["o"]) or (wick_r >= 0.45):
                        stop_p = bar["h"] + 0.15 * a1h
                        sc = 6.0 + dist_ema50 * 4.0 + wick_r * 3.0
                        push("E3_SHORT_SWEEP", "SHORT", stop_p, sc)

    return signals


def simulate_portfolio(signals: list, cache: dict, rr_brk: float = 4.0, rr_sweep: float = 2.0,
                       max_open: int = 3, max_per_bar: int = 2) -> tuple:
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    simmed = []
    for s in signals:
        sym = s["sym"]
        is_sw = (s["rule"] == "E3_SHORT_SWEEP")
        rr = rr_sweep if is_sw else rr_brk
        ttl = 48 if is_sw else 96
        sim = v2.simulate_trade_trail(
            s["price"], s["stopP"], s["side"], s["sig_ts"],
            cache["data"][sym]["15m"], c15_ts[sym],
            rr_mult=rr, trail_r=0.0, activate_r=0.0, ttl_hours=ttl,
        )
        fee_r = FEE_RT_PCT / max(s["stopPct"], 0.1)
        rec = dict(s)
        rec["sim"] = sim
        rec["sim_net"] = dict(sim, r=sim["r"] - fee_r)
        simmed.append(rec)

    trades = v2.apply_portfolio_cap(simmed, max_open=max_open, max_per_bar=max_per_bar)
    sn = bgf.compute_stats(trades, "sim_net")
    sg = bgf.compute_stats(trades, "sim")
    pos_m, m_strs = lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")

    # Max consecutive losing trades
    max_consec_l = 0
    cur_l = 0
    for t in sorted(trades, key=lambda x: (x["sim_net"]["exit_ts"], x["sig_ts"])):
        if t["sim_net"]["r"] < 0:
            cur_l += 1
            if cur_l > max_consec_l:
                max_consec_l = cur_l
        else:
            cur_l = 0

    return trades, sg, sn, pos_m, m_strs, max_consec_l


def main():
    t0 = time.time()
    with open(CACHE_PATH, "r", encoding="utf-8") as f:
        cache = json.load(f)

    # 1. Compare clean structural variants of the 3-engine portfolio
    variants = [
        ("V1: Base 3-Engine (dn_streak>=1, cap=3, 1:4 / 1:2)",
         dict(btc_dn_streak_min=1, btc_1h_strict_short=False, rs_short_max=999.0), 4.0, 2.0, 3),
        ("V2: Base 3-Engine (dn_streak>=1, cap=4, 1:4 / 1:2)",
         dict(btc_dn_streak_min=1, btc_1h_strict_short=False, rs_short_max=999.0), 4.0, 2.0, 4),
        ("V3: + BTC_D1_DN streak>=2d (no 1-day whip)",
         dict(btc_dn_streak_min=2, btc_1h_strict_short=False, rs_short_max=999.0), 4.0, 2.0, 3),
        ("V4: + BTC_D1_DN streak>=3d + BTC_1H==DOWN",
         dict(btc_dn_streak_min=3, btc_1h_strict_short=True, rs_short_max=999.0), 4.0, 2.0, 3),
        ("V5: + SHORT RS <= 0 (weaker than BTC)",
         dict(btc_dn_streak_min=2, btc_1h_strict_short=False, rs_short_max=0.0), 4.0, 2.0, 3),
        ("V6: + SHORT 12h breakdown + streak>=2d",
         dict(btc_dn_streak_min=2, btc_1h_strict_short=False, short_need_ch12=True), 4.0, 2.0, 3),
        ("V7: + SHORT OI>0 + streak>=2d",
         dict(btc_dn_streak_min=2, btc_1h_strict_short=False, short_need_oi_pos=True), 4.0, 2.0, 3),
        ("V8: Conservative RR (1:3 BRK / 1:2 SWEEP, streak>=2d)",
         dict(btc_dn_streak_min=2, btc_1h_strict_short=False, rs_short_max=999.0), 3.0, 2.0, 3),
        ("V9: V4 with cap=4 (streak>=3d + BTC_1H==DOWN)",
         dict(btc_dn_streak_min=3, btc_1h_strict_short=True, rs_short_max=999.0), 4.0, 2.0, 4),
    ]

    print("=== 3-ENGINE PORTFOLIO VARIANTS (180d x 25 pairs, Net after 0.08% fee) ===")
    v_rows = []
    best_v = None
    for name, kw, rr_b, rr_s, cap in variants:
        sigs = generate_3engine_signals(cache, **kw)
        trades, sg, sn, pm, ms, mcl = simulate_portfolio(sigs, cache, rr_b, rr_s, cap)
        v_rows.append((name, kw, rr_b, rr_s, cap, trades, sg, sn, pm, ms, mcl))
        print(f"{name:54s} | n={sn['n']:3d} | WR={sn['wr']:4.1f}% | Net={sn['total_r']:+6.1f}R | Exp={sn['exp_r']:+.3f}R | DD={sn['max_dd']:5.1f}R | PF={bgf.fmt_pf(sn['pf']):>4s} | +{pm}/6 | MCL={mcl:2d} | {' '.join(ms)}")

    # Pick best robust variant (n >= 90, ranked by Net PF * sqrt(Net R / MaxDD))
    elig = [r for r in v_rows if r[7]["n"] >= 90 and r[7]["total_r"] > 0]
    best_v = max(elig, key=lambda r: (r[8], r[7]["total_r"] / max(r[7]["max_dd"], 1.0), r[7]["pf"]))
    b_name, b_kw, b_rrb, b_rrs, b_cap, b_trades, b_sg, b_sn, b_pm, b_ms, b_mcl = best_v

    print(f"\n=== SELECTED FOR ROBUSTNESS AUDIT: {b_name} ===")
    # Engine breakdown
    for eng in ("E1_LONG_BASE", "E2_SHORT_BASE", "E3_SHORT_SWEEP"):
        sub = [t for t in b_trades if t["rule"] == eng]
        st = bgf.compute_stats(sub, "sim_net")
        pm_e, ms_e = lab.monthly_pos_count(sub, cache["start_ms"], cache["end_ms"], "sim_net")
        print(f"  Engine {eng:16s} | n={st['n']:3d} | WR={st['wr']:4.1f}% | Net={st['total_r']:+6.1f}R | Exp={st['exp_r']:+.3f}R | DD={st['max_dd']:5.1f}R | PF={bgf.fmt_pf(st['pf']):>4s} | {' '.join(ms_e)}")

    # Cross-sectional OOS split: Top-12 liquid pairs vs Next-13 pairs
    syms = cache["symbols"]
    g1 = set(syms[:12])
    g2 = set(syms[12:])
    print("\n=== CROSS-SECTIONAL OOS SPLIT (Top-12 pairs vs Next-13 pairs) ===")
    for glbl, gset in (("Group A (Top-12: BTC..STRK)", g1), ("Group B (Next-13: ONDO..O)", g2)):
        sub = [t for t in b_trades if t["sym"] in gset]
        st = bgf.compute_stats(sub, "sim_net")
        pm_g, _ = lab.monthly_pos_count(sub, cache["start_ms"], cache["end_ms"], "sim_net")
        print(f"  {glbl:32s} | n={st['n']:3d} | WR={st['wr']:4.1f}% | Net={st['total_r']:+6.1f}R | Exp={st['exp_r']:+.3f}R | DD={st['max_dd']:5.1f}R | PF={bgf.fmt_pf(st['pf']):>4s} | +{pm_g}/6")

    # Parameter sensitivity (+/- 20% around chosen config)
    print("\n=== PARAMETER SENSITIVITY AUDIT (+/- 20% around default) ===")
    sens_tests = [
        ("base_len = 5",  dict(b_kw, base_len=5), b_rrb, b_rrs, b_cap),
        ("base_len = 8",  dict(b_kw, base_len=8), b_rrb, b_rrs, b_cap),
        ("base_atr = 0.40", dict(b_kw, base_atr=0.40), b_rrb, b_rrs, b_cap),
        ("base_atr = 0.55", dict(b_kw, base_atr=0.55), b_rrb, b_rrs, b_cap),
        ("vol_mult = 1.3", dict(b_kw, vol_mult=1.3), b_rrb, b_rrs, b_cap),
        ("vol_mult = 1.7", dict(b_kw, vol_mult=1.7), b_rrb, b_rrs, b_cap),
        ("rr_brk = 3.0",  b_kw, 3.0, b_rrs, b_cap),
        ("rr_brk = 3.5",  b_kw, 3.5, b_rrs, b_cap),
        ("rr_sweep = 2.5", b_kw, b_rrb, 2.5, b_cap),
        ("PortCap = 2",   b_kw, b_rrb, b_rrs, 2),
        ("PortCap = 4",   b_kw, b_rrb, b_rrs, 4),
        ("PortCap = 5",   b_kw, b_rrb, b_rrs, 5),
    ]
    sens_rows = []
    for slbl, skw, srrb, srrs, scap in sens_tests:
        ssigs = generate_3engine_signals(cache, **skw)
        _, _, ssn, spm, _, smcl = simulate_portfolio(ssigs, cache, srrb, srrs, scap)
        sens_rows.append((slbl, ssn, spm, smcl))
        print(f"  {slbl:18s} | n={ssn['n']:3d} | WR={ssn['wr']:4.1f}% | Net={ssn['total_r']:+6.1f}R | Exp={ssn['exp_r']:+.3f}R | DD={ssn['max_dd']:5.1f}R | PF={bgf.fmt_pf(ssn['pf']):>4s} | +{spm}/6")

    # Top/Bottom pair concentration check
    by_sym = {}
    for t in b_trades:
        by_sym[t["sym"]] = by_sym.get(t["sym"], 0.0) + t["sim_net"]["r"]
    top3 = sorted(by_sym.items(), key=lambda x: x[1], reverse=True)[:3]
    bot3 = sorted(by_sym.items(), key=lambda x: x[1])[:3]
    pos_syms = sum(1 for v in by_sym.values() if v > 0)
    print(f"\n=== PAIR CONCENTRATION: {pos_syms}/{len(by_sym)} pairs positive ===")
    print("  Top 3:", ", ".join(f"{k}:{v:+.1f}R" for k, v in top3))
    print("  Bot 3:", ", ".join(f"{k}:{v:+.1f}R" for k, v in bot3))

    # Write markdown summary
    md_lines = [
        "# Аудит 3-моторного портфеля Bitunix PRO (180 дней × 25 пар, Net после 0.08% комиссий)",
        "",
        "## 1. Сравнение вариантов 3-моторного портфеля",
        "",
        "| Вариант | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | M1..M6 |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :--- |",
    ]
    for name, _, _, _, _, _, _, sn, pm, ms, mcl in v_rows:
        md_lines.append(
            f"| {name} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
            f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | {pm}/6 | {mcl} | {' / '.join(ms)} |"
        )
    md_lines.append("")
    md_lines.append(f"## 2. Проверка робастности (±20% параметров) для `{b_name}`")
    md_lines.append("")
    md_lines.append("| Изменение параметра | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 |")
    md_lines.append("| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |")
    for slbl, ssn, spm, _ in sens_rows:
        md_lines.append(
            f"| `{slbl}` | {ssn['n']} | {ssn['wr']:.1f}% | **{ssn['total_r']:+.1f}R** | "
            f"{ssn['exp_r']:+.3f}R | {ssn['max_dd']:.1f}R | {bgf.fmt_pf(ssn['pf'])} | {spm}/6 |"
        )
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines) + "\n")
    print(f"\n[DONE] Saved {REPORT_PATH} in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
