#!/usr/bin/env python3
"""
Strict Dual-Funnel Audit (SEPARATE SHORT FUNNEL vs SEPARATE LONG FUNNEL)
on 45 coins x 180 days:
  - Train: 25 liquid coins (backtest_cache_180d.json)
  - Blind OOS: 20 brand-new unseen coins (backtest_cache_oos_20.json, excluding BTCUSDT trades)
  - Combined: 45 unique coins (no overlap)

Strict Zero-Lookahead, SL-First, Fee-Adjusted (0.08% RT), independent PortCap per funnel.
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
import backtest_luxalgo_smc as lux

TRAIN_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
OOS_CACHE = os.path.join(SCRIPT_DIR, "backtest_cache_oos_20.json")
REPORT_SHORT = os.path.join(SCRIPT_DIR, "report_short_funnel_45.md")
REPORT_LONG = os.path.join(SCRIPT_DIR, "report_long_funnel_45.md")

IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D
FEE_RT = 0.08


def build_combined_cache(train_c: dict, oos_c: dict) -> dict:
    syms = list(train_c["symbols"])
    data = dict(train_c["data"])
    for s in oos_c["symbols"]:
        if s not in data:
            syms.append(s)
            data[s] = oos_c["data"][s]
    return {
        "start_ms": train_c["start_ms"],
        "end_ms": train_c["end_ms"],
        "symbols": syms,
        "data": data,
    }


def eval_signals(sigs: list, cache: dict, rr: float, ttl: int, max_open: int = 3, max_per_bar: int = 2) -> dict:
    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}
    simmed = []
    for s in sigs:
        sym = s["sym"]
        sim = v2.simulate_trade_trail(
            s["price"], s["stopP"], s["side"], s["sig_ts"],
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
    sg = bgf.compute_stats(trades, "sim")
    pm, ms = lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
    mcl = 0
    cur = 0
    for t in sorted(trades, key=lambda x: (x["sim_net"]["exit_ts"], x["sig_ts"])):
        if t["sim_net"]["r"] < 0:
            cur += 1
            mcl = max(mcl, cur)
        else:
            cur = 0

    by_sym = {}
    for t in trades:
        by_sym[t["sym"]] = by_sym.get(t["sym"], 0.0) + t["sim_net"]["r"]
    pos_syms = sum(1 for v in by_sym.values() if v > 0)
    top3 = sorted(by_sym.items(), key=lambda x: x[1], reverse=True)[:3]
    bot3 = sorted(by_sym.items(), key=lambda x: x[1])[:3]
    top3_sum = sum(v for _, v in top3)
    ex_top3 = sn["total_r"] - top3_sum

    return {
        "trades": trades, "sg": sg, "sn": sn, "pm": pm, "ms": ms, "mcl": mcl,
        "pos_syms": pos_syms, "tot_syms": len(by_sym), "top3": top3, "bot3": bot3, "ex_top3": ex_top3,
    }


def gen_lux_fvg(cache: dict, side: str, tf_key: str = "1h", swing_len: int = 50,
                btc_streak_min: int = 2, exclude_btc: bool = False) -> list:
    btc_d1, _, _, btc_streak = v3.build_btc_regime(cache)
    tf_ms = IV_1H if tf_key == "1h" else IV_4H
    out = []
    for sym in cache["symbols"]:
        if exclude_btc and sym == "BTCUSDT":
            continue
        res = lux.run_luxalgo_smc_on_series(
            cache["data"][sym][tf_key], sym, tf_ms,
            cache["start_ms"], cache["end_ms"],
            swing_len=swing_len, int_len=5, eq_len=3, eq_thresh=0.1,
        )
        for s in res["L5_FVG_RETEST"]:
            if s["side"] != side:
                continue
            day_t = (s["bt"] // IV_1D) * IV_1D
            bdi = btc_d1.get(day_t)
            if not bdi:
                continue
            up_st, dn_st = btc_streak.get(day_t, (0, 0))
            if side == "SHORT":
                if not (bdi["d1_dn"] and dn_st >= btc_streak_min):
                    continue
            else:
                if not (bdi["d1_up"] and up_st >= btc_streak_min):
                    continue
            out.append(dict(s, rule=f"LUX_FVG_{side}_{tf_key.upper()}", score=7.0))
    return out


def gen_e1_long(cache: dict, base_atr: float = 0.45, rs_min: float = 1.0,
                vol_mult: float = 1.5, exclude_btc: bool = False) -> list:
    sigs = v3.generate_3engine_signals(
        cache, base_atr=base_atr, rs_long_min=rs_min, vol_mult=vol_mult, btc_dn_streak_min=2
    )
    return [
        s for s in sigs
        if s["rule"] == "E1_LONG_BASE" and (not exclude_btc or s["sym"] != "BTCUSDT")
    ]


def fmt_row(label: str, r: dict) -> str:
    sn = r["sn"]
    return (
        f"| {label} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
        f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | "
        f"{r['pm']}/6 | {r['mcl']} | {r['pos_syms']}/{r['tot_syms']} | {' / '.join(r['ms'])} |"
    )


def print_row(label: str, r: dict):
    sn = r["sn"]
    print(
        f"  {label:38s} | n={sn['n']:3d} | WR={sn['wr']:4.1f}% | Net={sn['total_r']:+6.1f}R | "
        f"Exp={sn['exp_r']:+.3f}R | DD={sn['max_dd']:5.1f}R | PF={bgf.fmt_pf(sn['pf']):>4s} | "
        f"+{r['pm']}/6 | MCL={r['mcl']:2d} | pairs={r['pos_syms']:2d}/{r['tot_syms']:2d} | exTop3={r['ex_top3']:+5.1f}R"
    )


def main():
    t0 = time.time()
    with open(TRAIN_CACHE, "r", encoding="utf-8") as f:
        train_c = json.load(f)
    with open(OOS_CACHE, "r", encoding="utf-8") as f:
        oos_c = json.load(f)
    comb_c = build_combined_cache(train_c, oos_c)
    print(f"[LOADED] Train={len(train_c['symbols'])} | OOS={len(oos_c['symbols'])-1} unseen | Combined={len(comb_c['symbols'])} coins")

    # =========================================================================
    # PART 1: SEPARATE SHORT FUNNEL AUDIT
    # =========================================================================
    print("\n================ SHORT FUNNEL (SEPARATE, BTC D1 DOWN ONLY) ================")
    short_rows = []
    short_configs = [
        ("LUX_FVG_SHORT 1H (1:3, st>=2, cap=3)", "1h", 50, 2, 3.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:2.5, st>=2, cap=3)", "1h", 50, 2, 2.5, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3.5, st>=2, cap=3)", "1h", 50, 2, 3.5, 72, 3),
        ("LUX_FVG_SHORT 1H (1:4.0, st>=2, cap=3)", "1h", 50, 2, 4.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3, st>=1, cap=3)", "1h", 50, 1, 3.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3, st>=3, cap=3)", "1h", 50, 3, 3.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3, sw=40, cap=3)", "1h", 40, 2, 3.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3, sw=60, cap=3)", "1h", 60, 2, 3.0, 72, 3),
        ("LUX_FVG_SHORT 1H (1:3, ttl=48h)", "1h", 50, 2, 3.0, 48, 3),
        ("LUX_FVG_SHORT 1H (1:3, ttl=96h)", "1h", 50, 2, 3.0, 96, 3),
        ("LUX_FVG_SHORT 1H (1:3, cap=2)", "1h", 50, 2, 3.0, 72, 2),
        ("LUX_FVG_SHORT 1H (1:3, cap=4)", "1h", 50, 2, 3.0, 72, 4),
        ("LUX_FVG_SHORT 4H (1:3, st>=2, cap=3)", "4h", 50, 2, 3.0, 144, 3),
    ]
    fvg_cache = {}
    def get_fvg(ds_name, cache_obj, side, tfk, sw, st, ex_btc):
        key = (ds_name, side, tfk, sw, st, ex_btc)
        if key not in fvg_cache:
            fvg_cache[key] = gen_lux_fvg(cache_obj, side, tfk, sw, st, ex_btc)
        return fvg_cache[key]

    short_md = [
        "# Отдельный аудит SHORT-воронки (45 монет × 180 дней, Net после 0.08% комиссий)",
        "",
        "## Train (25 монет) vs Blind OOS (20 новых монет) vs Combined (45 монет)",
        "",
        "| Вариант | Выборка | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | Монеты+ | exTop3 |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :---: | ---: |",
    ]
    for lbl, tfk, sw, st, rr, ttl, cap in short_configs:
        r_tr = eval_signals(get_fvg("TR", train_c, "SHORT", tfk, sw, st, False), train_c, rr, ttl, cap)
        r_oo = eval_signals(get_fvg("OO", oos_c, "SHORT", tfk, sw, st, True), oos_c, rr, ttl, cap)
        r_cb = eval_signals(get_fvg("CB", comb_c, "SHORT", tfk, sw, st, False), comb_c, rr, ttl, cap)
        short_rows.append((lbl, r_tr, r_oo, r_cb))
        print(f"\n[{lbl}]")
        print_row("  TRAIN (25)", r_tr)
        print_row("  BLIND OOS (20)", r_oo)
        print_row("  COMBINED (45)", r_cb)
        for ds, r in (("Train-25", r_tr), ("OOS-20", r_oo), ("All-45", r_cb)):
            sn = r["sn"]
            short_md.append(
                f"| {lbl} | {ds} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
                f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | "
                f"{r['pm']}/6 | {r['mcl']} | {r['pos_syms']}/{r['tot_syms']} | {r['ex_top3']:+.1f}R |"
            )

    # Top/Bottom coins for baseline SHORT funnel on All-45
    base_sh_cb = short_rows[0][3]
    short_md.append("")
    short_md.append(f"**Baseline `LUX_FVG_SHORT 1H (1:3, st>=2, cap=3)` All-45 Months:** {' / '.join(base_sh_cb['ms'])}")
    short_md.append(f"**Top 3 монеты:** " + ", ".join(f"{k}:{v:+.1f}R" for k, v in base_sh_cb["top3"]))
    short_md.append(f"**Bot 3 монеты:** " + ", ".join(f"{k}:{v:+.1f}R" for k, v in base_sh_cb["bot3"]))

    with open(REPORT_SHORT, "w", encoding="utf-8") as f:
        f.write("\n".join(short_md) + "\n")

    # =========================================================================
    # PART 2: SEPARATE LONG FUNNEL AUDIT
    # =========================================================================
    print("\n================ LONG FUNNEL (SEPARATE, BTC D1 UP ONLY) ================")
    long_configs = [
        ("LUX_FVG_LONG 1H (1:3, st>=1, cap=3)", "fvg", ("1h", 50, 1), 3.0, 72, 3),
        ("LUX_FVG_LONG 1H (1:3, st>=2, cap=3)", "fvg", ("1h", 50, 2), 3.0, 72, 3),
        ("LUX_FVG_LONG 1H (1:4, st>=2, cap=3)", "fvg", ("1h", 50, 2), 4.0, 96, 3),
        ("LUX_FVG_LONG 1H (1:2, st>=2, cap=3)", "fvg", ("1h", 50, 2), 2.0, 72, 3),
        ("LUX_FVG_LONG 1H (1:3, sw=40, st>=2)", "fvg", ("1h", 40, 2), 3.0, 72, 3),
        ("LUX_FVG_LONG 1H (1:3, sw=60, st>=2)", "fvg", ("1h", 60, 2), 3.0, 72, 3),
        ("LUX_FVG_LONG 4H (1:3, st>=2, cap=3)", "fvg", ("4h", 50, 2), 3.0, 144, 3),
        ("E1_LONG_BASE (1:4, atr=0.45, rs>=1)", "e1", (0.45, 1.0, 1.5), 4.0, 96, 3),
        ("E1_LONG_BASE (1:3, atr=0.45, rs>=1)", "e1", (0.45, 1.0, 1.5), 3.0, 96, 3),
        ("E1_LONG_BASE (1:4, atr=0.55, rs>=0)", "e1", (0.55, 0.0, 1.4), 4.0, 96, 3),
        ("E1_LONG_BASE (1:3, atr=0.55, rs>=0)", "e1", (0.55, 0.0, 1.4), 3.0, 96, 3),
        ("LONG HYBRID: LUX_FVG_LONG + E1_BASE", "hyb", None, 3.0, 96, 3),
    ]

    e1_cache = {}
    def get_e1(ds_name, cache_obj, ba, rs, vm, ex_btc):
        key = (ds_name, ba, rs, vm, ex_btc)
        if key not in e1_cache:
            e1_cache[key] = gen_e1_long(cache_obj, ba, rs, vm, ex_btc)
        return e1_cache[key]

    long_md = [
        "# Отдельный аудит LONG-воронки (45 монет × 180 дней, Net после 0.08% комиссий)",
        "",
        "## Train (25 монет) vs Blind OOS (20 новых монет) vs Combined (45 монет)",
        "",
        "| Вариант | Выборка | Сделок | WR % | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | Монеты+ | exTop3 |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :---: | ---: |",
    ]
    for lbl, kind, params, rr, ttl, cap in long_configs:
        if kind == "fvg":
            tfk, sw, st = params
            s_tr = get_fvg("TR", train_c, "LONG", tfk, sw, st, False)
            s_oo = get_fvg("OO", oos_c, "LONG", tfk, sw, st, True)
            s_cb = get_fvg("CB", comb_c, "LONG", tfk, sw, st, False)
        elif kind == "e1":
            ba, rs, vm = params
            s_tr = get_e1("TR", train_c, ba, rs, vm, False)
            s_oo = get_e1("OO", oos_c, ba, rs, vm, True)
            s_cb = get_e1("CB", comb_c, ba, rs, vm, False)
        else:
            s_tr = get_fvg("TR", train_c, "LONG", "1h", 50, 2, False) + get_e1("TR", train_c, 0.45, 1.0, 1.5, False)
            s_oo = get_fvg("OO", oos_c, "LONG", "1h", 50, 2, True) + get_e1("OO", oos_c, 0.45, 1.0, 1.5, True)
            s_cb = get_fvg("CB", comb_c, "LONG", "1h", 50, 2, False) + get_e1("CB", comb_c, 0.45, 1.0, 1.5, False)

        r_tr = eval_signals(s_tr, train_c, rr, ttl, cap)
        r_oo = eval_signals(s_oo, oos_c, rr, ttl, cap)
        r_cb = eval_signals(s_cb, comb_c, rr, ttl, cap)
        print(f"\n[{lbl}]")
        print_row("  TRAIN (25)", r_tr)
        print_row("  BLIND OOS (20)", r_oo)
        print_row("  COMBINED (45)", r_cb)
        for ds, r in (("Train-25", r_tr), ("OOS-20", r_oo), ("All-45", r_cb)):
            sn = r["sn"]
            long_md.append(
                f"| {lbl} | {ds} | {sn['n']} | {sn['wr']:.1f}% | **{sn['total_r']:+.1f}R** | "
                f"{sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | {bgf.fmt_pf(sn['pf'])} | "
                f"{r['pm']}/6 | {r['mcl']} | {r['pos_syms']}/{r['tot_syms']} | {r['ex_top3']:+.1f}R |"
            )

    with open(REPORT_LONG, "w", encoding="utf-8") as f:
        f.write("\n".join(long_md) + "\n")

    print(f"\n[DONE] Saved:\n  {REPORT_SHORT}\n  {REPORT_LONG}\nin {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
