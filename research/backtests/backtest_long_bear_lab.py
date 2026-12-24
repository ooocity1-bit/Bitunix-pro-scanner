#!/usr/bin/env python3
"""
Глубокая адаптация Воронки №1 (КРИПТО LONG) под шортовый / падающий рынок BTC (BTC D1_DN).
Тестирование на 45 монетах (Train-25 + Blind OOS-20) x 180 дней.
Zero-Lookahead, 15m SL-First, Net после 0.08% RT комиссии, независимый PortCap.
"""

import json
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
import backtest_lab_v3 as v3
import backtest_luxalgo_smc as lux
import backtest_dual_funnels as df

TRAIN_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
OOS_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_oos_20.json")

IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D
FEE_RT = 0.08


def calc_ema(vals, period: int):
    if not vals:
        return []
    k = 2.0 / (period + 1.0)
    out = [vals[0]]
    for x in vals[1:]:
        out.append(x * k + out[-1] * (1.0 - k))
    return out


def calc_atr(candles, period: int = 14):
    n = len(candles)
    if n == 0:
        return []
    tr = [candles[0]["h"] - candles[0]["l"]]
    for i in range(1, n):
        h, l, pc = candles[i]["h"], candles[i]["l"], candles[i - 1]["c"]
        tr.append(max(h - l, abs(h - pc), abs(l - pc)))
    out = [tr[0]]
    for i in range(1, n):
        if i < period:
            out.append(sum(tr[:i + 1]) / (i + 1))
        else:
            out.append((out[-1] * (period - 1) + tr[i]) / period)
    return out


def build_btc_context_full(cache: dict):
    """Полный Zero-Lookahead контекст BTC по 1D, 4H, 1H."""
    btc_d1, btc_h1_map, _, btc_streak = v3.build_btc_regime(cache)
    b1h = cache["data"]["BTCUSDT"]["1h"]
    b4h = cache["data"]["BTCUSDT"]["4h"]
    b1d = cache["data"]["BTCUSDT"]["1d"]

    # 1H BTC EMA20/50 + ret24 + ret48 + ret72
    c1h_cl = [x["c"] for x in b1h]
    e20_1h = calc_ema(c1h_cl, 20)
    e50_1h = calc_ema(c1h_cl, 50)
    btc_1h_info = {}
    for i, bar in enumerate(b1h):
        r24 = ((bar["c"] - b1h[i - 24]["c"]) / b1h[i - 24]["c"] * 100.0) if i >= 24 and b1h[i - 24]["c"] > 0 else 0.0
        r48 = ((bar["c"] - b1h[i - 48]["c"]) / b1h[i - 48]["c"] * 100.0) if i >= 48 and b1h[i - 48]["c"] > 0 else 0.0
        r72 = ((bar["c"] - b1h[i - 72]["c"]) / b1h[i - 72]["c"] * 100.0) if i >= 72 and b1h[i - 72]["c"] > 0 else 0.0
        r4 = ((bar["c"] - b1h[i - 4]["c"]) / b1h[i - 4]["c"] * 100.0) if i >= 4 and b1h[i - 4]["c"] > 0 else 0.0
        e_dir = "UP" if e20_1h[i] > e50_1h[i] else "DOWN"
        btc_1h_info[bar["t"]] = {
            "c": bar["c"], "e_dir": e_dir, "r4": r4, "r24": r24, "r48": r48, "r72": r72,
            "green": bar["c"] > bar["o"]
        }

    # 4H BTC ret24 / EMA
    c4h_cl = [x["c"] for x in b4h]
    e10_4h = calc_ema(c4h_cl, 10)
    e21_4h = calc_ema(c4h_cl, 21)
    btc_4h_info = {}
    for i, bar in enumerate(b4h):
        r24 = ((bar["c"] - b4h[i - 6]["c"]) / b4h[i - 6]["c"] * 100.0) if i >= 6 and b4h[i - 6]["c"] > 0 else 0.0
        r72 = ((bar["c"] - b4h[i - 18]["c"]) / b4h[i - 18]["c"] * 100.0) if i >= 18 and b4h[i - 18]["c"] > 0 else 0.0
        btc_4h_info[bar["t"]] = {
            "c": bar["c"], "e_up": e10_4h[i] > e21_4h[i], "r24": r24, "r72": r72,
            "green": bar["c"] > bar["o"]
        }

    # Статистика режимов BTC
    up_days = sum(1 for k, v in btc_d1.items() if k >= cache["start_ms"] and v["d1_up"])
    dn_days = sum(1 for k, v in btc_d1.items() if k >= cache["start_ms"] and v["d1_dn"])
    last35 = [b for b in b1d if b["t"] >= cache["end_ms"] - 35 * IV_1D]
    p_start35 = last35[0]["o"] if last35 else 0
    p_end35 = last35[-1]["c"] if last35 else 0
    chg35 = (p_end35 - p_start35) / p_start35 * 100.0 if p_start35 > 0 else 0.0
    return {
        "d1": btc_d1, "streak": btc_streak, "h1": btc_1h_info, "h4": btc_4h_info,
        "up_days": up_days, "dn_days": dn_days, "chg35": chg35,
        "p_start35": p_start35, "p_end35": p_end35,
    }


