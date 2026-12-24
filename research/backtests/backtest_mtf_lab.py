#!/usr/bin/env python3
"""
Multi-Timeframe (MTF: D1 -> 4H -> 1H -> 15m) Lab on 45 coins x 180 days.
STRICTLY SEPARATE SHORT FUNNEL and LONG FUNNEL audits.
Train-25 (backtest_cache_180d.json) vs Blind OOS-20 (backtest_cache_oos_20.json) vs All-45.
Strict Zero-Lookahead, SL-First, Fee-Adjusted (0.08% RT), independent PortCap=3 per funnel.
"""

import bisect
import json
import os
import sys
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf
import backtest_gerchik_lab as lab
import backtest_lab_v2 as v2
import backtest_lab_v3 as v3
import backtest_luxalgo_smc as lux
import backtest_dual_funnels as df

TRAIN_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
OOS_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_oos_20.json")
REPORT_MTF = os.path.join(SCRIPT_DIR, "report_mtf_45.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D


def compute_4h_swing_bias(c4h: list, swing_len: int = 25) -> list:
    """Zero-lookahead 4H LuxAlgo swing bias series aligned to c4h indices."""
    n = len(c4h)
    bias = [0] * n
    if n < swing_len + 5:
        return bias
    hi = [x["h"] for x in c4h]
    lo = [x["l"] for x in c4h]
    cl = [x["c"] for x in c4h]
    sw_leg = 0
    sw_hi = None; sw_hi_cr = False
    sw_lo = None; sw_lo_cr = False
    cur_b = 0
    for i in range(swing_len + 1, n):
        prev = sw_leg
        if hi[i - swing_len] > max(hi[i - swing_len + 1 : i + 1]):
            sw_leg = 0
        elif lo[i - swing_len] < min(lo[i - swing_len + 1 : i + 1]):
            sw_leg = 1
        if sw_leg != prev:
            if sw_leg == 1:
                sw_lo = lo[i - swing_len]; sw_lo_cr = False
            else:
                sw_hi = hi[i - swing_len]; sw_hi_cr = False
        if sw_hi is not None and (not sw_hi_cr) and cl[i - 1] <= sw_hi and cl[i] > sw_hi:
            sw_hi_cr = True; cur_b = 1
        if sw_lo is not None and (not sw_lo_cr) and cl[i - 1] >= sw_lo and cl[i] < sw_lo:
            sw_lo_cr = True; cur_b = -1
        bias[i] = cur_b
    return bias


def precompute_4h_context(c4h: list) -> dict:
    cl = [x["c"] for x in c4h]
    e20 = lab.calc_ema(cl, 20)
    e50 = lab.calc_ema(cl, 50)
    swb = compute_4h_swing_bias(c4h, swing_len=25)
    close_ts = [x["t"] + IV_4H for x in c4h]
    return {"c": c4h, "e20": e20, "e50": e50, "swb": swb, "close_ts": close_ts}


# =============================================================================
# SHORT FUNNEL MTF GENERATORS
# =============================================================================
def gen_short_fvg_variants(cache: dict, exclude_btc: bool = False) -> dict:
    """
    Generates all SHORT MTF variants in a single pass per coin:
      S0_BASE:          1H LUX_FVG_SHORT (baseline)
      S1_4H_EMA:        1H LUX_FVG_SHORT + 4H EMA20 < EMA50 & close < EMA20
      S2_4H_SWING:      1H LUX_FVG_SHORT + 4H Swing Bias == -1
      S3_15M_1HSL:      1H FVG zone + 15m bearish MSS trigger (1H FVG stop)
      S4_15M_15MSL:     1H FVG zone + 15m bearish MSS trigger (tight 15m stop)
      S5_4H_EMA_15M:    4H EMA downtrend + 1H FVG + 15m trigger (1H FVG stop)
    """
    btc_d1, _, _, btc_streak = v3.build_btc_regime(cache)
    start_ms, end_ms = cache["start_ms"], cache["end_ms"]
    out = {k: [] for k in ("S0_BASE", "S1_4H_EMA", "S2_4H_SWING", "S3_15M_1HSL", "S4_15M_15MSL", "S5_4H_EMA_15M")}

    def btc_dn_ok(ts_ms):
        day_t = (ts_ms // IV_1D) * IV_1D
        bdi = btc_d1.get(day_t)
        if not bdi:
            return False
        _, dn_st = btc_streak.get(day_t, (0, 0))
        return bool(bdi["d1_dn"] and dn_st >= 2)

    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        d = cache["data"][sym]
        c1h = d["1h"]
        c4h = d["4h"]
        c15 = d["15m"]
        if len(c1h) < 100 or len(c4h) < 60 or len(c15) < 400:
            continue

        ctx4 = precompute_4h_context(c4h)

        # 1) Baseline 1H LUX_FVG_SHORT + 4H filters
        res1h = lux.run_luxalgo_smc_on_series(c1h, sym, IV_1H, start_ms, end_ms, 50, 5, 3, 0.1)
        for s in res1h["L5_FVG_RETEST"]:
            if s["side"] != "SHORT" or not btc_dn_ok(s["bt"]):
                continue
            s_rec = dict(s, rule="LUX_FVG_SHORT", score=7.0)
            out["S0_BASE"].append(s_rec)
            i4 = bisect.bisect_right(ctx4["close_ts"], s["sig_ts"]) - 1
            if i4 >= 50:
                if ctx4["e20"][i4] < ctx4["e50"][i4] and c4h[i4]["c"] < ctx4["e20"][i4]:
                    out["S1_4H_EMA"].append(s_rec)
                if ctx4["swb"][i4] == -1:
                    out["S2_4H_SWING"].append(s_rec)

        # 2) 1H FVG Zones -> 15m Sniper Trigger (Zero-Lookahead)
        # Re-run minimal 1H state to collect active bearish FVGs with their exact creation sig_ts
        n1 = len(c1h)
        hi1 = [x["h"] for x in c1h]; lo1 = [x["l"] for x in c1h]
        op1 = [x["o"] for x in c1h]; cl1 = [x["c"] for x in c1h]
        atr14_1h = bgf.calc_atr(c1h, 14)
        sw_leg = 0; sw_hi = None; sw_hi_cr = False; sw_lo = None; sw_lo_cr = False
        sw_bias = 0; tr_top = hi1[0]; tr_bot = lo1[0]
        cum_dp = 0.0
        # Record per-1H-bar state at close: (sig_ts, sw_bias, eq_mid, atr14, new_bear_fvg_or_None)
        h1_close_ts = []
        h1_state = []
        for i in range(52, n1):
            if hi1[i] > tr_top: tr_top = hi1[i]
            if lo1[i] < tr_bot: tr_bot = lo1[i]
            prev = sw_leg
            if hi1[i - 50] > max(hi1[i - 49 : i + 1]): sw_leg = 0
            elif lo1[i - 50] < min(lo1[i - 49 : i + 1]): sw_leg = 1
            if sw_leg != prev:
                if sw_leg == 1: sw_lo = lo1[i - 50]; sw_lo_cr = False; tr_bot = sw_lo
                else: sw_hi = hi1[i - 50]; sw_hi_cr = False; tr_top = sw_hi
            if sw_hi is not None and (not sw_hi_cr) and cl1[i - 1] <= sw_hi and cl1[i] > sw_hi:
                sw_hi_cr = True; sw_bias = 1
            if sw_lo is not None and (not sw_lo_cr) and cl1[i - 1] >= sw_lo and cl1[i] < sw_lo:
                sw_lo_cr = True; sw_bias = -1
            new_fvg = None
            if op1[i - 1] > 0:
                dp = (cl1[i - 1] - op1[i - 1]) / (op1[i - 1] * 100.0)
                cum_dp += abs(dp)
                th = (cum_dp / i) * 2.0
                if hi1[i] < lo1[i - 2] and cl1[i - 1] < lo1[i - 2] and (-dp) > th:
                    new_fvg = {"top": lo1[i - 2], "bot": hi1[i], "created_ts": c1h[i]["t"] + IV_1H, "used": False}
            h1_close_ts.append(c1h[i]["t"] + IV_1H)
            h1_state.append((sw_bias, 0.5 * (tr_top + tr_bot), atr14_1h[i], new_fvg))

        atr15 = bgf.calc_atr(c15, 14)
        active_fvgs = []
        h1_ptr = 0
        for j in range(10, len(c15)):
            b = c15[j]
            bt = b["t"]
            sig_ts = bt + IV_15M
            # Advance closed 1H bars strictly <= bt (so 1H FVG was already known BEFORE this 15m bar opened)
            while h1_ptr < len(h1_close_ts) and h1_close_ts[h1_ptr] <= bt:
                nf = h1_state[h1_ptr][3]
                if nf is not None:
                    active_fvgs.insert(0, dict(nf))
                    if len(active_fvgs) > 10:
                        active_fvgs.pop()
                h1_ptr += 1

            # Mitigate FVGs on 15m high
            active_fvgs = [g for g in active_fvgs if b["h"] <= g["top"] and (bt - g["created_ts"]) <= 72 * IV_1H]
            if bt < start_ms or sig_ts > end_ms or h1_ptr == 0 or not active_fvgs:
                continue
            if not btc_dn_ok(bt):
                continue

            swb1, eq_mid, a1h, _ = h1_state[h1_ptr - 1]
            price = b["c"]
            if swb1 != -1 or price < eq_mid or a1h <= 0 or price <= 0:
                continue

            # Check 15m bearish MSS / rejection inside FVG:
            # touched FVG on current or previous 15m bar, current bar bearish & closes below prev 15m low
            touched = None
            for g in active_fvgs:
                if g["used"]:
                    continue
                if (bt - g["created_ts"]) < IV_1H:
                    continue
                if max(b["h"], c15[j - 1]["h"]) >= g["bot"]:
                    touched = g
                    break
            if touched is None:
                continue

            if b["c"] < b["o"] and b["c"] < c15[j - 1]["l"]:
                touched["used"] = True
                # Variant S3: 1H structural stop
                st_1h = touched["top"] + 0.1 * a1h
                sp_1h = abs(price - st_1h) / price * 100.0
                if 0.6 <= sp_1h <= 3.8:
                    rec3 = {
                        "sym": sym, "rule": "S3_15M_1HSL", "side": "SHORT", "bt": bt, "sig_ts": sig_ts,
                        "price": price, "stopP": st_1h, "stopPct": sp_1h, "score": 7.0,
                    }
                    out["S3_15M_1HSL"].append(rec3)
                    i4 = bisect.bisect_right(ctx4["close_ts"], sig_ts) - 1
                    if i4 >= 50 and ctx4["e20"][i4] < ctx4["e50"][i4] and c4h[i4]["c"] < ctx4["e20"][i4]:
                        out["S5_4H_EMA_15M"].append(dict(rec3, rule="S5_4H_EMA_15M"))

                # Variant S4: tight 15m stop
                st_15 = max(b["h"], c15[j - 1]["h"], c15[j - 2]["h"]) + 0.15 * atr15[j]
                sp_15 = abs(price - st_15) / price * 100.0
                if 0.6 <= sp_15 <= 3.5:
                    out["S4_15M_15MSL"].append({
                        "sym": sym, "rule": "S4_15M_15MSL", "side": "SHORT", "bt": bt, "sig_ts": sig_ts,
                        "price": price, "stopP": st_15, "stopPct": sp_15, "score": 7.0,
                    })

    return out


# =============================================================================
# LONG FUNNEL MTF GENERATORS
# =============================================================================
def gen_long_mtf_variants(cache: dict, exclude_btc: bool = False) -> dict:
    """
    Generates all LONG MTF variants strictly under BTC D1 UP:
      L0_E1_BASE:          Verified E1_LONG_BASE 1H
      L1_E1_PLUS_4H:       E1_LONG_BASE 1H + 4H EMA20 > EMA50
      L2_4H_UP_1H_PB_15M:  4H Uptrend + 1H Pullback (EMA20..EMA50) + 15m MSS/BOS
      L3_4H_MIRROR_15M:    4H Broken Resistance Mirror Retest + 15m Bullish Rejection
      L4_4H_SQUEEZE_15M:   4H Volatility Squeeze (24h) + 15m Breakout + RS > BTC
    """
    btc_d1, btc_1h_tr, btc_r24, _ = v3.build_btc_regime(cache)
    start_ms, end_ms = cache["start_ms"], cache["end_ms"]
    out = {k: [] for k in ("L0_E1_BASE", "L1_E1_PLUS_4H", "L2_4H_UP_1H_PB_15M", "L3_4H_MIRROR_15M", "L4_4H_SQUEEZE_15M")}

    # Baseline E1
    e1_all = df.gen_e1_long(cache, 0.45, 1.0, 1.5, exclude_btc)
    out["L0_E1_BASE"] = e1_all

    # Map 4H contexts per symbol
    ctx4_map = {}
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        c4h = cache["data"][sym]["4h"]
        if len(c4h) >= 60:
            ctx4_map[sym] = precompute_4h_context(c4h)

    for s in e1_all:
        ctx4 = ctx4_map.get(s["sym"])
        if not ctx4:
            continue
        i4 = bisect.bisect_right(ctx4["close_ts"], s["sig_ts"]) - 1
        if i4 >= 50 and ctx4["e20"][i4] > ctx4["e50"][i4]:
            out["L1_E1_PLUS_4H"].append(s)

    # Scan MTF 15m setups for L2, L3, L4
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        d = cache["data"][sym]
        c1d, c4h, c1h, c15 = d["1d"], d["4h"], d["1h"], d["15m"]
        if len(c1d) < 30 or len(c4h) < 60 or len(c1h) < 100 or len(c15) < 500:
            continue

        d1_info = lab.precompute_d1_levels(c1d)
        ctx4 = ctx4_map[sym]
        cl1 = [x["c"] for x in c1h]
        e20_1h = lab.calc_ema(cl1, 20)
        e50_1h = lab.calc_ema(cl1, 50)
        h1_close_ts = [x["t"] + IV_1H for x in c1h]

        atr15 = bgf.calc_atr(c15, 14)
        vol15 = [x["v"] for x in c15]

        # Precompute 4H broken resistance levels (for L3 mirror retest)
        # For each 4H bar k, track if it broke above max(hi[k-20:k-1])
        mirror_lvls = []  # list of (created_ts, lvl, expiry_ts)
        for k in range(25, len(c4h)):
            res_lvl = max(c4h[m]["h"] for m in range(k - 20, k - 1))
            if c4h[k - 1]["c"] <= res_lvl and c4h[k]["c"] > res_lvl and ctx4["e20"][k] > ctx4["e50"][k]:
                cts = c4h[k]["t"] + IV_4H
                mirror_lvls.append({"lvl": res_lvl, "cts": cts, "exp": cts + 8 * IV_4H, "used": False})

        last_l2_ts = -1
        last_l4_ts = -1
        cur_day = -1; day_hi = 0.0; day_lo = 1e18

        for j in range(30, len(c15)):
            b = c15[j]
            bt = b["t"]
            sig_ts = bt + IV_15M
            day_t = (bt // IV_1D) * IV_1D
            if day_t != cur_day:
                cur_day = day_t; day_hi = b["h"]; day_lo = b["l"]
            else:
                if b["h"] > day_hi: day_hi = b["h"]
                if b["l"] < day_lo: day_lo = b["l"]

            if bt < start_ms or sig_ts > end_ms:
                continue
            bdi = btc_d1.get(day_t)
            di = d1_info.get(day_t)
            if not bdi or not di or not bdi["d1_up"]:
                continue

            a1d = di["a1d"]
            a15 = atr15[j]
            price = b["c"]
            rng = b["h"] - b["l"]
            if a1d <= 0 or a15 <= 0 or price <= 0 or rng <= 0:
                continue

            i4 = bisect.bisect_right(ctx4["close_ts"], bt) - 1
            i1 = bisect.bisect_right(h1_close_ts, bt) - 1
            if i4 < 50 or i1 < 55:
                continue

            # Check BTC 1H trend not DOWN
            if btc_1h_tr.get(c1h[i1]["t"], "FLAT") == "DOWN":
                continue

            c24_ago = c1h[i1 - 24]["c"]
            ret24 = (c1h[i1]["c"] / c24_ago - 1.0) * 100.0 if c24_ago > 0 else 0.0
            rs_btc = ret24 - btc_r24.get(c1h[i1]["t"], 0.0)
            avg_v15 = sum(vol15[j - 20 : j]) / 20.0
            vr15 = b["v"] / avg_v15 if avg_v15 > 0 else 0.0
            body_r = (b["c"] - b["o"]) / rng

            # --- L2: 4H Uptrend + 1H Pullback (EMA20..EMA50) + 15m MSS/BOS ---
            if (bt - last_l2_ts) >= 4 * IV_1H:
                if ctx4["e20"][i4] > ctx4["e50"][i4] and c4h[i4]["c"] > ctx4["e20"][i4] and rs_btc >= 0.5:
                    # 1H pullback: recent 3 closed 1H bars touched <= EMA20 while staying > EMA50
                    pb_ok = (min(c1h[m]["l"] for m in range(i1 - 2, i1 + 1)) <= e20_1h[i1] and c1h[i1]["c"] > e50_1h[i1])
                    if pb_ok and body_r >= 0.50 and vr15 >= 1.3:
                        hi4_15 = max(c15[m]["h"] for m in range(j - 4, j))
                        if b["c"] > hi4_15 and c15[j - 1]["c"] <= hi4_15:
                            st = min(c15[m]["l"] for m in range(j - 6, j + 1)) - 0.15 * a15
                            sp = abs(price - st) / price * 100.0
                            if 0.7 <= sp <= 3.5:
                                out["L2_4H_UP_1H_PB_15M"].append({
                                    "sym": sym, "rule": "L2_4H_UP_1H_PB_15M", "side": "LONG",
                                    "bt": bt, "sig_ts": sig_ts, "price": price, "stopP": st, "stopPct": sp,
                                    "score": 8.0 + rs_btc,
                                })
                                last_l2_ts = bt

            # --- L3: 4H Mirror Level Retest + 15m Bullish Rejection ---
            for ml in mirror_lvls:
                if ml["used"] or bt < ml["cts"] or bt > ml["exp"]:
                    continue
                lvl = ml["lvl"]
                if b["l"] <= lvl * 1.003 and b["h"] >= lvl * 0.992 and b["c"] > lvl:
                    lo_wick = (min(b["o"], b["c"]) - b["l"]) / rng
                    if (b["c"] > b["o"] and body_r >= 0.45) or lo_wick >= 0.45:
                        st = min(b["l"], c15[j - 1]["l"]) - 0.2 * a15
                        sp = abs(price - st) / price * 100.0
                        if 0.7 <= sp <= 3.5:
                            ml["used"] = True
                            out["L3_4H_MIRROR_15M"].append({
                                "sym": sym, "rule": "L3_4H_MIRROR_15M", "side": "LONG",
                                "bt": bt, "sig_ts": sig_ts, "price": price, "stopP": st, "stopPct": sp,
                                "score": 9.0 + rs_btc,
                            })
                            break

            # --- L4: 4H Volatility Squeeze (24h) + 15m Breakout + RS ---
            if (bt - last_l4_ts) >= 6 * IV_1H:
                atr_used = ((day_hi - day_lo) / a1d) * 100.0
                if ctx4["e20"][i4] > ctx4["e50"][i4] and rs_btc >= 0.5 and atr_used <= 75.0:
                    sq = c4h[i4 - 5 : i4 + 1]
                    sq_hi = max(x["h"] for x in sq)
                    sq_lo = min(x["l"] for x in sq)
                    if (sq_hi - sq_lo) <= 1.2 * a1d:
                        if b["c"] > sq_hi and c15[j - 1]["c"] <= sq_hi and body_r >= 0.50 and vr15 >= 1.5:
                            st = min(c15[m]["l"] for m in range(j - 8, j + 1)) - 0.15 * a15
                            sp = abs(price - st) / price * 100.0
                            if 0.7 <= sp <= 3.5:
                                out["L4_4H_SQUEEZE_15M"].append({
                                    "sym": sym, "rule": "L4_4H_SQUEEZE_15M", "side": "LONG",
                                    "bt": bt, "sig_ts": sig_ts, "price": price, "stopP": st, "stopPct": sp,
                                    "score": 9.0 + rs_btc + vr15,
                                })
                                last_l4_ts = bt

    return out


def main():
    t0 = time.time()
    with open(TRAIN_CACHE, "r", encoding="utf-8") as f:
        train_c = json.load(f)
    with open(OOS_CACHE, "r", encoding="utf-8") as f:
        oos_c = json.load(f)
    comb_c = df.build_combined_cache(train_c, oos_c)

    print("[SHORT MTF] Generating signals...")
    sh_tr = gen_short_fvg_variants(train_c, False)
    sh_oo = gen_short_fvg_variants(oos_c, True)
    sh_cb = gen_short_fvg_variants(comb_c, False)

    print("[LONG MTF] Generating signals...")
    lg_tr = gen_long_mtf_variants(train_c, False)
    lg_oo = gen_long_mtf_variants(oos_c, True)
    lg_cb = gen_long_mtf_variants(comb_c, False)

    md = [
        "# MTF-Лаборатория (D1 + 4H + 1H + 15m): Раздельные воронки SHORT и LONG (45 монет × 180 дней)",
        "",
        "## 1. SHORT-воронка (MTF улучшения поверх `LUX_FVG_SHORT`, `RR 1:3.5`, `PortCap=3`)",
        "",
        "| Вариант | Выборка | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | Монеты+ | exTop3 |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :---: | ---: |",
    ]

    print("\n================ SHORT FUNNEL MTF (RR 1:3.5, TTL 72h, Cap=3) ================")
    for key in ("S0_BASE", "S1_4H_EMA", "S2_4H_SWING", "S3_15M_1HSL", "S4_15M_15MSL", "S5_4H_EMA_15M"):
        r_tr = df.eval_signals(sh_tr[key], train_c, 3.5, 72, 3)
        r_oo = df.eval_signals(sh_oo[key], oos_c, 3.5, 72, 3)
        r_cb = df.eval_signals(sh_cb[key], comb_c, 3.5, 72, 3)
        print(f"\n[{key}]")
        df.print_row("  TRAIN (25)", r_tr)
        df.print_row("  BLIND OOS (20)", r_oo)
        df.print_row("  COMBINED (45)", r_cb)
        for ds, r in (("Train-25", r_tr), ("OOS-20", r_oo), ("All-45", r_cb)):
            sn = r["sn"]
            md.append(
                f"| {key} | {ds} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
                f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | "
                f"{r['pm']}/6 | {r['mcl']} | {r['pos_syms']}/{r['tot_syms']} | {r['ex_top3']:+.1f}R |"
            )

    md.extend([
        "",
        "## 2. LONG-воронка (MTF стратегии `D1+4H+1H+15m`, `PortCap=3`)",
        "",
        "| Вариант | Выборка | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | Монеты+ | exTop3 |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :---: | ---: |",
    ])

    print("\n================ LONG FUNNEL MTF (TTL 96h, Cap=3) ================")
    long_specs = [
        ("L0_E1_BASE (1:3)", "L0_E1_BASE", 3.0),
        ("L1_E1_PLUS_4H (1:3)", "L1_E1_PLUS_4H", 3.0),
        ("L2_4H_UP_1H_PB_15M (1:3)", "L2_4H_UP_1H_PB_15M", 3.0),
        ("L2_4H_UP_1H_PB_15M (1:4)", "L2_4H_UP_1H_PB_15M", 4.0),
        ("L3_4H_MIRROR_15M (1:3)", "L3_4H_MIRROR_15M", 3.0),
        ("L3_4H_MIRROR_15M (1:4)", "L3_4H_MIRROR_15M", 4.0),
        ("L4_4H_SQUEEZE_15M (1:3)", "L4_4H_SQUEEZE_15M", 3.0),
        ("L4_4H_SQUEEZE_15M (1:4)", "L4_4H_SQUEEZE_15M", 4.0),
    ]
    for lbl, key, rr in long_specs:
        r_tr = df.eval_signals(lg_tr[key], train_c, rr, 96, 3)
        r_oo = df.eval_signals(lg_oo[key], oos_c, rr, 96, 3)
        r_cb = df.eval_signals(lg_cb[key], comb_c, rr, 96, 3)
        print(f"\n[{lbl}]")
        df.print_row("  TRAIN (25)", r_tr)
        df.print_row("  BLIND OOS (20)", r_oo)
        df.print_row("  COMBINED (45)", r_cb)
        for ds, r in (("Train-25", r_tr), ("OOS-20", r_oo), ("All-45", r_cb)):
            sn = r["sn"]
            md.append(
                f"| {lbl} | {ds} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
                f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | "
                f"{r['pm']}/6 | {r['mcl']} | {r['pos_syms']}/{r['tot_syms']} | {r['ex_top3']:+.1f}R |"
            )

    with open(REPORT_MTF, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(f"\n[DONE] Saved {REPORT_MTF} in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
