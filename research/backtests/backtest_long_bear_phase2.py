#!/usr/bin/env python3
"""
Фаза 2: Глубокая калибровка и OOS-валидация адаптивной Воронки №1 (КРИПТО LONG)
под два режима BTC:
  - BTC D1_UP:  1A (E1_LONG_BASE 1H) — трендовый пробой базы
  - BTC D1_DN:  1B (Oversold Snapback 1H) + 1C (4H Sweep/Snapback) — выкуп капитуляции

Строгий Zero-Lookahead, 15m SL-First, Net после 0.08% RT комиссии.
Проверка Train-24 vs Blind OOS-20 vs All-44 + последние 35 дней (-26% BTC).
"""

import json
import os
import sys
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf
import backtest_dual_funnels as df
import backtest_long_bear_lab as lab1

IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D


def gen_snap_1h(cache, btc_ctx, drop_bars=24, drop_pct=-8.0, ema_dev_max=-1.5,
                close_pos_min=0.65, vol_mult=1.8, stop_lo=0.8, stop_hi=4.5,
                req_lower_wick=0.0, btc_r1_min=-99.0, req_prev_red=False,
                exclude_btc=True):
    """Гибкий генератор Oversold Snapback 1H в режиме BTC D1_DN."""
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        arr = cache["data"][sym]["1h"]
        if len(arr) < drop_bars + 30:
            continue
        cl = [x["c"] for x in arr]
        e20 = lab1.calc_ema(cl, 20)
        a14 = lab1.calc_atr(arr, 14)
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
            if btc_r1_min > -50.0:
                bi1 = btc_ctx["h1"].get(bt)
                if not bi1 or bi1["r4"] < btc_r1_min:
                    continue
            if req_prev_red and prev["c"] >= prev["o"]:
                continue
            price = bar["c"]
            p_old = arr[i - drop_bars]["c"]
            if price <= 0 or p_old <= 0 or e20[i] <= 0:
                continue
            ret = (prev["c"] - p_old) / p_old * 100.0
            if ret > drop_pct:
                continue
            dev_ema = (price - e20[i]) / e20[i] * 100.0
            if dev_ema > ema_dev_max:
                continue
            rng = bar["h"] - bar["l"]
            if rng <= 0 or bar["c"] <= bar["o"]:
                continue
            if (bar["c"] - bar["l"]) / rng < close_pos_min:
                continue
            if req_lower_wick > 0:
                lw = (min(bar["o"], bar["c"]) - bar["l"]) / rng
                if lw < req_lower_wick:
                    continue
            v20 = [x["v"] for x in arr[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < vol_mult * avg_v:
                continue
            stop_p = min(bar["l"], prev["l"]) - 0.1 * a14[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (stop_lo <= sp <= stop_hi):
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + IV_1H,
                "price": price, "stopP": stop_p, "stopPct": sp,
                "score": abs(ret) * (bar["v"] / avg_v), "rule": "1B_BEAR_SNAP_1H"
            })
    return sigs


def gen_snap_4h(cache, btc_ctx, drop_bars=12, drop_pct=-10.0, close_pos_min=0.60,
                vol_mult=1.5, stop_lo=0.8, stop_hi=5.0, exclude_btc=True):
    """Oversold Snapback 4H в режиме BTC D1_DN."""
    sigs = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        arr = cache["data"][sym]["4h"]
        if len(arr) < drop_bars + 25:
            continue
        cl = [x["c"] for x in arr]
        e20 = lab1.calc_ema(cl, 20)
        a14 = lab1.calc_atr(arr, 14)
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
            price = bar["c"]
            p_old = arr[i - drop_bars]["c"]
            if price <= 0 or p_old <= 0 or e20[i] <= 0:
                continue
            ret = (prev["c"] - p_old) / p_old * 100.0
            if ret > drop_pct or price >= e20[i]:
                continue
            rng = bar["h"] - bar["l"]
            if rng <= 0 or bar["c"] <= bar["o"]:
                continue
            if (bar["c"] - bar["l"]) / rng < close_pos_min:
                continue
            v20 = [x["v"] for x in arr[i - 20:i] if x["v"] > 0]
            avg_v = sum(v20) / len(v20) if v20 else 0.0
            if avg_v <= 0 or bar["v"] < vol_mult * avg_v:
                continue
            stop_p = min(bar["l"], prev["l"]) - 0.1 * a14[i]
            if stop_p >= price:
                continue
            sp = (price - stop_p) / price * 100.0
            if not (stop_lo <= sp <= stop_hi):
                continue
            sigs.append({
                "sym": sym, "side": "LONG", "bt": bt, "sig_ts": bt + IV_4H,
                "price": price, "stopP": stop_p, "stopPct": sp,
                "score": abs(ret) * (bar["v"] / avg_v), "rule": "1C_BEAR_SNAP_4H"
            })
    return sigs


def eval_portfolio_mixed(sig_specs: list, cache: dict, max_open: int = 3, max_per_bar: int = 2):
    """Симуляция портфеля из нескольких правил с индивидуальными RR/BE/TTL/Risk."""
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    end_ms = cache["end_ms"]
    cut_35d = end_ms - 35 * IV_1D
    simmed = []
    for sigs, rr, ttl, be_trig, risk_mult in sig_specs:
        for s in sigs:
            sym = s["sym"]
            if be_trig > 0:
                sim = lab1.sim_15m_be(
                    s["price"], s["stopP"], "LONG", s["sig_ts"],
                    cache["data"][sym]["15m"], c15_ts[sym],
                    rr=rr, be_trig=be_trig, ttl_h=ttl
                )
            else:
                sim = df.v2.simulate_trade_trail(
                    s["price"], s["stopP"], "LONG", s["sig_ts"],
                    cache["data"][sym]["15m"], c15_ts[sym],
                    rr_mult=rr, trail_r=0.0, activate_r=0.0, ttl_hours=ttl,
                )
            fee_r = df.FEE_RT / max(s["stopPct"], 0.1)
            rec = dict(s)
            rec["sim"] = sim
            rec["sim_net"] = dict(sim, r=(sim["r"] - fee_r) * risk_mult)
            simmed.append(rec)

    trades = df.v2.apply_portfolio_cap(simmed, max_open=max_open, max_per_bar=max_per_bar)
    sn = bgf.compute_stats(trades, "sim_net")
    pm, ms = df.lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
    by_sym = {}
    for t in trades:
        by_sym[t["sym"]] = by_sym.get(t["sym"], 0.0) + t["sim_net"]["r"]
    top3_sum = sum(v for _, v in sorted(by_sym.items(), key=lambda x: x[1], reverse=True)[:3])
    ex_top3 = sn["total_r"] - top3_sum
    t35 = [t for t in trades if t["sig_ts"] >= cut_35d]
    r35 = sum(t["sim_net"]["r"] for t in t35)
    mcl = cur = 0
    for t in sorted(trades, key=lambda x: (x["sim_net"]["exit_ts"], x["sig_ts"])):
        if t["sim_net"]["r"] < 0:
            cur += 1; mcl = max(mcl, cur)
        else:
            cur = 0
    return {
        "n": sn["n"], "wr": sn["wr"], "net_r": sn["total_r"], "exp": sn["exp_r"],
        "dd": sn["max_dd"], "pf": sn["pf"], "pm": pm, "ms": ms, "mcl": mcl,
        "pos_s": sum(1 for v in by_sym.values() if v > 0), "tot_s": len(by_sym),
        "ex3": ex_top3, "n35": len(t35), "r35": r35, "trades": trades
    }


def main():
    t0 = time.time()
    with open(lab1.TRAIN_CACHE, "r", encoding="utf-8") as f:
        train_c = json.load(f)
    with open(lab1.OOS_CACHE, "r", encoding="utf-8") as f:
        oos_c = json.load(f)
    comb_c = df.build_combined_cache(train_c, oos_c)

    btc_tr = lab1.build_btc_context_full(train_c)
    btc_oo = lab1.build_btc_context_full(oos_c)
    btc_cb = lab1.build_btc_context_full(comb_c)

    print("=== ЧАСТЬ 1: КАЛИБРОВКА 1B (OVERSOLD SNAPBACK 1H В МЕДВЕЖЬЕМ РЫНКЕ BTC D1_DN) ===")
    snap1h_grid = [
        ("S1: drop-8%, ema-1.5%, v1.8, RR2.0, TTL36", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.0, 36, 0.0),
        ("S2: drop-8%, ema-1.5%, v1.8, RR2.5, TTL48", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0),
        ("S3: drop-8%, ema-1.5%, v1.8, RR2.5, BE+1.2", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 1.2),
        ("S4: drop-8%, ema-1.5%, v1.8, RR2.0, BE+1.0", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.0, 36, 1.0),
        ("S5: drop-8%, ema-2.5%, v1.8, RR2.5, TTL48", dict(drop_pct=-8.0, ema_dev_max=-2.5, vol_mult=1.8), 2.5, 48, 0.0),
        ("S6: drop-9%, ema-1.5%, v1.8, RR2.5, TTL48", dict(drop_pct=-9.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0),
        ("S7: drop-9%, ema-1.5%, v1.8, RR2.5, BE+1.2", dict(drop_pct=-9.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 1.2),
        ("S8: drop-10%, ema-1.5%, v1.8, RR2.5, TTL48", dict(drop_pct=-10.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0),
        ("S9: drop-8%, ema-1.5%, v2.0, RR2.5, TTL48", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=2.0), 2.5, 48, 0.0),
        ("S10: drop-8%, ema-1.5%, v2.0, RR2.5, BE+1.2", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=2.0), 2.5, 48, 1.2),
        ("S11: drop-8%, ema-0%, v1.8, prevRed, RR2.5", dict(drop_pct=-8.0, ema_dev_max=0.0, vol_mult=1.8, req_prev_red=True), 2.5, 48, 0.0),
        ("S12: drop-8%, ema-1.5%, v1.8, w25%, RR2.5", dict(drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8, req_lower_wick=0.25), 2.5, 48, 0.0),
    ]
    print(f"{'Конфиг 1B (1H Snapback, BTC D1_DN)':44s} | {'TR24':>7s} {'PF':>4s} {'N':>2s} | {'OOS20':>7s} {'PF':>4s} {'N':>2s} | {'ALL44':>7s} {'WR':>5s} {'PF':>4s} {'DD':>4s} {'ex3':>6s} | {'35d':>8s}")
    print("-" * 126)
    for name, kw, rr, ttl, be in snap1h_grid:
        r_tr = lab1.eval_custom(gen_snap_1h(train_c, btc_tr, **kw), train_c, rr, ttl, be_trig=be, max_open=3)
        r_oo = lab1.eval_custom(gen_snap_1h(oos_c, btc_oo, **kw), oos_c, rr, ttl, be_trig=be, max_open=3)
        r_cb = lab1.eval_custom(gen_snap_1h(comb_c, btc_cb, **kw), comb_c, rr, ttl, be_trig=be, max_open=3)
        mark = " ***" if (r_tr["net_r"] > 2 and r_oo["net_r"] > 2 and r_cb["ex3"] > 0) else ""
        print(
            f"{name:44s} | {r_tr['net_r']:+6.1f}R {bgf.fmt_pf(r_tr['pf']):>4s} {r_tr['n']:2d} | "
            f"{r_oo['net_r']:+6.1f}R {bgf.fmt_pf(r_oo['pf']):>4s} {r_oo['n']:2d} | "
            f"{r_cb['net_r']:+6.1f}R {r_cb['wr']:4.1f}% {bgf.fmt_pf(r_cb['pf']):>4s} {r_cb['dd']:4.1f} {r_cb['ex3']:+5.1f}R | "
            f"{r_cb['n35']:2d}/{r_cb['r35']:+5.1f}R{mark}"
        )

    print("\n=== ЧАСТЬ 2: КАЛИБРОВКА 1C (4H SWEEP / 4H SNAPBACK В МЕДВЕЖЬЕМ РЫНКЕ BTC D1_DN) ===")
    c4h_grid = [
        ("C1: 4H Sweep (lb24, w40%, d-4%, v1.5, BE1.2, 2.5)", "sweep", dict(lb=24, wick_min=0.40, vol_mult=1.5, drop24_max=-4.0), 2.5, 96, 1.2),
        ("C2: 4H Sweep (lb24, w40%, d-4%, v1.5, NO-BE, 2.5)", "sweep", dict(lb=24, wick_min=0.40, vol_mult=1.5, drop24_max=-4.0), 2.5, 96, 0.0),
        ("C3: 4H Sweep (lb24, w35%, d-4%, v1.5, BE1.2, 2.5)", "sweep", dict(lb=24, wick_min=0.35, vol_mult=1.5, drop24_max=-4.0), 2.5, 96, 1.2),
        ("C4: 4H Sweep (lb24, w40%, d-5%, v1.5, BE1.2, 3.0)", "sweep", dict(lb=24, wick_min=0.40, vol_mult=1.5, drop24_max=-5.0), 3.0, 96, 1.2),
        ("C5: 4H Snap (d48<=-10%, v1.5, NO-BE, RR2.5)", "snap", dict(drop_bars=12, drop_pct=-10.0, vol_mult=1.5), 2.5, 96, 0.0),
        ("C6: 4H Snap (d48<=-10%, v1.5, BE1.2, RR2.5)", "snap", dict(drop_bars=12, drop_pct=-10.0, vol_mult=1.5), 2.5, 96, 1.2),
        ("C7: 4H Snap (d48<=-12%, v1.5, NO-BE, RR2.5)", "snap", dict(drop_bars=12, drop_pct=-12.0, vol_mult=1.5), 2.5, 96, 0.0),
        ("C8: 4H Snap (d48<=-12%, v1.5, BE1.2, RR3.0)", "snap", dict(drop_bars=12, drop_pct=-12.0, vol_mult=1.5), 3.0, 96, 1.2),
    ]
    print(f"{'Конфиг 1C (4H Bear Mean-Rev, BTC D1_DN)':50s} | {'TR24':>7s} {'PF':>4s} {'N':>2s} | {'OOS20':>7s} {'PF':>4s} {'N':>2s} | {'ALL44':>7s} {'WR':>5s} {'PF':>4s} {'DD':>4s} {'ex3':>6s} | {'35d':>8s}")
    print("-" * 132)
    for name, kind, kw, rr, ttl, be in c4h_grid:
        if kind == "sweep":
            s_tr = lab1.gen_bear_sweep_lp(train_c, btc_tr, "4h", **kw)
            s_oo = lab1.gen_bear_sweep_lp(oos_c, btc_oo, "4h", **kw)
            s_cb = lab1.gen_bear_sweep_lp(comb_c, btc_cb, "4h", **kw)
        else:
            s_tr = gen_snap_4h(train_c, btc_tr, **kw)
            s_oo = gen_snap_4h(oos_c, btc_oo, **kw)
            s_cb = gen_snap_4h(comb_c, btc_cb, **kw)
        r_tr = lab1.eval_custom(s_tr, train_c, rr, ttl, be_trig=be, max_open=3)
        r_oo = lab1.eval_custom(s_oo, oos_c, rr, ttl, be_trig=be, max_open=3)
        r_cb = lab1.eval_custom(s_cb, comb_c, rr, ttl, be_trig=be, max_open=3)
        mark = " ***" if (r_tr["net_r"] > 2 and r_oo["net_r"] > 2) else ""
        print(
            f"{name:50s} | {r_tr['net_r']:+6.1f}R {bgf.fmt_pf(r_tr['pf']):>4s} {r_tr['n']:2d} | "
            f"{r_oo['net_r']:+6.1f}R {bgf.fmt_pf(r_oo['pf']):>4s} {r_oo['n']:2d} | "
            f"{r_cb['net_r']:+6.1f}R {r_cb['wr']:4.1f}% {bgf.fmt_pf(r_cb['pf']):>4s} {r_cb['dd']:4.1f} {r_cb['ex3']:+5.1f}R | "
            f"{r_cb['n35']:2d}/{r_cb['r35']:+5.1f}R{mark}"
        )

    print("\n=== ЧАСТЬ 3: ЕДИНЫЙ ПОРТФЕЛЬ ВОРОНКИ №1 LONG (1A БЫЧИЙ + 1B/1C МЕДВЕЖИЙ) ===")
    e1_tr = df.gen_e1_long(train_c, 0.45, 1.0, 1.5, exclude_btc=True)
    e1_oo = df.gen_e1_long(oos_c, 0.45, 1.0, 1.5, exclude_btc=True)
    e1_cb = df.gen_e1_long(comb_c, 0.45, 1.0, 1.5, exclude_btc=True)

    # Варианты комбинированного портфеля (1.0R для всех, чтобы честно сравнить, + вариант с 0.5R)
    combos = [
        ("ТОЛЬКО 1A (Текущий v26.1: D1_UP)", lambda c, b, e1: [(e1, 3.0, 96, 0.0, 1.0)]),
        ("1A + 1B_S2 (Snap1H -8%, RR2.5, NO-BE)", lambda c, b, e1: [
            (e1, 3.0, 96, 0.0, 1.0),
            (gen_snap_1h(c, b, drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0, 1.0),
        ]),
        ("1A + 1B_S3 (Snap1H -8%, RR2.5, BE+1.2)", lambda c, b, e1: [
            (e1, 3.0, 96, 0.0, 1.0),
            (gen_snap_1h(c, b, drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 1.2, 1.0),
        ]),
        ("1A + 1B_S2 + 1C_C1 (4H Sweep BE+1.2)", lambda c, b, e1: [
            (e1, 3.0, 96, 0.0, 1.0),
            (gen_snap_1h(c, b, drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0, 1.0),
            (lab1.gen_bear_sweep_lp(c, b, "4h", lb=24, wick_min=0.40, vol_mult=1.5, drop24_max=-4.0), 2.5, 96, 1.2, 1.0),
        ]),
        ("1A + 1B_S2 + 1C_C7 (4H Snap -12% RR2.5)", lambda c, b, e1: [
            (e1, 3.0, 96, 0.0, 1.0),
            (gen_snap_1h(c, b, drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 0.0, 1.0),
            (gen_snap_4h(c, b, drop_bars=12, drop_pct=-12.0, vol_mult=1.5), 2.5, 96, 0.0, 1.0),
        ]),
        ("1A + 1B_S3 + 1C_C1 + 1C_C7 (ALL-3 Bear)", lambda c, b, e1: [
            (e1, 3.0, 96, 0.0, 1.0),
            (gen_snap_1h(c, b, drop_pct=-8.0, ema_dev_max=-1.5, vol_mult=1.8), 2.5, 48, 1.2, 1.0),
            (lab1.gen_bear_sweep_lp(c, b, "4h", lb=24, wick_min=0.40, vol_mult=1.5, drop24_max=-4.0), 2.5, 96, 1.2, 1.0),
            (gen_snap_4h(c, b, drop_bars=12, drop_pct=-12.0, vol_mult=1.5), 2.5, 96, 0.0, 1.0),
        ]),
    ]
    for title, builder in combos:
        r_tr = eval_portfolio_mixed(builder(train_c, btc_tr, e1_tr), train_c, max_open=3)
        r_oo = eval_portfolio_mixed(builder(oos_c, btc_oo, e1_oo), oos_c, max_open=3)
        r_cb = eval_portfolio_mixed(builder(comb_c, btc_cb, e1_cb), comb_c, max_open=3)
        print(f"\n[{title}]")
        print(f"  TR-24 : N={r_tr['n']:3d} | WR={r_tr['wr']:4.1f}% | Net={r_tr['net_r']:+6.1f}R | PF={bgf.fmt_pf(r_tr['pf']):>4s} | DD={r_tr['dd']:4.1f}R | +{r_tr['pm']}/6 | 35d={r_tr['n35']:2d}/{r_tr['r35']:+5.1f}R")
        print(f"  OOS-20: N={r_oo['n']:3d} | WR={r_oo['wr']:4.1f}% | Net={r_oo['net_r']:+6.1f}R | PF={bgf.fmt_pf(r_oo['pf']):>4s} | DD={r_oo['dd']:4.1f}R | +{r_oo['pm']}/6 | 35d={r_oo['n35']:2d}/{r_oo['r35']:+5.1f}R")
        print(f"  ALL-44: N={r_cb['n']:3d} | WR={r_cb['wr']:4.1f}% | Net={r_cb['net_r']:+6.1f}R | PF={bgf.fmt_pf(r_cb['pf']):>4s} | DD={r_cb['dd']:4.1f}R | +{r_cb['pm']}/6 | MCL={r_cb['mcl']:2d} | pairs={r_cb['pos_s']}/{r_cb['tot_s']} | ex3={r_cb['ex3']:+5.1f}R | 35d={r_cb['n35']:2d}/{r_cb['r35']:+5.1f}R")
        print(f"  Months: {' / '.join(r_cb['ms'])}")

    print(f"\nDone in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