def coin_d1_map(c1d):
    """Для каждого дня day_t возвращает состояние ПО ЗАКРЫТИЮ ПРЕДЫДУЩЕГО дня (Zero-Lookahead!)."""
    if len(c1d) < 25:
        return {}
    cl = [x["c"] for x in c1d]
    e10 = calc_ema(cl, 10)
    e21 = calc_ema(cl, 21)
    a14 = calc_atr(c1d, 14)
    out = {}
    for i in range(22, len(c1d)):
        # На день c1d[i]["t"] знаем только закрытие i-1!
        p = i - 1
        out[c1d[i]["t"]] = {
            "up": (e10[p] > e21[p]) and (cl[p] > e21[p]),
            "above_e21": cl[p] > e21[p],
            "atr1d": a14[p],
            "prev_c": cl[p],
            "day_o": c1d[i]["o"],
        }
    return out


def lux_4h_bias_series(c4h, swing_len: int = 25):
    """Zero-Lookahead серия 4H LuxAlgo Swing Bias (+1 / -1 / 0) на каждом баре."""
    n = len(c4h)
    out = [0] * n
    if n < swing_len + 10:
        return out
    h = [x["h"] for x in c4h]
    l = [x["l"] for x in c4h]
    c = [x["c"] for x in c4h]
    sw_leg = 0
    sw_hi = None; sw_lo = None
    sw_hi_cr = False; sw_lo_cr = False
    sw_bias = 0
    for i in range(swing_len + 2, n):
        prev_sw = sw_leg
        if h[i - swing_len] > max(h[i - swing_len + 1:i + 1]):
            sw_leg = 0
        elif l[i - swing_len] < min(l[i - swing_len + 1:i + 1]):
            sw_leg = 1
        if sw_leg != prev_sw:
            if sw_leg == 1:
                sw_lo = l[i - swing_len]; sw_lo_cr = False
            else:
                sw_hi = h[i - swing_len]; sw_hi_cr = False
        if sw_hi is not None and (not sw_hi_cr) and c[i - 1] <= sw_hi and c[i] > sw_hi:
            sw_hi_cr = True; sw_bias = 1
        if sw_lo is not None and (not sw_lo_cr) and c[i - 1] >= sw_lo and c[i] < sw_lo:
            sw_lo_cr = True; sw_bias = -1
        out[i] = sw_bias
    return out


