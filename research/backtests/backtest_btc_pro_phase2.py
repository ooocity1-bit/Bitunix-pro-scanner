#!/usr/bin/env python3
"""
BTCUSDT PRO Phase 2: Deep Optimization, LONG 4H-Stop Investigation,
Combined SHORT (0A + 0B) Portfolio & Last-30d Trade-by-Trade Audit.
"""
import json, os, datetime
from backtest_btc_pro_180d import (
    BASE_DIR, FEE_RT, ts_to_str, calc_ema, calc_atr, lux_bias_series,
    build_time_index, last_closed_idx, eval_trade_15m, summarize_trades
)

def calc_rsi(vals, period=14):
    if len(vals) < period + 1:
        return [50.0] * len(vals)
    out = [50.0] * period
    gains, losses = [], []
    for i in range(1, period + 1):
        d = vals[i] - vals[i - 1]
        gains.append(max(0.0, d))
        losses.append(max(0.0, -d))
    ag = sum(gains) / period
    al = sum(losses) / period
    out.append(100.0 if al == 0 else 100.0 - 100.0 / (1.0 + ag / al))
    for i in range(period + 1, len(vals)):
        d = vals[i] - vals[i - 1]
        ag = (ag * (period - 1) + max(0.0, d)) / period
        al = (al * (period - 1) + max(0.0, -d)) / period
        out.append(100.0 if al == 0 else 100.0 - 100.0 / (1.0 + ag / al))
    return out

