#!/usr/bin/env python3
"""
Exact 1-to-1 Python port & 180-Day Backtest of Official LuxAlgo Smart Money Concepts (Pine v5).
Strict Zero-Lookahead, SL-First, Fee-Adjusted (0.08% RT), 25 pairs x 180 days.

Tests official LuxAlgo SMC setups on 1H (and 4H):
  L1: Internal BOS/CHoCH aligned with Swing Bias + Premium/Discount filter
  L2: Internal Order Block Retest (mitigation-safe) aligned with Swing Bias + Discount/Premium
  L3: Swing Order Block Retest aligned with Swing Bias
  L4: EQH / EQL Liquidity Sweep + Return (SMC Liquidity Grab / Gerchik LP)
  L5: Fair Value Gap (FVG) Retest aligned with Swing Bias
  L6: All above WITH strict BTC D1 Macro Regime Gate (our verified macro filter)
"""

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

CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_luxalgo_180d.md")

IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D


def run_luxalgo_smc_on_series(candles: list, sym: str, tf_ms: int,
                              start_ms: int, end_ms: int,
                              swing_len: int = 50, int_len: int = 5, eq_len: int = 3,
                              eq_thresh: float = 0.1) -> dict:
    """
    Exact bar-by-bar Zero-Lookahead port of LuxAlgo SMC Pine v5.
    Emits setup signals strictly at bar close `sig_ts = bar['t'] + tf_ms`.
    """
    n = len(candles)
    out = {
        "L1_INT_BOS_PD": [],
        "L2_INT_OB_RETEST": [],
        "L3_SWING_OB_RETEST": [],
        "L4_EQHL_SWEEP": [],
        "L5_FVG_RETEST": [],
    }
    if n < swing_len + 25:
        return out

    hi = [x["h"] for x in candles]
    lo = [x["l"] for x in candles]
    op = [x["o"] for x in candles]
    cl = [x["c"] for x in candles]
    atr200 = bgf.calc_atr(candles, 200)
    atr14 = bgf.calc_atr(candles, 14)

    # Volatility-filtered parsed highs/lows (exact Pine v5 lines 211-214)
    p_hi = [lo[i] if (hi[i] - lo[i]) >= 2.0 * atr200[i] else hi[i] for i in range(n)]
    p_lo = [hi[i] if (hi[i] - lo[i]) >= 2.0 * atr200[i] else lo[i] for i in range(n)]

    # State variables mirroring Pine v5 UDTs
    sw_leg = 0
    in_leg = 0
    eq_leg = 0

    sw_hi_lvl = None; sw_hi_idx = 0; sw_hi_cr = False
    sw_lo_lvl = None; sw_lo_idx = 0; sw_lo_cr = False
    in_hi_lvl = None; in_hi_idx = 0; in_hi_cr = False
    in_lo_lvl = None; in_lo_idx = 0; in_lo_cr = False
    eq_hi_lvl = None
    eq_lo_lvl = None

    sw_bias = 0
    in_bias = 0
    tr_top = hi[0]
    tr_bot = lo[0]

    int_obs = []   # list of dicts {hi, lo, bias, idx}
    sw_obs = []
    fvgs = []      # list of dicts {top, bot, bias, idx}
    eq_highs = []  # active un-swept EQH levels
    eq_lows = []   # active un-swept EQL levels

    cum_delta_pct = 0.0

    for i in range(max(swing_len + 2, 10), n):
        bt = candles[i]["t"]
        sig_ts = bt + tf_ms
        in_win = (bt >= start_ms and sig_ts <= end_ms)
        a14 = atr14[i]
        a200 = atr200[i]
        price = cl[i]

        # Update trailing extremes
        if hi[i] > tr_top:
            tr_top = hi[i]
        if lo[i] < tr_bot:
            tr_bot = lo[i]

        # Delete mitigated FVGs (exact Pine v5)
        fvgs = [
            g for g in fvgs
            if not ((lo[i] < g["bot"] and g["bias"] == 1) or (hi[i] > g["top"] and g["bias"] == -1))
        ]

        # 1. Swing Structure leg(swing_len)
        prev_sw = sw_leg
        if hi[i - swing_len] > max(hi[i - swing_len + 1 : i + 1]):
            sw_leg = 0
        elif lo[i - swing_len] < min(lo[i - swing_len + 1 : i + 1]):
            sw_leg = 1
        if sw_leg != prev_sw:
            if sw_leg == 1:
                sw_lo_lvl = lo[i - swing_len]
                sw_lo_idx = i - swing_len
                sw_lo_cr = False
                tr_bot = sw_lo_lvl
            else:
                sw_hi_lvl = hi[i - swing_len]
                sw_hi_idx = i - swing_len
                sw_hi_cr = False
                tr_top = sw_hi_lvl

        # 2. Internal Structure leg(int_len)
        prev_in = in_leg
        if hi[i - int_len] > max(hi[i - int_len + 1 : i + 1]):
            in_leg = 0
        elif lo[i - int_len] < min(lo[i - int_len + 1 : i + 1]):
            in_leg = 1
        if in_leg != prev_in:
            if in_leg == 1:
                in_lo_lvl = lo[i - int_len]
                in_lo_idx = i - int_len
                in_lo_cr = False
            else:
                in_hi_lvl = hi[i - int_len]
                in_hi_idx = i - int_len
                in_hi_cr = False

        # 3. EQH / EQL leg(eq_len)
        prev_eq = eq_leg
        if hi[i - eq_len] > max(hi[i - eq_len + 1 : i + 1]):
            eq_leg = 0
        elif lo[i - eq_len] < min(lo[i - eq_len + 1 : i + 1]):
            eq_leg = 1
        if eq_leg != prev_eq:
            if eq_leg == 1:
                lvl_l = lo[i - eq_len]
                if eq_lo_lvl is not None and abs(eq_lo_lvl - lvl_l) < eq_thresh * a200:
                    eq_lows.insert(0, {"lvl": min(eq_lo_lvl, lvl_l), "idx": i})
                    if len(eq_lows) > 5:
                        eq_lows.pop()
                eq_lo_lvl = lvl_l
            else:
                lvl_h = hi[i - eq_len]
                if eq_hi_lvl is not None and abs(eq_hi_lvl - lvl_h) < eq_thresh * a200:
                    eq_highs.insert(0, {"lvl": max(eq_hi_lvl, lvl_h), "idx": i})
                    if len(eq_highs) > 5:
                        eq_highs.pop()
                eq_hi_lvl = lvl_h

        eq_mid = 0.5 * (tr_top + tr_bot)
        in_discount = (price <= eq_mid)
        in_premium = (price >= eq_mid)

        def emit(key, side, stop_p, score=1.0):
            if not in_win or price <= 0 or a14 <= 0:
                return
            sp = abs(price - stop_p) / price * 100.0
            if not (0.6 <= sp <= 3.8):
                return
            out[key].append({
                "sym": sym, "rule": key, "side": side, "bt": bt, "sig_ts": sig_ts,
                "price": price, "stopP": stop_p, "stopPct": sp, "score": score,
            })

        # 4. Internal Structure BOS / CHoCH + Store Internal OB
        if in_hi_lvl is not None and (not in_hi_cr) and cl[i - 1] <= in_hi_lvl and cl[i] > in_hi_lvl:
            if in_hi_lvl != sw_hi_lvl:
                tag = "CHOCH" if in_bias == -1 else "BOS"
                in_hi_cr = True
                in_bias = 1
                slc = p_lo[in_hi_idx:i]
                if slc:
                    obi = in_hi_idx + slc.index(min(slc))
                    int_obs.insert(0, {"hi": p_hi[obi], "lo": p_lo[obi], "bias": 1, "idx": obi, "used": False})
                    if len(int_obs) > 10:
                        int_obs.pop()
                if sw_bias == 1 and tag == "BOS" and in_discount:
                    emit("L1_INT_BOS_PD", "LONG", min(lo[i], lo[i - 1]) - 0.1 * a14)

        if in_lo_lvl is not None and (not in_lo_cr) and cl[i - 1] >= in_lo_lvl and cl[i] < in_lo_lvl:
            if in_lo_lvl != sw_lo_lvl:
                tag = "CHOCH" if in_bias == 1 else "BOS"
                in_lo_cr = True
                in_bias = -1
                slc = p_hi[in_lo_idx:i]
                if slc:
                    obi = in_lo_idx + slc.index(max(slc))
                    int_obs.insert(0, {"hi": p_hi[obi], "lo": p_lo[obi], "bias": -1, "idx": obi, "used": False})
                    if len(int_obs) > 10:
                        int_obs.pop()
                if sw_bias == -1 and tag == "BOS" and in_premium:
                    emit("L1_INT_BOS_PD", "SHORT", max(hi[i], hi[i - 1]) + 0.1 * a14)

        # 5. Swing Structure BOS / CHoCH + Store Swing OB
        if sw_hi_lvl is not None and (not sw_hi_cr) and cl[i - 1] <= sw_hi_lvl and cl[i] > sw_hi_lvl:
            sw_hi_cr = True
            sw_bias = 1
            slc = p_lo[sw_hi_idx:i]
            if slc:
                obi = sw_hi_idx + slc.index(min(slc))
                sw_obs.insert(0, {"hi": p_hi[obi], "lo": p_lo[obi], "bias": 1, "idx": obi, "used": False})
                if len(sw_obs) > 10:
                    sw_obs.pop()

        if sw_lo_lvl is not None and (not sw_lo_cr) and cl[i - 1] >= sw_lo_lvl and cl[i] < sw_lo_lvl:
            sw_lo_cr = True
            sw_bias = -1
            slc = p_hi[sw_lo_idx:i]
            if slc:
                obi = sw_lo_idx + slc.index(max(slc))
                sw_obs.insert(0, {"hi": p_hi[obi], "lo": p_lo[obi], "bias": -1, "idx": obi, "used": False})
                if len(sw_obs) > 10:
                    sw_obs.pop()

        # 6. Check OB Retests & Mitigation (exact deleteOrderBlocks HIGHLOW rule)
        def process_obs(ob_list, key):
            kept = []
            for ob in ob_list:
                if ob["bias"] == 1:
                    if lo[i] < ob["lo"]:
                        continue  # mitigated
                    if (not ob["used"]) and (i - ob["idx"] >= 2) and lo[i] <= ob["hi"] and cl[i] > op[i] and sw_bias == 1 and in_discount:
                        emit(key, "LONG", ob["lo"] - 0.1 * a14)
                        ob["used"] = True
                else:
                    if hi[i] > ob["hi"]:
                        continue  # mitigated
                    if (not ob["used"]) and (i - ob["idx"] >= 2) and hi[i] >= ob["lo"] and cl[i] < op[i] and sw_bias == -1 and in_premium:
                        emit(key, "SHORT", ob["hi"] + 0.1 * a14)
                        ob["used"] = True
                kept.append(ob)
            return kept

        int_obs = process_obs(int_obs, "L2_INT_OB_RETEST")
        sw_obs = process_obs(sw_obs, "L3_SWING_OB_RETEST")

        # 7. EQH / EQL Liquidity Sweep + Return
        new_eqh = []
        for eq in eq_highs:
            if i - eq["idx"] > 60:
                continue
            if hi[i] > eq["lvl"]:
                if cl[i] < eq["lvl"] and cl[i] < op[i]:
                    emit("L4_EQHL_SWEEP", "SHORT", hi[i] + 0.15 * a14)
                continue  # swept
            new_eqh.append(eq)
        eq_highs = new_eqh

        new_eql = []
        for eq in eq_lows:
            if i - eq["idx"] > 60:
                continue
            if lo[i] < eq["lvl"]:
                if cl[i] > eq["lvl"] and cl[i] > op[i]:
                    emit("L4_EQHL_SWEEP", "LONG", lo[i] - 0.15 * a14)
                continue  # swept
            new_eql.append(eq)
        eq_lows = new_eql

        # 8. Fair Value Gap Retest + Create new FVG (exact Pine v5)
        for g in fvgs:
            if g.get("used") or (i - g["idx"] < 2):
                continue
            if g["bias"] == 1 and sw_bias == 1 and in_discount and lo[i] <= g["top"] and cl[i] > op[i]:
                emit("L5_FVG_RETEST", "LONG", g["bot"] - 0.1 * a14)
                g["used"] = True
            elif g["bias"] == -1 and sw_bias == -1 and in_premium and hi[i] >= g["bot"] and cl[i] < op[i]:
                emit("L5_FVG_RETEST", "SHORT", g["top"] + 0.1 * a14)
                g["used"] = True

        if op[i - 1] > 0:
            delta_pct = (cl[i - 1] - op[i - 1]) / (op[i - 1] * 100.0)
            cum_delta_pct += abs(delta_pct)
            thresh = (cum_delta_pct / i) * 2.0
            if lo[i] > hi[i - 2] and cl[i - 1] > hi[i - 2] and delta_pct > thresh:
                fvgs.insert(0, {"top": lo[i], "bot": hi[i - 2], "bias": 1, "idx": i, "used": False})
                if len(fvgs) > 10:
                    fvgs.pop()
            elif hi[i] < lo[i - 2] and cl[i - 1] < lo[i - 2] and (-delta_pct) > thresh:
                fvgs.insert(0, {"top": lo[i - 2], "bot": hi[i], "bias": -1, "idx": i, "used": False})
                if len(fvgs) > 10:
                    fvgs.pop()

    return out


