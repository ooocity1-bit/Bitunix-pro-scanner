#!/usr/bin/env python3
"""
BTCUSDT PRO Deep Quantitative Audit & Adaptation Lab (180d IS/OOS + 30d)
Strict Zero-Lookahead | 15m SL-First Intrabar Eval | Net AFTER 0.08% RT Fee
"""
import json, math, os, datetime
from collections import defaultdict

BASE_DIR = "/Users/eduard/Desktop/Voronka Bitunix"
FEE_RT = 0.0008  # 0.08% round-trip taker fee

def ts_to_str(ms):
    return datetime.datetime.fromtimestamp(ms / 1000.0, datetime.UTC).strftime("%Y-%m-%d %H:%M")

def calc_ema(vals, period):
    if not vals:
        return []
    k = 2.0 / (period + 1.0)
    out = [vals[0]]
    for v in vals[1:]:
        out.append(v * k + out[-1] * (1.0 - k))
    return out

def calc_atr(candles, period=14):
    n = len(candles)
    if n == 0:
        return []
    trs = []
    for i in range(n):
        h, l = candles[i]["h"], candles[i]["l"]
        if i == 0:
            trs.append(h - l)
        else:
            pc = candles[i - 1]["c"]
            trs.append(max(h - l, abs(h - pc), abs(l - pc)))
    out = []
    for i in range(n):
        if i < period:
            out.append(sum(trs[: i + 1]) / (i + 1))
        else:
            out.append((out[-1] * (period - 1) + trs[i]) / period)
    return out

def lux_bias_series(candles, swing_len=5):
    """Zero-lookahead LuxAlgo swing bias (+1 UP, -1 DN, 0 neutral) at each closed bar i."""
    n = len(candles)
    out = [0] * n
    last_hi = None
    last_lo = None
    bias = 0
    for i in range(n):
        # Confirmed pivot at p = i - swing_len (uses bars up to i, zero lookahead)
        p = i - swing_len
        if p >= swing_len:
            h_win = [candles[j]["h"] for j in range(p - swing_len, p + swing_len + 1)]
            l_win = [candles[j]["l"] for j in range(p - swing_len, p + swing_len + 1)]
            if candles[p]["h"] == max(h_win):
                last_hi = candles[p]["h"]
            if candles[p]["l"] == min(l_win):
                last_lo = candles[p]["l"]
        c = candles[i]["c"]
        if last_hi is not None and c > last_hi:
            bias = 1
        elif last_lo is not None and c < last_lo:
            bias = -1
        out[i] = bias
    return out

def build_time_index(candles):
    return [c["t"] for c in candles]

def last_closed_idx(ts_list, target_ts, bar_ms):
    """Return index of last bar whose close time (t + bar_ms) <= target_ts."""
    # Binary search
    lo, hi = 0, len(ts_list) - 1
    ans = -1
    while lo <= hi:
        mid = (lo + hi) // 2
        if ts_list[mid] + bar_ms <= target_ts:
            ans = mid
            lo = mid + 1
        else:
            hi = mid - 1
    return ans

def first_bar_after(ts_list, target_ts):
    """Return index of first 15m bar with t >= target_ts."""
    lo, hi = 0, len(ts_list) - 1
    ans = len(ts_list)
    while lo <= hi:
        mid = (lo + hi) // 2
        if ts_list[mid] >= target_ts:
            ans = mid
            hi = mid - 1
        else:
            lo = mid + 1
    return ans