def main():
    with open(os.path.join(BASE_DIR, "backtest_cache_180d.json")) as f:
        btc = json.load(f)["data"]["BTCUSDT"]

    c1d, c4h, c1h, c15 = btc["1d"], btc["4h"], btc["1h"], btc["15m"]
    oi4, tk4 = btc["oi_4h"], btc["taker_4h"]
    ts1d, ts4h, ts1h, ts15 = map(build_time_index, (c1d, c4h, c1h, c15))

    d1_c = [x["c"] for x in c1d]
    d1_ema20, d1_ema50 = calc_ema(d1_c, 20), calc_ema(d1_c, 50)
    d1_lux5 = lux_bias_series(c1d, 5)
    d1_dn_days, d1_up_days = [0]*len(c1d), [0]*len(c1d)
    for i in range(len(c1d)):
        dn = (c1d[i]["c"] < d1_ema20[i]) and (d1_ema20[i] <= d1_ema50[i])
        up = (c1d[i]["c"] > d1_ema20[i]) and (d1_ema20[i] >= d1_ema50[i])
        d1_dn_days[i] = (d1_dn_days[i-1] + 1) if (dn and i > 0) else (1 if dn else 0)
        d1_up_days[i] = (d1_up_days[i-1] + 1) if (up and i > 0) else (1 if up else 0)

    h4_c = [x["c"] for x in c4h]
    h4_ema20, h4_ema50 = calc_ema(h4_c, 20), calc_ema(h4_c, 50)
    h4_atr14 = calc_atr(c4h, 14)
    h4_rsi14 = calc_rsi(h4_c, 14)
    h4_lux25 = lux_bias_series(c4h, 25)
    h4_lux10 = lux_bias_series(c4h, 10)

    oi_map = {}
    for i in range(20, len(oi4)):
        t = oi4[i]["t"]
        o0, o1 = oi4[i - 20]["oi"], oi4[i]["oi"]
        chg = (o1 - o0) / o0 * 100.0 if o0 > 0 else 0.0
        j4 = last_closed_idx(ts4h, t + 14400000, 14400000)
        pchg = (c4h[j4]["c"] - c4h[j4 - 20]["c"]) / c4h[j4 - 20]["c"] * 100.0 if j4 >= 20 else 0.0
        if chg > 1.0 and pchg > 0.5: reg = "NEW_LONGS"
        elif chg > 1.0 and pchg < -0.5: reg = "NEW_SHORTS"
        elif chg < -1.0 and pchg < -0.5: reg = "LONG_LIQ"
        elif chg < -1.0 and pchg > 0.5: reg = "SHORT_SQUEEZE"
        else: reg = "NEUTRAL"
        oi_map[t] = reg

    start_180_ms = c1d[-180]["t"]
    oos_start_ms = c1d[-60]["t"]
    d30_start_ms = c1d[-30]["t"]

    def d1_idx(ts): return last_closed_idx(ts1d, ts, 86400000)
    def h4_idx(ts): return last_closed_idx(ts4h, ts, 14400000)

    def run_sim(signals, direction, rr, ttl_h, use_be=False, be_trig=1.2):
        trades, busy = [], 0
        for sig_ts, ep, sp, tag in signals:
            if sig_ts < start_180_ms or sig_ts < busy:
                continue
            res = eval_trade_15m(c15, ts15, sig_ts, direction, ep, sp, rr, ttl_h, use_be=use_be, be_trig=be_trig)
            if not res: continue
            busy = res["exit_ts"]
            res.update({"entry_ts": sig_ts, "ep": ep, "sp": sp, "stop_pct": abs(ep-sp)/ep*100.0, "tag": tag})
            trades.append(res)
        return trades

    def fmt_row(name, tr):
        a = summarize_trades(tr)
        i = summarize_trades([t for t in tr if t["entry_ts"] < oos_start_ms])
        o = summarize_trades([t for t in tr if t["entry_ts"] >= oos_start_ms])
        d = summarize_trades([t for t in tr if t["entry_ts"] >= d30_start_ms])
        print(f"{name:<34} | {a['n']:3d} {a['wr']:4.0f}% {a['net']:+6.1f}R PF{a['pf']:5.2f} DD{a['dd']:4.1f} | IS:{i['n']:2d} {i['net']:+5.1f}R | OOS:{o['n']:2d} {o['net']:+5.1f}R PF{o['pf']:4.2f} | 30d:{d['n']:2d} {d['net']:+5.1f}R")

    # ==========================================================
    # PART 1: SENSITIVITY GRID FOR SHORT TOP-2 (0A & S2_FVG1H)
    # ==========================================================
    print("=== PART 1: SHORT TOP-2 SENSITIVITY GRID (RR / BE / TTL) ===")
    # 0A signals
    sigs_0a = []
    for i in range(30, len(c4h)):
        bar, prev = c4h[i], c4h[i-1]
        cts = bar["t"] + 14400000
        i1 = d1_idx(cts)
        if i1 < 10 or d1_lux5[i1] != -1: continue
        if oi_map.get(bar["t"], "NEUTRAL") == "LONG_LIQ": continue
        sw = None
        for p in range(i - 4, 3, -1):
            if c4h[p]["l"] == min(c4h[j]["l"] for j in range(p - 3, p + 4)):
                sw = c4h[p]["l"]; break
        if sw is None: continue
        if not (bar["c"] < sw and prev["c"] >= sw * 0.998): continue
        last6 = c4h[i-5:i+1]
        rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
        sum6 = sum(x["h"] - x["l"] for x in last6)
        if rng6 > 0 and (sum6 / rng6) >= 3.2: continue
        ep, sp = bar["c"], max(bar["h"], prev["h"])
        spct = (sp - ep) / ep * 100.0
        if 0.8 <= spct <= 4.5:
            sigs_0a.append((cts, ep, sp, f"0A_SW4H(oi={oi_map.get(bar['t'],'N')})"))

    for rr in [2.0, 2.5, 3.0, 3.5]:
        for be_cfg in [(False, 0.0, "NO-BE"), (True, 1.0, "BE+1.0"), (True, 1.2, "BE+1.2"), (True, 1.5, "BE+1.5")]:
            tr = run_sim(sigs_0a, "SHORT", rr, 96, use_be=be_cfg[0], be_trig=be_cfg[1])
            fmt_row(f"0A_4H_SWING RR={rr} {be_cfg[2]}", tr)

    print("\n--- S2_FVG1H_BTC (D1 DN>=2d + 4H Lux25 DN + 1H FVG50 Premium) ---")
    sigs_s2 = []
    fvgs = []
    for i in range(60, len(c1h)):
        if c1h[i]["h"] < c1h[i-2]["l"]:
            if (c1h[i-2]["l"] - c1h[i]["h"]) / c1h[i]["c"] * 100.0 >= 0.08:
                fvgs.append({"lo": c1h[i]["h"], "hi": c1h[i-2]["l"], "i": i})
        fvgs = [g for g in fvgs if (i - g["i"]) <= 24]
        bar = c1h[i]
        cts = bar["t"] + 3600000
        i1, i4 = d1_idx(cts), h4_idx(cts)
        if i1 < 50 or i4 < 50 or d1_dn_days[i1] < 2 or h4_lux25[i4] != -1: continue
        win = c1h[i-49:i+1]
        wh, wl = max(x["h"] for x in win), min(x["l"] for x in win)
        if wh <= wl: continue
        pd_pos = (bar["c"] - wl) / (wh - wl)
        for g in reversed(fvgs):
            if g["i"] >= i: continue
            if bar["h"] >= g["lo"] and bar["c"] < g["hi"] and bar["c"] < bar["o"] and pd_pos >= 0.5:
                ep, sp = bar["c"], max(g["hi"], bar["h"]) * 1.0005
                spct = (sp - ep) / ep * 100.0
                if 0.35 <= spct <= 3.0:
                    sigs_s2.append((cts, ep, sp, f"0B_FVG1H(pd={int(pd_pos*100)}%)"))
                    break

    for rr in [2.5, 3.0, 3.5]:
        for be_cfg in [(False, 0.0, "NO-BE"), (True, 1.2, "BE+1.2"), (True, 1.5, "BE+1.5")]:
            tr = run_sim(sigs_s2, "SHORT", rr, 72, use_be=be_cfg[0], be_trig=be_cfg[1])
            fmt_row(f"S2_FVG1H RR={rr} {be_cfg[2]}", tr)

    # ==========================================================
    # PART 2: DEEP BTC LONG INVESTIGATION (4H STOPS / STRUCTURE)
    # ==========================================================
    print("\n=== PART 2: BTC LONG DEEP INVESTIGATION (WIDER 4H STOPS & STRUCTURES) ===")
    # L_A: 4H FVG Bull (various swing_len, discount, D1 UP vs 4H UP)
    def gen_4h_fvg_long(gate_fn, swing_len=20, pd_max=0.55, stop_lo=0.5, stop_hi=4.0, max_age=18):
        out, fv = [], []
        for i in range(30, len(c4h)):
            if c4h[i]["l"] > c4h[i-2]["h"]:
                fv.append({"lo": c4h[i-2]["h"], "hi": c4h[i]["l"], "i": i})
            fv = [g for g in fv if (i - g["i"]) <= max_age]
            bar = c4h[i]
            cts = bar["t"] + 14400000
            if not gate_fn(cts, i): continue
            win = c4h[max(0, i-swing_len+1):i+1]
            wh, wl = max(x["h"] for x in win), min(x["l"] for x in win)
            if wh <= wl: continue
            pd = (bar["c"] - wl) / (wh - wl)
            for g in reversed(fv):
                if g["i"] >= i: continue
                if bar["l"] <= g["hi"] and bar["c"] > g["lo"] and bar["c"] > bar["o"] and pd <= pd_max:
                    ep, sp = bar["c"], min(g["lo"], bar["l"]) * 0.999
                    spct = (ep - sp) / ep * 100.0
                    if stop_lo <= spct <= stop_hi:
                        out.append((cts, ep, sp, f"FVG4H_L(pd={int(pd*100)}%)"))
                        break
        return out

    # L_B: 4H EMA20/50 Pullback (D1 UP + 4H EMA20>EMA50, 4H dips to EMA20 and closes bullish, stop = 1.5*ATR4H or bar low)
    def gen_4h_ema_pb_long(gate_fn, atr_sl_mult=None):
        out = []
        for i in range(55, len(c4h)):
            bar, prev = c4h[i], c4h[i-1]
            cts = bar["t"] + 14400000
            if not gate_fn(cts, i): continue
            if h4_ema20[i] > h4_ema50[i] and bar["l"] <= h4_ema20[i] and bar["c"] > h4_ema20[i] and bar["c"] > bar["o"]:
                ep = bar["c"]
                sp = (ep - atr_sl_mult * h4_atr14[i]) if atr_sl_mult else min(bar["l"], prev["l"]) * 0.999
                spct = (ep - sp) / ep * 100.0
                if 0.6 <= spct <= 4.5:
                    out.append((cts, ep, sp, "PB4H_EMA20_L"))
        return out

    # L_C: 1H FVG Bull with WIDER 4H-ATR Stop (1.2*ATR4H) instead of tight 1H bar low!
    def gen_1h_fvg_long_wide_sl(gate_fn, atr_mult=1.2):
        out, fv = [], []
        for i in range(60, len(c1h)):
            if c1h[i]["l"] > c1h[i-2]["h"]:
                if (c1h[i]["l"] - c1h[i-2]["h"]) / c1h[i]["c"] * 100.0 >= 0.08:
                    fv.append({"lo": c1h[i-2]["h"], "hi": c1h[i]["l"], "i": i})
            fv = [g for g in fv if (i - g["i"]) <= 24]
            bar = c1h[i]
            cts = bar["t"] + 3600000
            if not gate_fn(cts, i): continue
            i4 = h4_idx(cts)
            if i4 < 20: continue
            win = c1h[i-49:i+1]
            wh, wl = max(x["h"] for x in win), min(x["l"] for x in win)
            if wh <= wl: continue
            pd = (bar["c"] - wl) / (wh - wl)
            for g in reversed(fv):
                if g["i"] >= i: continue
                if bar["l"] <= g["hi"] and bar["c"] > g["lo"] and bar["c"] > bar["o"] and pd <= 0.5:
                    ep = bar["c"]
                    sp = ep - atr_mult * h4_atr14[i4]
                    spct = (ep - sp) / ep * 100.0
                    if 0.6 <= spct <= 4.0:
                        out.append((cts, ep, sp, "FVG1H_WIDE_L"))
                        break
        return out

    # L_D: 4H RSI Oversold Reclaim (counter-trend or pullback bounce: RSI4H < 32 then crosses back up + bullish close)
    def gen_4h_rsi_reclaim_long(rsi_th=32, gate_fn=lambda ts, i: True):
        out = []
        for i in range(55, len(c4h)):
            bar, prev = c4h[i], c4h[i-1]
            cts = bar["t"] + 14400000
            if not gate_fn(cts, i): continue
            if h4_rsi14[i-1] < rsi_th and h4_rsi14[i] >= rsi_th and bar["c"] > bar["o"]:
                ep = bar["c"]
                sp = min(bar["l"], prev["l"]) * 0.998
                spct = (ep - sp) / ep * 100.0
                if 0.6 <= spct <= 4.5:
                    out.append((cts, ep, sp, f"RSI4H_{rsi_th}_L"))
        return out

    # L_E: 4H Higher-Low Sweep inside D1 UP (price makes 4H dip below 6-bar low and reclaims bullish)
    def gen_4h_hl_sweep_long(gate_fn, lb=6):
        out = []
        for i in range(55, len(c4h)):
            bar = c4h[i]
            cts = bar["t"] + 14400000
            if not gate_fn(cts, i): continue
            lo_prev = min(x["l"] for x in c4h[i-lb:i])
            if bar["l"] < lo_prev and bar["c"] > lo_prev and bar["c"] > bar["o"]:
                ep = bar["c"]
                sp = bar["l"] * 0.999
                spct = (ep - sp) / ep * 100.0
                if 0.6 <= spct <= 4.0:
                    out.append((cts, ep, sp, f"HL4H_SW{lb}_L"))
        return out

    g_d1_up = lambda ts, _: (d1_idx(ts) >= 50 and d1_up_days[d1_idx(ts)] >= 1)
    g_d1_lux_up = lambda ts, _: (d1_idx(ts) >= 10 and d1_lux5[d1_idx(ts)] == 1)
    g_4h_lux_up = lambda ts, _: (h4_idx(ts) >= 50 and h4_lux25[h4_idx(ts)] == 1)
    g_d1_or_4h_up = lambda ts, _: g_d1_up(ts, 0) or g_4h_lux_up(ts, 0)
    g_any = lambda ts, _: True

    long_tests = [
        ("L_FVG4H_D1UP RR3 NO-BE", gen_4h_fvg_long(g_d1_up, 20, 0.55), 3.0, 144, False),
        ("L_FVG4H_D1UP RR2.5 BE+1.2", gen_4h_fvg_long(g_d1_up, 20, 0.55), 2.5, 144, True),
        ("L_FVG4H_D1LUX RR3 NO-BE", gen_4h_fvg_long(g_d1_lux_up, 20, 0.55), 3.0, 144, False),
        ("L_FVG4H_4HLUX RR3 NO-BE", gen_4h_fvg_long(g_4h_lux_up, 20, 0.55), 3.0, 144, False),
        ("L_FVG4H_ANY RR2.5 NO-BE", gen_4h_fvg_long(g_any, 20, 0.50), 2.5, 144, False),
        ("L_PB4H_EMA20_D1UP (barSL)", gen_4h_ema_pb_long(g_d1_up, None), 2.5, 144, False),
        ("L_PB4H_EMA20_D1UP (1.5ATR)", gen_4h_ema_pb_long(g_d1_up, 1.5), 2.5, 144, False),
        ("L_PB4H_EMA20_D1UP (BE+1.2)", gen_4h_ema_pb_long(g_d1_up, 1.5), 2.5, 144, True),
        ("L_FVG1H_WIDE1.2ATR_D1UP", gen_1h_fvg_long_wide_sl(g_d1_up, 1.2), 2.5, 120, False),
        ("L_FVG1H_WIDE1.5ATR_D1UP", gen_1h_fvg_long_wide_sl(g_d1_up, 1.5), 2.5, 120, False),
        ("L_HL4H_SW6_D1UP RR2.5", gen_4h_hl_sweep_long(g_d1_up, 6), 2.5, 120, False),
        ("L_HL4H_SW6_D1LUX RR2.5", gen_4h_hl_sweep_long(g_d1_lux_up, 6), 2.5, 120, False),
        ("L_RSI4H_30_ANY RR2.5", gen_4h_rsi_reclaim_long(30, g_any), 2.5, 120, False),
        ("L_RSI4H_35_D1UP RR2.5", gen_4h_rsi_reclaim_long(35, g_d1_up), 2.5, 120, False),
        ("L_RSI4H_30_ANY RR2.5 BE+1.2", gen_4h_rsi_reclaim_long(30, g_any), 2.5, 120, True),
    ]
    for name, sigs, rr, ttl, ube in long_tests:
        tr = run_sim(sigs, "LONG", rr, ttl, use_be=ube)
        fmt_row(name, tr)

    # ==========================================================
    # PART 3: DETAILED TRADE LOGS FOR 0A & S2_FVG1H (LAST 60D / 30D)
    # ==========================================================
    print("\n=== PART 3: TRADE-BY-TRADE LOG — 0A (RR2.5 BE+1.2) ===")
    tr_0a = run_sim(sigs_0a, "SHORT", 2.5, 96, use_be=True, be_trig=1.2)
    for t in tr_0a:
        w_tag = "30D" if t["entry_ts"] >= d30_start_ms else ("OOS" if t["entry_ts"] >= oos_start_ms else "IS ")
        print(f"  [{w_tag}] {ts_to_str(t['entry_ts'])} -> {ts_to_str(t['exit_ts'])} | EP={t['ep']:.0f} SL={t['sp']:.0f} ({t['stop_pct']:.2f}%) | {t['res']:3s} {t['r']:+5.2f}R | {t['tag']}")

    print("\n=== PART 4: TRADE-BY-TRADE LOG — S2_FVG1H (RR3.5 NO-BE) LAST 30D ===")
    tr_s2 = run_sim(sigs_s2, "SHORT", 3.5, 72, use_be=False)
    for t in tr_s2:
        if t["entry_ts"] >= d30_start_ms:
            print(f"  [30D] {ts_to_str(t['entry_ts'])} -> {ts_to_str(t['exit_ts'])} | EP={t['ep']:.0f} SL={t['sp']:.0f} ({t['stop_pct']:.2f}%) | {t['res']:3s} {t['r']:+5.2f}R | {t['tag']}")

    # Combined portfolio simulation (0A + S2_FVG1H, max 1 BTC position at a time, priority 0A on same timestamp)
    print("\n=== PART 5: COMBINED BTC PRO SHORT (0A 4H Swing + 0B 1H FVG) ===")
    for cfg_name, rr0a, be0a, rrs2, bes2 in [
        ("0A(RR2.5 BE+1.2) + 0B(RR3.5 NO-BE)", 2.5, True, 3.5, False),
        ("0A(RR3.0 BE+1.2) + 0B(RR3.5 NO-BE)", 3.0, True, 3.5, False),
        ("0A(RR2.0 BE+1.2) + 0B(RR3.5 NO-BE)", 2.0, True, 3.5, False),
    ]:
        all_sigs = [(ts, ep, sp, tag, rr0a, 96, be0a, 0) for ts, ep, sp, tag in sigs_0a] + \
                   [(ts, ep, sp, tag, rrs2, 72, bes2, 1) for ts, ep, sp, tag in sigs_s2]
        all_sigs.sort(key=lambda x: (x[0], x[7]))
        trades, busy = [], 0
        for ts, ep, sp, tag, rr, ttl, ube, _ in all_sigs:
            if ts < start_180_ms or ts < busy: continue
            res = eval_trade_15m(c15, ts15, ts, "SHORT", ep, sp, rr, ttl, use_be=ube, be_trig=1.2)
            if not res: continue
            busy = res["exit_ts"]
            res.update({"entry_ts": ts, "ep": ep, "sp": sp, "stop_pct": abs(ep-sp)/ep*100.0, "tag": tag})
            trades.append(res)
        fmt_row(cfg_name, trades)

if __name__ == "__main__":
    main()