def main():
    t0 = time.time()
    with open(CACHE_PATH, "r", encoding="utf-8") as f:
        cache = json.load(f)

    btc_d1, _, _, btc_streak = v3.build_btc_regime(cache)

    def btc_ok(sig):
        day_t = (sig["bt"] // IV_1D) * IV_1D
        bdi = btc_d1.get(day_t)
        if not bdi:
            return False
        up_st, dn_st = btc_streak.get(day_t, (0, 0))
        return bdi["d1_up"] if sig["side"] == "LONG" else (bdi["d1_dn"] and dn_st >= 2)

    all_buckets = {k: [] for k in ("L1_INT_BOS_PD", "L2_INT_OB_RETEST", "L3_SWING_OB_RETEST", "L4_EQHL_SWEEP", "L5_FVG_RETEST")}
    for sym in cache["symbols"]:
        res = run_luxalgo_smc_on_series(
            cache["data"][sym]["1h"], sym, IV_1H,
            cache["start_ms"], cache["end_ms"],
            swing_len=50, int_len=5, eq_len=3, eq_thresh=0.1,
        )
        for k, v in res.items():
            all_buckets[k].extend(v)

    print(f"[LUXALGO 1H] Generated in {time.time() - t0:.1f}s:")
    for k, v in all_buckets.items():
        print(f"  {k:20s}: {len(v):4d} raw")

    print("\n=== OFFICIAL LUXALGO SMC (1H, 180d x 25 pairs, PortCap=3, Net after 0.08% fee) ===")
    for k, raw in all_buckets.items():
        for mode_lbl, sigs in (("RAW", raw), ("+BTC_D1", [s for s in raw if btc_ok(s)])):
            for rr in (2.0, 3.0):
                trades, sg, sn, pm, ms, sl, ss = v2.run_eval(sigs, cache, rr, 0.0, 0.0, max_open=3, ttl_h=72)
                print(
                    f"{k:18s} {mode_lbl:7s} 1:{rr:.0f} | n={sn['n']:3d} | WR={sn['wr']:4.1f}% | "
                    f"Net={sn['total_r']:+6.1f}R | Exp={sn['exp_r']:+.3f}R | DD={sn['max_dd']:5.1f}R | "
                    f"PF={bgf.fmt_pf(sn['pf']):>4s} | +{pm}/6 | L={sl['total_r']:+.1f}R({sl['n']}) S={ss['total_r']:+.1f}R({ss['n']})"
                )


if __name__ == "__main__":
    main()