def eval_custom(sigs: list, cache: dict, rr: float, ttl: int,
                be_trig: float = 0.0, max_open: int = 3, max_per_bar: int = 2,
                filter_regime: str = "ALL", btc_ctx: dict = None):
    """Честная симуляция 15m SL-First + опциональный БУ (be_trig > 0) + фильтр режима BTC."""
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    end_ms = cache["end_ms"]
    cut_35d = end_ms - 35 * IV_1D

    filt = []
    for s in sigs:
        if filter_regime != "ALL" and btc_ctx:
            day_t = (s["bt"] // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi:
                continue
            if filter_regime == "BEAR" and not bdi["d1_dn"]:
                continue
            if filter_regime == "BULL" and not bdi["d1_up"]:
                continue
            if filter_regime == "LAST35" and s["sig_ts"] < cut_35d:
                continue
        filt.append(s)

    simmed = []
    for s in filt:
        sym = s["sym"]
        # Если be_trig > 0, симулируем точный 15m SL-First с переводом в БУ
        if be_trig > 0:
            sim = sim_15m_be(
                s["price"], s["stopP"], "LONG", s["sig_ts"],
                cache["data"][sym]["15m"], c15_ts[sym],
                rr=rr, be_trig=be_trig, ttl_h=ttl
            )
        else:
            sim = v2.simulate_trade_trail(
                s["price"], s["stopP"], "LONG", s["sig_ts"],
                cache["data"][sym]["15m"], c15_ts[sym],
                rr_mult=rr, trail_r=0.0, activate_r=0.0, ttl_hours=ttl,
            )
        fee_r = FEE_RT / max(s["stopPct"], 0.1)
        rec = dict(s)
        rec["sim"] = sim
        rec["sim_net"] = dict(sim, r=sim["r"] - fee_r)
        simmed.append(rec)

    trades = v2.apply_portfolio_cap(simmed, max_open=max_open, max_per_bar=max_per_bar)
    sn = bgf.compute_stats(trades, "sim_net")
    pm, ms = lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
    by_sym = {}
    for t in trades:
        by_sym[t["sym"]] = by_sym.get(t["sym"], 0.0) + t["sim_net"]["r"]
    top3_sum = sum(v for _, v in sorted(by_sym.items(), key=lambda x: x[1], reverse=True)[:3])
    ex_top3 = sn["total_r"] - top3_sum
    # Last 35d subset
    t35 = [t for t in trades if t["sig_ts"] >= cut_35d]
    r35 = sum(t["sim_net"]["r"] for t in t35)
    return {
        "n": sn["n"], "wr": sn["wr"], "net_r": sn["total_r"], "exp": sn["exp_r"],
        "dd": sn["max_dd"], "pf": sn["pf"], "pm": pm, "ms": ms,
        "pos_s": sum(1 for v in by_sym.values() if v > 0), "tot_s": len(by_sym),
        "ex3": ex_top3, "n35": len(t35), "r35": r35, "trades": trades
    }


def sim_15m_be(entry, stop_p, side, sig_ts, c15, c15_ts, rr=2.5, be_trig=1.2, ttl_h=72):
    import bisect
    risk = abs(entry - stop_p)
    if risk <= 0:
        return {"r": 0.0, "status": "TTL", "exit_ts": sig_ts}
    tp = entry + rr * risk
    be_px = entry + be_trig * risk
    end_ts = sig_ts + ttl_h * 3600 * 1000
    idx = bisect.bisect_left(c15_ts, sig_ts)
    hit_be = False
    last_c = entry
    last_t = sig_ts
    for i in range(idx, len(c15)):
        b = c15[i]
        if b["t"] > end_ts:
            break
        last_c = b["c"]
        last_t = b["t"] + 900000
        eff_sl = entry if hit_be else stop_p
        if b["l"] <= eff_sl:
            return {"r": 0.0 if hit_be else -1.0, "status": "BE" if hit_be else "SL", "exit_ts": last_t}
        if b["h"] >= tp:
            return {"r": rr, "status": "TP", "exit_ts": last_t}
        if (not hit_be) and b["h"] >= be_px:
            hit_be = True
    cur_r = (last_c - entry) / risk
    return {"r": cur_r, "status": "TTL", "exit_ts": last_t}


# =============================================================================
# ГЕНЕРАТОРЫ КАНДИДАТОВ ДЛЯ ШОРТОВОГО РЫНКА (BTC D1_DN)
# =============================================================================

def gen_bear_rs_breakout_1h(cache, btc_ctx, rs_min=5.0, rs72_min=0.0,
                            req_coin_d1=True, req_btc_1h_not_dn=False,
                            base_atr=0.45, vol_mult=1.5, stop_hi=3.5, exclude_btc=True):
    """Семейство A: Относительная сила (Анти-BTC) — пробой плотной базы 1H на монетах-лидерах во время BTC D1_DN."""
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        c1h = cache["data"][sym]["1h"]
        c1d = cache["data"][sym]["1d"]
        d1m = coin_d1_map(c1d)
        if len(c1h) < 80 or not d1m:
            continue
        a1h = calc_atr(c1h, 14)
        for i in range(73, len(c1h)):
            bar = c1h[i]
            bt = bar["t"]
            if bt < cache["start_ms"] or bt > cache["end_ms"]:
                continue
            day_t = (bt // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi or not bdi["d1_dn"]:
                continue
            bi1 = btc_ctx["h1"].get(bt)
            if not bi1:
                continue
            if req_btc_1h_not_dn and bi1["e_dir"] == "DOWN":
                continue
            cd = d1m.get(day_t)
            if not cd or cd["atr1d"] <= 0:
                continue
            if req_coin_d1 and not cd["up"]:
                continue
            price = bar["c"]
            if price <= 0 or bar["c"] <= bar["o"]:
                continue
            # RS 24h & 72h
            c24 = c1h[i - 24]["c"]
            c72 = c1h[i - 72]["c"]
            if c24 <= 0 or c72 <= 0:
                continue
            rs24 = ((price - c24) / c24 * 100.0) - bi1["r24"]
            rs72 = ((price - c72) / c72 * 100.0) - bi1["r72"]
            if rs24 < rs_min or rs72 < rs72_min:
                continue
            # Плотная база 6 баров
            b6 = c1h[i - 6:i]
            b_hi = max(x["h"] for x in b6)
            b_lo = min(x["l"] for x in b6)
            if (b_hi - b_lo) > base_atr * cd["atr1d"]:
                continue
            # Пробой 24ч хай
            hi24 = max(x["h"] for x in c1h[i - 24:i])
            prev = c1h[i - 1]
            if not (bar["c"] > hi24 and prev["c"] <= hi24 * 1.002):
                continue
            # Объём + тело свечи
            v20 = [x["v"] for x in c1h[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < vol_mult * avg_v:
                continue
            rng = bar["h"] - bar["l"]
            if rng <= 0 or (bar["c"] - bar["o"]) / rng < 0.55:
                continue
            stop_p = b_lo - 0.1 * a1h[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (0.6 <= sp <= stop_hi):
                continue
            if (price - stop_p) < 0.08 * cd["atr1d"]:
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + IV_1H,
                "price": price, "stopP": stop_p, "stopPct": sp, "score": rs24, "rule": "A_RS_BASE"
            })
    return sigs


def gen_bear_sweep_lp(cache, btc_ctx, tf_key="1h", lb=36, wick_min=0.45,
                      vol_mult=1.5, drop24_max=0.0, req_btc_stab=False,
                      stop_lo=0.6, stop_hi=4.0, exclude_btc=True):
    """Семейство B: Выкуп паники / Liquidity Sweep (ЛП минимума lb баров + длинный фитиль + объём) при BTC D1_DN."""
    tf_ms = IV_1H if tf_key == "1h" else IV_4H
    b24 = 24 if tf_key == "1h" else 6
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        arr = cache["data"][sym][tf_key]
        if len(arr) < lb + 30:
            continue
        a14 = calc_atr(arr, 14)
        for i in range(max(lb + 2, b24 + 2), len(arr)):
            bar = arr[i]
            bt = bar["t"]
            if bt < cache["start_ms"] or bt > cache["end_ms"]:
                continue
            day_t = (bt // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi or not bdi["d1_dn"]:
                continue
            if req_btc_stab:
                bi = btc_ctx["h1"].get(bt) if tf_key == "1h" else btc_ctx["h4"].get(bt)
                if not bi or not bi["green"]:
                    continue
            lvl = min(x["l"] for x in arr[i - lb:i])
            price = bar["c"]
            if price <= 0:
                continue
            # Sweep ниже lvl и возврат закрытием выше lvl (зелёная свеча или сильный выкуп)
            if not (bar["l"] < lvl and price > lvl and price >= bar["o"]):
                continue
            rng = bar["h"] - bar["l"]
            if rng <= 0:
                continue
            lower_wick = (min(bar["o"], bar["c"]) - bar["l"]) / rng
            if lower_wick < wick_min:
                continue
            # Перепроданность перед свипом (если задана)
            if drop24_max < 0:
                p24 = arr[i - b24]["c"]
                if p24 <= 0 or ((price - p24) / p24 * 100.0) > drop24_max:
                    continue
            # Объём кульминации
            v20 = [x["v"] for x in arr[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < vol_mult * avg_v:
                continue
            stop_p = bar["l"] - 0.1 * a14[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (stop_lo <= sp <= stop_hi):
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + tf_ms,
                "price": price, "stopP": stop_p, "stopPct": sp,
                "score": lower_wick * (bar["v"] / avg_v), "rule": f"B_SWEEP_{tf_key.upper()}"
            })
    return sigs


def gen_bear_oversold_snapback(cache, btc_ctx, tf_key="1h", drop_bars=24,
                               drop_pct=-8.0, vol_mult=1.8, btc_drop24_max=0.0,
                               stop_hi=4.5, exclude_btc=True):
    """Семейство D: Капитуляция и резкий отскок (Oversold Snapback) на сильном сливе."""
    tf_ms = IV_1H if tf_key == "1h" else IV_4H
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        arr = cache["data"][sym][tf_key]
        if len(arr) < drop_bars + 25:
            continue
        cl = [x["c"] for x in arr]
        e20 = calc_ema(cl, 20)
        a14 = calc_atr(arr, 14)
        for i in range(drop_bars + 5, len(arr)):
            bar = arr[i]
            prev = arr[i - 1]
            bt = bar["t"]
            if bt < cache["start_ms"] or bt > cache["end_ms"]:
                continue
            day_t = (bt // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi or not bdi["d1_dn"]:
                continue
            if btc_drop24_max < 0:
                bi = btc_ctx["h1"].get(bt) if tf_key == "1h" else btc_ctx["h4"].get(bt)
                if not bi or bi["r24"] > btc_drop24_max:
                    continue
            price = bar["c"]
            p_old = arr[i - drop_bars]["c"]
            if price <= 0 or p_old <= 0 or e20[i] <= 0:
                continue
            # Сильное падение до текущей свечи + цена под EMA20
            ret = (prev["c"] - p_old) / p_old * 100.0
            if ret > drop_pct:
                continue
            if price >= e20[i]:
                continue
            # Сильная разворотная зелёная свеча (поглощение / сильное закрытие в верхней трети)
            rng = bar["h"] - bar["l"]
            if rng <= 0 or bar["c"] <= bar["o"]:
                continue
            close_pos = (bar["c"] - bar["l"]) / rng
            if close_pos < 0.65:
                continue
            v20 = [x["v"] for x in arr[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < vol_mult * avg_v:
                continue
            stop_p = min(bar["l"], prev["l"]) - 0.1 * a14[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (0.8 <= sp <= stop_hi):
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + tf_ms,
                "price": price, "stopP": stop_p, "stopPct": sp,
                "score": abs(ret), "rule": f"D_SNAP_{tf_key.upper()}"
            })
    return sigs


def gen_bear_4h_struct_fvg_long(cache, btc_ctx, tf_key="1h", rs_min=3.0,
                                req_coin_d1=True, req_4h_up=True, req_btc_1h_up=False,
                                exclude_btc=True):
    """Семейство E: Монета в собственном аптренде (4H LuxSwing UP + D1 UP + RS) -> ретест Bullish FVG в Discount."""
    tf_ms = IV_1H if tf_key == "1h" else IV_4H
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        c1h = cache["data"][sym]["1h"]
        c4h = cache["data"][sym]["4h"]
        c1d = cache["data"][sym]["1d"]
        d1m = coin_d1_map(c1d)
        if len(c4h) < 40 or len(c1h) < 60:
            continue
        b4_bias = lux_4h_bias_series(c4h, swing_len=25)
        b4_map = {c4h[k]["t"]: b4_bias[k] for k in range(len(c4h))}
        arr = c1h if tf_key == "1h" else c4h
        res = lux.run_luxalgo_smc_on_series(
            arr, sym, tf_ms, cache["start_ms"], cache["end_ms"],
            swing_len=35 if tf_key == "1h" else 20, int_len=5, eq_len=3, eq_thresh=0.1,
        )
        # Индекс времени для RS24
        t_idx = {arr[k]["t"]: k for k in range(len(arr))}
        step24 = 24 if tf_key == "1h" else 6
        for s in res["L5_FVG_RETEST"]:
            if s["side"] != "LONG":
                continue
            bt = s["bt"]
            day_t = (bt // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi or not bdi["d1_dn"]:
                continue
            if req_coin_d1:
                cd = d1m.get(day_t)
                if not cd or not cd["up"]:
                    continue
            if req_4h_up:
                t4 = ((bt - 1) // IV_4H) * IV_4H
                if b4_map.get(t4, 0) != 1:
                    continue
            bi1 = btc_ctx["h1"].get(bt)
            if req_btc_1h_up and (not bi1 or bi1["e_dir"] != "UP"):
                continue
            if rs_min > -99 and bi1:
                idx = t_idx.get(bt, -1)
                if idx < step24:
                    continue
                p0 = arr[idx - step24]["c"]
                if p0 <= 0:
                    continue
                rs24 = ((s["price"] - p0) / p0 * 100.0) - bi1["r24"]
                if rs24 < rs_min:
                    continue
            sigs.append(dict(s, rule=f"E_FVG_{tf_key.upper()}", score=7.0))
    return sigs


def gen_bear_relief_rally_break(cache, btc_ctx, rs_min=2.0, btc_r4_min=0.8,
                                req_btc_1h_up=True, exclude_btc=True):
    """Семейство F: Отскок BTC (Relief Rally) — BTC 1H переходит в UP / даёт импульс вверх, берём пробой 1H базы сильного альта."""
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        c1h = cache["data"][sym]["1h"]
        c1d = cache["data"][sym]["1d"]
        d1m = coin_d1_map(c1d)
        if len(c1h) < 50 or not d1m:
            continue
        a1h = calc_atr(c1h, 14)
        for i in range(30, len(c1h)):
            bar = c1h[i]
            bt = bar["t"]
            if bt < cache["start_ms"] or bt > cache["end_ms"]:
                continue
            day_t = (bt // IV_1D) * IV_1D
            bdi = btc_ctx["d1"].get(day_t)
            if not bdi or not bdi["d1_dn"]:
                continue
            bi1 = btc_ctx["h1"].get(bt)
            if not bi1:
                continue
            if req_btc_1h_up and bi1["e_dir"] != "UP":
                continue
            if bi1["r4"] < btc_r4_min:
                continue
            cd = d1m.get(day_t)
            if not cd or cd["atr1d"] <= 0:
                continue
            price = bar["c"]
            c24 = c1h[i - 24]["c"]
            if price <= 0 or c24 <= 0 or bar["c"] <= bar["o"]:
                continue
            rs24 = ((price - c24) / c24 * 100.0) - bi1["r24"]
            if rs24 < rs_min:
                continue
            hi12 = max(x["h"] for x in c1h[i - 12:i])
            if not (bar["c"] > hi12 and c1h[i - 1]["c"] <= hi12 * 1.002):
                continue
            v20 = [x["v"] for x in c1h[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < 1.5 * avg_v:
                continue
            b6 = c1h[i - 6:i]
            stop_p = min(x["l"] for x in b6) - 0.1 * a1h[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (0.6 <= sp <= 3.8):
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + IV_1H,
                "price": price, "stopP": stop_p, "stopPct": sp, "score": rs24, "rule": "F_RELIEF"
            })
    return sigs


def main():
    t0 = time.time()
    with open(TRAIN_CACHE, "r", encoding="utf-8") as f:
        train_c = json.load(f)
    with open(OOS_CACHE, "r", encoding="utf-8") as f:
        oos_c = json.load(f)
    comb_c = df.build_combined_cache(train_c, oos_c)

    btc_tr = build_btc_context_full(train_c)
    btc_oo = build_btc_context_full(oos_c)
    btc_cb = build_btc_context_full(comb_c)

    print(f"[BTC 180d REGIMES] D1_UP={btc_tr['up_days']}d | D1_DN={btc_tr['dn_days']}d | Last 35d BTC: {btc_tr['p_start35']:.0f} -> {btc_tr['p_end35']:.0f} ({btc_tr['chg35']:+.1f}%)")
    print(f"[COINS] Train={len(train_c['symbols'])-1} alts | Blind OOS={len(oos_c['symbols'])-1} alts | All={len(comb_c['symbols'])-1} alts\n")

    tests = [
        # Семейство A: RS Анти-BTC пробои базы 1H (только в BTC D1_DN)
        ("A1: RS>=5% + CoinD1↑ + Base1H (1:3)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=5.0, req_coin_d1=True, req_btc_1h_not_dn=False), 3.0, 96, 0.0),
        ("A2: RS>=8% + CoinD1↑ + Base1H (1:3)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=8.0, req_coin_d1=True, req_btc_1h_not_dn=False), 3.0, 96, 0.0),
        ("A3: RS>=5% + CoinD1↑ + BTC1H!=DN (1:3)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=5.0, req_coin_d1=True, req_btc_1h_not_dn=True), 3.0, 96, 0.0),
        ("A4: RS>=3% + RS72>=5% + CoinD1↑ (1:3)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=3.0, rs72_min=5.0, req_coin_d1=True), 3.0, 96, 0.0),
        ("A5: RS>=5% + CoinD1↑ + BE+1.2 (1:2.5)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=5.0, req_coin_d1=True), 2.5, 72, 1.2),
        ("A6: RS>=10% (любой D1) + Base1H (1:3)", lambda c, b: gen_bear_rs_breakout_1h(c, b, rs_min=10.0, req_coin_d1=False), 3.0, 72, 0.0),

        # Семейство B: Liquidity Sweep / ЛП минимума (1H & 4H) в BTC D1_DN
        ("B1: Sweep 1H (lb36, w45%, v1.5, 1:2.5)", lambda c, b: gen_bear_sweep_lp(c, b, "1h", 36, 0.45, 1.5, 0.0, False), 2.5, 48, 0.0),
        ("B2: Sweep 1H + Drop<=-5% + v2.0 (1:2.5)", lambda c, b: gen_bear_sweep_lp(c, b, "1h", 36, 0.45, 2.0, -5.0, False), 2.5, 48, 0.0),
        ("B3: Sweep 1H + BTC_1H_Green (1:2.5)", lambda c, b: gen_bear_sweep_lp(c, b, "1h", 36, 0.45, 1.8, -3.0, True), 2.5, 48, 0.0),
        ("B4: Sweep 4H (lb24, w40%, v1.5, 1:2.5)", lambda c, b: gen_bear_sweep_lp(c, b, "4h", 24, 0.40, 1.5, 0.0, False), 2.5, 96, 0.0),
        ("B5: Sweep 4H + Drop<=-6% + v1.8 (1:3)", lambda c, b: gen_bear_sweep_lp(c, b, "4h", 24, 0.40, 1.8, -6.0, False), 3.0, 96, 0.0),
        ("B6: Sweep 4H + BE+1.2 (1:2.5)", lambda c, b: gen_bear_sweep_lp(c, b, "4h", 24, 0.40, 1.5, -4.0, False), 2.5, 96, 1.2),

        # Семейство D: Oversold Snapback / Капитуляция (1H & 4H)
        ("D1: Snapback 1H (drop<=-8%, v1.8, 1:2)", lambda c, b: gen_bear_oversold_snapback(c, b, "1h", 24, -8.0, 1.8, 0.0), 2.0, 36, 0.0),
        ("D2: Snapback 1H (drop<=-12%, v2.0, 1:2.5)", lambda c, b: gen_bear_oversold_snapback(c, b, "1h", 24, -12.0, 2.0, 0.0), 2.5, 48, 0.0),
        ("D3: Snapback 1H + BTC<=-3% (1:2.5)", lambda c, b: gen_bear_oversold_snapback(c, b, "1h", 24, -8.0, 1.8, -3.0), 2.5, 48, 0.0),
        ("D4: Snapback 4H (drop<=-12%, v1.5, 1:2.5)", lambda c, b: gen_bear_oversold_snapback(c, b, "4h", 12, -12.0, 1.5, 0.0), 2.5, 96, 0.0),

        # Семейство E: 4H LuxSwing UP + CoinD1↑ + FVG Retest (1H / 4H)
        ("E1: 4H_UP + CoinD1↑ + 1H FVG + RS>=3 (1:3)", lambda c, b: gen_bear_4h_struct_fvg_long(c, b, "1h", 3.0, True, True, False), 3.0, 72, 0.0),
        ("E2: 4H_UP + CoinD1↑ + 4H FVG + RS>=0 (1:3)", lambda c, b: gen_bear_4h_struct_fvg_long(c, b, "4h", 0.0, True, True, False), 3.0, 144, 0.0),
        ("E3: 4H_UP + 1H FVG + BTC_1H_UP (1:3)", lambda c, b: gen_bear_4h_struct_fvg_long(c, b, "1h", 0.0, False, True, True), 3.0, 72, 0.0),

        # Семейство F: BTC Relief Rally (BTC 1H UP + импульс) + пробой сильного альта
        ("F1: BTC_1H_UP + BTC_r4>=0.8% + RS>=2 (1:2.5)", lambda c, b: gen_bear_relief_rally_break(c, b, 2.0, 0.8, True), 2.5, 48, 0.0),
        ("F2: BTC_1H_UP + BTC_r4>=1.0% + RS>=4 (1:3)", lambda c, b: gen_bear_relief_rally_break(c, b, 4.0, 1.0, True), 3.0, 72, 0.0),
    ]

    print(f"{'Стратегия (ТОЛЬКО BTC D1_DN)':44s} | {'TR25 Net':>8s} {'PF':>4s} {'N':>3s} | {'OOS20 Net':>9s} {'PF':>4s} {'N':>3s} | {'ALL45 Net':>9s} {'WR':>5s} {'PF':>4s} {'DD':>5s} {'ex3':>6s} | {'35d':>8s}")
    print("-" * 130)
    for name, fn, rr, ttl, be in tests:
        s_tr = fn(train_c, btc_tr)
        s_oo = fn(oos_c, btc_oo)
        s_cb = fn(comb_c, btc_cb)
        r_tr = eval_custom(s_tr, train_c, rr, ttl, be_trig=be, max_open=3)
        r_oo = eval_custom(s_oo, oos_c, rr, ttl, be_trig=be, max_open=3)
        r_cb = eval_custom(s_cb, comb_c, rr, ttl, be_trig=be, max_open=3)
        mark = " ***" if (r_tr["net_r"] > 0 and r_oo["net_r"] > 0 and r_cb["pf"] >= 1.25) else ""
        print(
            f"{name:44s} | {r_tr['net_r']:+7.1f}R {bgf.fmt_pf(r_tr['pf']):>4s} {r_tr['n']:3d} | "
            f"{r_oo['net_r']:+8.1f}R {bgf.fmt_pf(r_oo['pf']):>4s} {r_oo['n']:3d} | "
            f"{r_cb['net_r']:+8.1f}R {r_cb['wr']:4.1f}% {bgf.fmt_pf(r_cb['pf']):>4s} {r_cb['dd']:4.1f}R {r_cb['ex3']:+5.1f}R | "
            f"{r_cb['n35']:2d}/{r_cb['r35']:+5.1f}R{mark}"
        )

    print(f"\nDone in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