def eval_trade_15m(c15, ts15, entry_ts, direction, entry_p, stop_p, rr, ttl_hours, use_be=False, be_trig=1.2):
    """Strict 15m SL-First evaluation starting at first 15m bar with t >= entry_ts."""
    risk = abs(entry_p - stop_p)
    if risk <= 0 or entry_p <= 0:
        return None
    stop_frac = risk / entry_p
    fee_r = FEE_RT / stop_frac
    tp_p = entry_p + rr * risk if direction == "LONG" else entry_p - rr * risk
    be_p = entry_p + be_trig * risk if direction == "LONG" else entry_p - be_trig * risk

    idx0 = first_bar_after(ts15, entry_ts)
    max_bars = int(ttl_hours * 4)
    end_idx = min(len(c15), idx0 + max_bars)
    if idx0 >= len(c15):
        return None

    cur_sl = stop_p
    be_hit = False
    for j in range(idx0, end_idx):
        b = c15[j]
        if direction == "LONG":
            # SL-First!
            if b["l"] <= cur_sl:
                r_gross = 0.0 if be_hit else -1.0
                return {"res": "BE" if be_hit else "SL", "r": r_gross - fee_r, "exit_ts": b["t"] + 900000, "bars": j - idx0 + 1}
            if b["h"] >= tp_p:
                return {"res": "TP", "r": rr - fee_r, "exit_ts": b["t"] + 900000, "bars": j - idx0 + 1}
            if use_be and (not be_hit) and b["h"] >= be_p:
                be_hit = True
                cur_sl = entry_p
        else:
            if b["h"] >= cur_sl:
                r_gross = 0.0 if be_hit else -1.0
                return {"res": "BE" if be_hit else "SL", "r": r_gross - fee_r, "exit_ts": b["t"] + 900000, "bars": j - idx0 + 1}
            if b["l"] <= tp_p:
                return {"res": "TP", "r": rr - fee_r, "exit_ts": b["t"] + 900000, "bars": j - idx0 + 1}
            if use_be and (not be_hit) and b["l"] <= be_p:
                be_hit = True
                cur_sl = entry_p

    # TTL exit at last bar close
    last_c = c15[end_idx - 1]["c"]
    r_gross = ((last_c - entry_p) / risk) if direction == "LONG" else ((entry_p - last_c) / risk)
    return {"res": "TTL", "r": r_gross - fee_r, "exit_ts": c15[end_idx - 1]["t"] + 900000, "bars": end_idx - idx0}

def summarize_trades(trades):
    n = len(trades)
    if n == 0:
        return {"n": 0, "w": 0, "l": 0, "wr": 0.0, "net": 0.0, "pf": 0.0, "dd": 0.0, "avg": 0.0}
    wins = [t["r"] for t in trades if t["r"] > 0]
    losses = [-t["r"] for t in trades if t["r"] <= 0]
    net = sum(t["r"] for t in trades)
    gp = sum(wins)
    gl = sum(losses)
    pf = (gp / gl) if gl > 1e-9 else (99.9 if gp > 0 else 0.0)
    eq = 0.0
    peak = 0.0
    dd = 0.0
    for t in trades:
        eq += t["r"]
        if eq > peak:
            peak = eq
        if peak - eq > dd:
            dd = peak - eq
    wr = len(wins) / n * 100.0
    return {"n": n, "w": len(wins), "l": len(losses), "wr": wr, "net": net, "pf": min(pf, 99.9), "dd": dd, "avg": net / n}

def main():
    with open(os.path.join(BASE_DIR, "backtest_cache_180d.json")) as f:
        btc = json.load(f)["data"]["BTCUSDT"]

    c1d = btc["1d"]
    c4h = btc["4h"]
    c1h = btc["1h"]
    c15 = btc["15m"]
    oi4 = btc["oi_4h"]
    tk4 = btc["taker_4h"]

    ts1d = build_time_index(c1d)
    ts4h = build_time_index(c4h)
    ts1h = build_time_index(c1h)
    ts15 = build_time_index(c15)

    # Precompute indicators
    # 1D
    d1_c = [x["c"] for x in c1d]
    d1_ema20 = calc_ema(d1_c, 20)
    d1_ema50 = calc_ema(d1_c, 50)
    d1_atr14 = calc_atr(c1d, 14)
    d1_lux5 = lux_bias_series(c1d, 5)
    # D1 consecutive down/up days by EMA20 vs EMA50 or close vs EMA20
    d1_dn_days = [0] * len(c1d)
    d1_up_days = [0] * len(c1d)
    for i in range(len(c1d)):
        dn = (c1d[i]["c"] < d1_ema20[i]) and (d1_ema20[i] <= d1_ema50[i])
        up = (c1d[i]["c"] > d1_ema20[i]) and (d1_ema20[i] >= d1_ema50[i])
        d1_dn_days[i] = (d1_dn_days[i - 1] + 1) if (dn and i > 0) else (1 if dn else 0)
        d1_up_days[i] = (d1_up_days[i - 1] + 1) if (up and i > 0) else (1 if up else 0)

    # 4H
    h4_c = [x["c"] for x in c4h]
    h4_ema20 = calc_ema(h4_c, 20)
    h4_ema50 = calc_ema(h4_c, 50)
    h4_atr14 = calc_atr(c4h, 14)
    h4_lux25 = lux_bias_series(c4h, 25)
    h4_lux10 = lux_bias_series(c4h, 10)
    h4_lux5 = lux_bias_series(c4h, 5)

    # OI 4H regime map by timestamp (wave 20 bars, same as scanner)
    oi_map = {}
    oi_chg_map = {}
    for i in range(20, len(oi4)):
        t = oi4[i]["t"]
        o0 = oi4[i - 20]["oi"]
        o1 = oi4[i]["oi"]
        chg = (o1 - o0) / o0 * 100.0 if o0 > 0 else 0.0
        # find matching 4h price change
        j4 = last_closed_idx(ts4h, t + 14400000, 14400000)
        pchg = 0.0
        if j4 >= 20:
            pchg = (c4h[j4]["c"] - c4h[j4 - 20]["c"]) / c4h[j4 - 20]["c"] * 100.0
        if chg > 1.0 and pchg > 0.5:
            reg = "NEW_LONGS"
        elif chg > 1.0 and pchg < -0.5:
            reg = "NEW_SHORTS"
        elif chg < -1.0 and pchg < -0.5:
            reg = "LONG_LIQ"
        elif chg < -1.0 and pchg > 0.5:
            reg = "SHORT_SQUEEZE"
        else:
            reg = "NEUTRAL"
        oi_map[t] = reg
        oi_chg_map[t] = chg

    # Taker 4H CVD (sum of last 6 bars = 24h net buy-sell)
    tk_cvd_map = {}
    for i in range(6, len(tk4)):
        t = tk4[i]["t"]
        b_sum = sum(tk4[k]["buy"] for k in range(i - 5, i + 1))
        s_sum = sum(tk4[k]["sell"] for k in range(i - 5, i + 1))
        tot = b_sum + s_sum
        tk_cvd_map[t] = (b_sum - s_sum) / tot if tot > 0 else 0.0

    # 1H
    h1_c = [x["c"] for x in c1h]
    h1_ema20 = calc_ema(h1_c, 20)
    h1_ema50 = calc_ema(h1_c, 50)
    h1_atr14 = calc_atr(c1h, 14)

    # Window boundaries (ms)
    end_ms = c1d[-1]["t"] + 86400000
    start_180_ms = c1d[-180]["t"]
    oos_start_ms = c1d[-60]["t"]
    d30_start_ms = c1d[-30]["t"]
    print(f"Windows: 180d={ts_to_str(start_180_ms)} | OOS60={ts_to_str(oos_start_ms)} | 30d={ts_to_str(d30_start_ms)} | End={ts_to_str(end_ms)}")

    def run_sim(signals, direction, rr, ttl_h, use_be=False, be_trig=1.2):
        """signals: list of (close_ts, entry_p, stop_p, tag)"""
        trades = []
        busy_until = 0
        for sig_ts, ep, sp, tag in signals:
            if sig_ts < start_180_ms or sig_ts < busy_until:
                continue
            res = eval_trade_15m(c15, ts15, sig_ts, direction, ep, sp, rr, ttl_h, use_be=use_be, be_trig=be_trig)
            if res is None:
                continue
            busy_until = res["exit_ts"]
            res["entry_ts"] = sig_ts
            res["ep"] = ep
            res["sp"] = sp
            res["stop_pct"] = abs(ep - sp) / ep * 100.0
            res["tag"] = tag
            trades.append(res)
        return trades

    # ---------------- SIGNAL GENERATORS ----------------
    # Helper: 1H FVG generator (LuxAlgo style, Zero-Lookahead)
    def gen_1h_fvg(direction, gate_fn, swing_len=50, stop_lo=0.35, stop_hi=2.5, max_age=24, pd_thresh=0.5):
        sigs = []
        fvgs = []  # list of dict: {hi, lo, bar_i}
        for i in range(60, len(c1h)):
            # detect new FVG formed at bar i (uses i-2, i-1, i)
            if direction == "SHORT":
                if c1h[i]["h"] < c1h[i - 2]["l"]:
                    gap = (c1h[i - 2]["l"] - c1h[i]["h"]) / c1h[i]["c"] * 100.0
                    if gap >= 0.08:
                        fvgs.append({"lo": c1h[i]["h"], "hi": c1h[i - 2]["l"], "i": i})
            else:
                if c1h[i]["l"] > c1h[i - 2]["h"]:
                    gap = (c1h[i]["l"] - c1h[i - 2]["h"]) / c1h[i]["c"] * 100.0
                    if gap >= 0.08:
                        fvgs.append({"lo": c1h[i - 2]["h"], "hi": c1h[i]["l"], "i": i})
            # prune old/invalidated fvgs
            fvgs = [g for g in fvgs if (i - g["i"]) <= max_age]
            bar = c1h[i]
            close_ts = bar["t"] + 3600000
            if not gate_fn(close_ts, i):
                continue
            # Premium/Discount over swing_len
            win = c1h[i - swing_len + 1 : i + 1]
            w_hi = max(x["h"] for x in win)
            w_lo = min(x["l"] for x in win)
            if w_hi <= w_lo:
                continue
            pd_pos = (bar["c"] - w_lo) / (w_hi - w_lo)
            # Check retest of any active FVG (formed strictly before i)
            matched = None
            for g in reversed(fvgs):
                if g["i"] >= i:
                    continue
                if direction == "SHORT":
                    # price wicked into FVG and closed below FVG top (rejection)
                    if bar["h"] >= g["lo"] and bar["c"] < g["hi"] and bar["c"] < bar["o"] and pd_pos >= pd_thresh:
                        sp = max(g["hi"], bar["h"]) * 1.0005
                        ep = bar["c"]
                        spct = (sp - ep) / ep * 100.0
                        if stop_lo <= spct <= stop_hi:
                            matched = (close_ts, ep, sp, f"FVG1H_S(pd={pd_pos:.2f})")
                            break
                else:
                    if bar["l"] <= g["hi"] and bar["c"] > g["lo"] and bar["c"] > bar["o"] and pd_pos <= (1.0 - pd_thresh):
                        sp = min(g["lo"], bar["l"]) * 0.9995
                        ep = bar["c"]
                        spct = (ep - sp) / ep * 100.0
                        if stop_lo <= spct <= stop_hi:
                            matched = (close_ts, ep, sp, f"FVG1H_L(pd={pd_pos:.2f})")
                            break
            if matched:
                sigs.append(matched)
        return sigs

    # Helper: 4H FVG generator
    def gen_4h_fvg(direction, gate_fn, swing_len=20, stop_lo=0.5, stop_hi=3.5, max_age=12, pd_thresh=0.45):
        sigs = []
        fvgs = []
        for i in range(30, len(c4h)):
            if direction == "SHORT":
                if c4h[i]["h"] < c4h[i - 2]["l"]:
                    fvgs.append({"lo": c4h[i]["h"], "hi": c4h[i - 2]["l"], "i": i})
            else:
                if c4h[i]["l"] > c4h[i - 2]["h"]:
                    fvgs.append({"lo": c4h[i - 2]["h"], "hi": c4h[i]["l"], "i": i})
            fvgs = [g for g in fvgs if (i - g["i"]) <= max_age]
            bar = c4h[i]
            close_ts = bar["t"] + 14400000
            if not gate_fn(close_ts, i):
                continue
            win = c4h[i - swing_len + 1 : i + 1]
            w_hi, w_lo = max(x["h"] for x in win), min(x["l"] for x in win)
            if w_hi <= w_lo:
                continue
            pd_pos = (bar["c"] - w_lo) / (w_hi - w_lo)
            for g in reversed(fvgs):
                if g["i"] >= i:
                    continue
                if direction == "SHORT":
                    if bar["h"] >= g["lo"] and bar["c"] < g["hi"] and bar["c"] < bar["o"] and pd_pos >= pd_thresh:
                        sp = max(g["hi"], bar["h"]) * 1.0005
                        ep = bar["c"]
                        spct = (sp - ep) / ep * 100.0
                        if stop_lo <= spct <= stop_hi:
                            sigs.append((close_ts, ep, sp, "FVG4H_S"))
                            break
                else:
                    if bar["l"] <= g["hi"] and bar["c"] > g["lo"] and bar["c"] > bar["o"] and pd_pos <= (1.0 - pd_thresh):
                        sp = min(g["lo"], bar["l"]) * 0.9995
                        ep = bar["c"]
                        spct = (ep - sp) / ep * 100.0
                        if stop_lo <= spct <= stop_hi:
                            sigs.append((close_ts, ep, sp, "FVG4H_L"))
                            break
        return sigs

    # Helper: 4H Swing Breakout (exact 0A logic)
    def gen_4h_swing_break(direction, gate_fn, stop_lo=0.8, stop_hi=4.5, check_chop=True):
        sigs = []
        for i in range(30, len(c4h)):
            bar, prev = c4h[i], c4h[i - 1]
            close_ts = bar["t"] + 14400000
            if not gate_fn(close_ts, i):
                continue
            sw_lvl = None
            for p in range(i - 4, 3, -1):
                if direction == "LONG":
                    if c4h[p]["h"] == max(c4h[j]["h"] for j in range(p - 3, p + 4)):
                        sw_lvl = c4h[p]["h"]
                        break
                else:
                    if c4h[p]["l"] == min(c4h[j]["l"] for j in range(p - 3, p + 4)):
                        sw_lvl = c4h[p]["l"]
                        break
            if sw_lvl is None:
                continue
            if direction == "LONG":
                broke = bar["c"] > sw_lvl and prev["c"] <= sw_lvl * 1.002
                sp = min(bar["l"], prev["l"])
            else:
                broke = bar["c"] < sw_lvl and prev["c"] >= sw_lvl * 0.998
                sp = max(bar["h"], prev["h"])
            if not broke:
                continue
            if check_chop:
                last6 = c4h[i - 5 : i + 1]
                rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
                sum6 = sum(x["h"] - x["l"] for x in last6)
                if rng6 > 0 and (sum6 / rng6) >= 3.2:
                    continue
            ep = bar["c"]
            spct = abs(ep - sp) / ep * 100.0
            if stop_lo <= spct <= stop_hi:
                sigs.append((close_ts, ep, sp, f"SW4H_{direction[0]}"))
        return sigs

    # Helper: Liquidity Sweep (Stop-Hunt Reversal) on 1H or 4H or 15M
    def gen_sweep(candles, bar_ms, direction, gate_fn, lookback=24, stop_lo=0.35, stop_hi=2.5, min_wick_ratio=0.3):
        sigs = []
        for i in range(lookback + 2, len(candles)):
            bar = candles[i]
            close_ts = bar["t"] + bar_ms
            if not gate_fn(close_ts, i):
                continue
            win = candles[i - lookback : i]
            rng = bar["h"] - bar["l"]
            if rng <= 0:
                continue
            if direction == "SHORT":
                prev_hi = max(x["h"] for x in win)
                upper_wick = bar["h"] - max(bar["o"], bar["c"])
                # Swept above prev_hi and closed back below prev_hi
                if bar["h"] > prev_hi and bar["c"] < prev_hi and bar["c"] < bar["o"] and (upper_wick / rng) >= min_wick_ratio:
                    ep = bar["c"]
                    sp = bar["h"] * 1.0005
                    spct = (sp - ep) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, f"SWEEP_S(lb={lookback})"))
            else:
                prev_lo = min(x["l"] for x in win)
                lower_wick = min(bar["o"], bar["c"]) - bar["l"]
                if bar["l"] < prev_lo and bar["c"] > prev_lo and bar["c"] > bar["o"] and (lower_wick / rng) >= min_wick_ratio:
                    ep = bar["c"]
                    sp = bar["l"] * 0.9995
                    spct = (ep - sp) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, f"SWEEP_L(lb={lookback})"))
        return sigs

    # Helper: 1H Base Breakout (E1 style) for BTC
    def gen_1h_base_break(direction, gate_fn, max_base_atr=1.1, vol_mult=1.4, stop_lo=0.4, stop_hi=2.5):
        sigs = []
        for i in range(30, len(c1h)):
            bar = c1h[i]
            close_ts = bar["t"] + 3600000
            if not gate_fn(close_ts, i):
                continue
            i1d = last_closed_idx(ts1d, close_ts, 86400000)
            if i1d < 14:
                continue
            a1d = d1_atr14[i1d]
            if a1d <= 0:
                continue
            base12 = c1h[i - 12 : i]
            base_rng = max(x["h"] for x in base12) - min(x["l"] for x in base12)
            if (base_rng / a1d) > max_base_atr:
                continue
            avg_v = sum(x["v"] for x in c1h[i - 20 : i]) / 20.0
            if avg_v <= 0 or (bar["v"] / avg_v) < vol_mult:
                continue
            win24 = c1h[i - 24 : i]
            ep = bar["c"]
            if direction == "LONG":
                hi24 = max(x["h"] for x in win24)
                if ep > hi24 and bar["c"] > bar["o"]:
                    sp = min(x["l"] for x in c1h[i - 3 : i + 1]) * 0.9995
                    spct = (ep - sp) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, "BASE1H_L"))
            else:
                lo24 = min(x["l"] for x in win24)
                if ep < lo24 and bar["c"] < bar["o"]:
                    sp = max(x["h"] for x in c1h[i - 3 : i + 1]) * 1.0005
                    spct = (sp - ep) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, "BASE1H_S"))
        return sigs

    # Helper: 1H EMA20/50 Pullback Rejection
    def gen_1h_ema_pullback(direction, gate_fn, stop_lo=0.35, stop_hi=2.2):
        sigs = []
        for i in range(55, len(c1h)):
            bar, prev = c1h[i], c1h[i - 1]
            close_ts = bar["t"] + 3600000
            if not gate_fn(close_ts, i):
                continue
            e20, e50 = h1_ema20[i], h1_ema50[i]
            ep = bar["c"]
            if direction == "SHORT":
                if e20 < e50 and bar["h"] >= e20 and ep < e20 and bar["c"] < bar["o"] and ep < prev["l"]:
                    sp = max(bar["h"], prev["h"]) * 1.0005
                    spct = (sp - ep) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, "PB_EMA20_S"))
            else:
                if e20 > e50 and bar["l"] <= e20 and ep > e20 and bar["c"] > bar["o"] and ep > prev["h"]:
                    sp = min(bar["l"], prev["l"]) * 0.9995
                    spct = (ep - sp) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        sigs.append((close_ts, ep, sp, "PB_EMA20_L"))
        return sigs

    # ---------------- MACRO / REGIME GATES ----------------
    def d1_idx(close_ts): return last_closed_idx(ts1d, close_ts, 86400000)
    def h4_idx(close_ts): return last_closed_idx(ts4h, close_ts, 14400000)

    def gate_0a(close_ts, _):
        i1 = d1_idx(close_ts)
        i4 = h4_idx(close_ts)
        if i1 < 10 or i4 < 25:
            return False
        if d1_lux5[i1] != -1:
            return False
        reg = oi_map.get(c4h[i4]["t"], "NEUTRAL")
        if reg == "LONG_LIQ":
            return False
        return True

    def gate_d1_dn(close_ts, _):
        i1 = d1_idx(close_ts)
        return i1 >= 50 and d1_dn_days[i1] >= 1

    def gate_d1_dn_2d_4h_lux25(close_ts, _):
        i1, i4 = d1_idx(close_ts), h4_idx(close_ts)
        return i1 >= 50 and i4 >= 50 and d1_dn_days[i1] >= 2 and h4_lux25[i4] == -1

    def gate_4h_ema_dn(close_ts, _):
        i4 = h4_idx(close_ts)
        return i4 >= 50 and c4h[i4]["c"] < h4_ema20[i4] and h4_ema20[i4] < h4_ema50[i4]

    def gate_d1_or_4h_dn(close_ts, _):
        return gate_d1_dn(close_ts, 0) or gate_4h_ema_dn(close_ts, 0)

    def gate_d1_dn_and_4h_dn(close_ts, _):
        return gate_d1_dn(close_ts, 0) and gate_4h_ema_dn(close_ts, 0)

    def gate_oi_new_shorts(close_ts, _):
        i4 = h4_idx(close_ts)
        if i4 < 50: return False
        t4 = c4h[i4]["t"]
        return gate_4h_ema_dn(close_ts, 0) and oi_map.get(t4) == "NEW_SHORTS"

    def gate_cvd_sell(close_ts, _):
        i4 = h4_idx(close_ts)
        if i4 < 50: return False
        t4 = c4h[i4]["t"]
        return gate_4h_ema_dn(close_ts, 0) and tk_cvd_map.get(t4, 0.0) < -0.02

    def gate_d1_up(close_ts, _):
        i1 = d1_idx(close_ts)
        return i1 >= 50 and d1_up_days[i1] >= 1

    def gate_4h_ema_up(close_ts, _):
        i4 = h4_idx(close_ts)
        return i4 >= 50 and c4h[i4]["c"] > h4_ema20[i4] and h4_ema20[i4] > h4_ema50[i4]

    def gate_d1_and_4h_up(close_ts, _):
        return gate_d1_up(close_ts, 0) and gate_4h_ema_up(close_ts, 0)

    def gate_d1_or_4h_up(close_ts, _):
        return gate_d1_up(close_ts, 0) or gate_4h_ema_up(close_ts, 0)

    def gate_any(close_ts, _):
        return True

    def gate_oi_flush(close_ts, _):
        i4 = h4_idx(close_ts)
        if i4 < 25: return False
        return oi_map.get(c4h[i4]["t"]) == "LONG_LIQ"

    def gate_session_ny_lon(close_ts, _):
        hr = datetime.datetime.fromtimestamp(close_ts / 1000.0, datetime.UTC).hour
        return 7 <= hr <= 21

    # ---------------- BUILD CANDIDATES ----------------
    candidates = [
        # SHORT
        ("S0_BASE_0A (BE+1.2, RR2)", "SHORT", gen_4h_swing_break("SHORT", gate_0a, 0.8, 4.5, True), 2.0, 96, True),
        ("S0_BASE_0A (NO-BE, RR2.5)", "SHORT", gen_4h_swing_break("SHORT", gate_0a, 0.8, 4.5, True), 2.5, 96, False),
        ("S1_4H_SWING_D1DN (RR3)", "SHORT", gen_4h_swing_break("SHORT", gate_d1_dn, 0.6, 4.5, True), 3.0, 96, False),
        ("S2_v26_FVG1H_BTC (RR3.5)", "SHORT", gen_1h_fvg("SHORT", gate_d1_dn_2d_4h_lux25, 50, 0.35, 3.0, 24, 0.5), 3.5, 72, False),
        ("S3_1H_FVG_4HDN (RR3)", "SHORT", gen_1h_fvg("SHORT", gate_4h_ema_dn, 30, 0.35, 2.5, 24, 0.45), 3.0, 72, False),
        ("S3b_1H_FVG_D1DN (RR3)", "SHORT", gen_1h_fvg("SHORT", gate_d1_dn, 30, 0.35, 2.5, 24, 0.45), 3.0, 72, False),
        ("S4_4H_FVG_D1DN (RR3)", "SHORT", gen_4h_fvg("SHORT", gate_d1_dn, 20, 0.5, 3.5, 12, 0.45), 3.0, 120, False),
        ("S5a_1H_SWEEP24_4HDN (RR3)", "SHORT", gen_sweep(c1h, 3600000, "SHORT", gate_4h_ema_dn, 24, 0.35, 2.5, 0.3), 3.0, 72, False),
        ("S5b_1H_SWEEP24_ALL (RR3)", "SHORT", gen_sweep(c1h, 3600000, "SHORT", gate_any, 24, 0.35, 2.5, 0.35), 3.0, 72, False),
        ("S5c_1H_SWEEP48_ALL (RR3)", "SHORT", gen_sweep(c1h, 3600000, "SHORT", gate_any, 48, 0.35, 2.5, 0.35), 3.0, 72, False),
        ("S6_4H_SWEEP12_ALL (RR2.5)", "SHORT", gen_sweep(c4h, 14400000, "SHORT", gate_any, 12, 0.5, 3.5, 0.35), 2.5, 120, False),
        ("S7_1H_BASE_4HDN (RR3)", "SHORT", gen_1h_base_break("SHORT", gate_4h_ema_dn, 1.1, 1.4, 0.4, 2.5), 3.0, 72, False),
        ("S8_1H_PB_EMA20_D14H (RR3)", "SHORT", gen_1h_ema_pullback("SHORT", gate_d1_dn_and_4h_dn, 0.35, 2.2), 3.0, 72, False),
        ("S8b_1H_PB_EMA20_4HDN (RR3)", "SHORT", gen_1h_ema_pullback("SHORT", gate_4h_ema_dn, 0.35, 2.2), 3.0, 72, False),
        ("S9_15M_SWEEP24_4HDN (RR3)", "SHORT", gen_sweep(c15, 900000, "SHORT", lambda ts, idx: gate_4h_ema_dn(ts, idx) and gate_session_ny_lon(ts, idx), 24, 0.25, 1.5, 0.35), 3.0, 24, False),
        ("S10_CVD_SELL_FVG1H (RR3)", "SHORT", gen_1h_fvg("SHORT", gate_cvd_sell, 30, 0.35, 2.5, 24, 0.45), 3.0, 72, False),

        # LONG
        ("L1_E1_BASE1H_D1UP (RR3)", "LONG", gen_1h_base_break("LONG", gate_d1_up, 1.1, 1.4, 0.4, 2.5), 3.0, 96, False),
        ("L1b_E1_BASE1H_4HUP (RR3)", "LONG", gen_1h_base_break("LONG", gate_4h_ema_up, 1.1, 1.4, 0.4, 2.5), 3.0, 96, False),
        ("L2a_1H_FVG_D1UP (RR3)", "LONG", gen_1h_fvg("LONG", gate_d1_up, 30, 0.35, 2.5, 24, 0.45), 3.0, 72, False),
        ("L2b_1H_FVG_4HUP (RR3)", "LONG", gen_1h_fvg("LONG", gate_4h_ema_up, 30, 0.35, 2.5, 24, 0.45), 3.0, 72, False),
        ("L3_4H_FVG_D1UP (RR3)", "LONG", gen_4h_fvg("LONG", gate_d1_up, 20, 0.5, 3.5, 12, 0.45), 3.0, 120, False),
        ("L4a_1H_SWEEP24_4HUP (RR3)", "LONG", gen_sweep(c1h, 3600000, "LONG", gate_4h_ema_up, 24, 0.35, 2.5, 0.3), 3.0, 72, False),
        ("L4b_1H_SWEEP24_ALL (RR3)", "LONG", gen_sweep(c1h, 3600000, "LONG", gate_any, 24, 0.35, 2.5, 0.35), 3.0, 72, False),
        ("L4c_1H_SWEEP48_ALL (RR3)", "LONG", gen_sweep(c1h, 3600000, "LONG", gate_any, 48, 0.35, 2.5, 0.35), 3.0, 72, False),
        ("L5_4H_SWEEP12_ALL (RR2.5)", "LONG", gen_sweep(c4h, 14400000, "LONG", gate_any, 12, 0.5, 3.5, 0.35), 2.5, 120, False),
        ("L6a_1H_PB_EMA20_D14H (RR3)", "LONG", gen_1h_ema_pullback("LONG", gate_d1_and_4h_up, 0.35, 2.2), 3.0, 72, False),
        ("L6b_1H_PB_EMA20_4HUP (RR3)", "LONG", gen_1h_ema_pullback("LONG", gate_4h_ema_up, 0.35, 2.2), 3.0, 72, False),
        ("L7_4H_SWING_D1UP (RR3)", "LONG", gen_4h_swing_break("LONG", gate_d1_up, 0.6, 4.5, True), 3.0, 96, False),
        ("L8_15M_SWEEP24_4HUP (RR3)", "LONG", gen_sweep(c15, 900000, "LONG", lambda ts, idx: gate_4h_ema_up(ts, idx) and gate_session_ny_lon(ts, idx), 24, 0.25, 1.5, 0.35), 3.0, 24, False),
        ("L9_OI_FLUSH_SWEEP1H (RR3)", "LONG", gen_sweep(c1h, 3600000, "LONG", gate_oi_flush, 24, 0.35, 3.0, 0.25), 3.0, 72, False),
    ]

    print(f"\n{'STRATEGY':<28} | {'SIDE':<5} | {'180d N/WR/Net/PF/DD':<27} | {'IS(120d) N/Net/PF':<18} | {'OOS(60d) N/Net/PF':<18} | {'30d N/Net'}")
    print("-" * 120)
    results = []
    for name, side, sigs, rr, ttl, use_be in candidates:
        tr = run_sim(sigs, side, rr, ttl, use_be=use_be)
        s_all = summarize_trades(tr)
        s_is = summarize_trades([t for t in tr if t["entry_ts"] < oos_start_ms])
        s_oos = summarize_trades([t for t in tr if t["entry_ts"] >= oos_start_ms])
        s_30 = summarize_trades([t for t in tr if t["entry_ts"] >= d30_start_ms])
        results.append((name, side, s_all, s_is, s_oos, s_30, tr))
        print(
            f"{name:<28} | {side:<5} | "
            f"{s_all['n']:3d} {s_all['wr']:4.0f}% {s_all['net']:+6.1f}R PF{s_all['pf']:4.2f} DD{s_all['dd']:4.1f} | "
            f"{s_is['n']:3d} {s_is['net']:+6.1f}R {s_is['pf']:4.2f} | "
            f"{s_oos['n']:3d} {s_oos['net']:+6.1f}R {s_oos['pf']:4.2f} | "
            f"{s_30['n']:2d} {s_30['net']:+5.1f}R"
        )

if __name__ == "__main__":
    main()
