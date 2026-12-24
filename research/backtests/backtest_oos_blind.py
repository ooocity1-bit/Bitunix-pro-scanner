#!/usr/bin/env python3
"""
Pure Blind Out-of-Sample (OOS) Exam on 20 Brand-New Coins (Bitunix ∩ OKX ranks 26..45).
- Zero overlap with the 25 training coins in backtest_cache_180d.json.
- Exact same 180-day window [start_ms, end_ms] & BTCUSDT macro filter from backtest_cache_180d.json.
- Frozen rules for H1, H2, H4, H6, H7 (ZERO parameter tuning!).
- Strict Zero-Lookahead, SL-First, Net after 0.08% round-trip fee + slippage, PortCap=3.
- Fast persistent HTTPS Keep-Alive (1 TLS handshake per thread) + resumable checkpoint.
"""

import argparse
import http.client
import json
import os
import ssl
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import backtest_gerchik_filters as bgf
import backtest_gerchik_lab as lab
import backtest_lab_v2 as v2
import backtest_lab_v3 as v3
import backtest_luxalgo_smc as lux
import backtest_180d as b180

TRAIN_CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_180d.json")
OOS_CACHE_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_oos_20.json")
OOS_PART_PATH = os.path.join(SCRIPT_DIR, "backtest_cache_oos_20.part.json")
OOS_REPORT_PATH = os.path.join(SCRIPT_DIR, "backtest_oos_blind_report.md")

IV_15M = bgf.IV_15M
IV_1H = bgf.IV_1H
IV_4H = bgf.IV_4H
IV_1D = bgf.IV_1D

SSL_CTX = ssl.create_default_context()
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    "Accept": "application/json",
    "Connection": "keep-alive",
}

_TLS = threading.local()
OKX_LIMITER = b180.RateLimiter(rate_per_sec=8.5)


def get_keepalive_json(host: str, path: str, limiter=None, retries: int = 5, timeout: int = 20):
    """Thread-local persistent Keep-Alive HTTPS GET (reuses TLS socket across pages)."""
    conns = getattr(_TLS, "conns", None)
    if conns is None:
        conns = {}
        _TLS.conns = conns

    last_err = None
    for attempt in range(retries):
        if limiter:
            limiter.wait()
        conn = conns.get(host)
        if conn is None:
            conn = http.client.HTTPSConnection(host, timeout=timeout, context=SSL_CTX)
            conns[host] = conn
        try:
            conn.request("GET", path, headers=HEADERS)
            resp = conn.getresponse()
            raw = resp.read().decode("utf-8", errors="replace")
            status = resp.status
            if status in (429, 500, 502, 503, 504):
                last_err = f"HTTP {status}"
                time.sleep(min(5.0, 0.7 * (2 ** attempt)))
                continue
            if status != 200:
                raise RuntimeError(f"HTTP {status}: {raw[:160]}")
            data = json.loads(raw)
            if isinstance(data, dict) and str(data.get("code", "0")) == "50011":
                last_err = "OKX 50011 rate limit"
                time.sleep(0.7 * (attempt + 1))
                continue
            return data
        except Exception as e:
            last_err = e
            try:
                conn.close()
            except Exception:
                pass
            conns.pop(host, None)
            time.sleep(min(4.0, 0.5 * (attempt + 1)))
    raise RuntimeError(f"Keep-Alive GET failed: {host}{path} ({last_err})")


def fetch_okx_candles_fast(inst_id: str, bar: str, bar_ms: int, since_ms: int, end_ms: int) -> list:
    by_ts = {}

    def ingest(rows):
        oldest = None
        for r in rows:
            ts = int(r[0])
            if oldest is None or ts < oldest:
                oldest = ts
            confirm = str(r[8]) if len(r) > 8 else "1"
            if confirm != "1" and (ts + bar_ms) > end_ms:
                continue
            if ts > end_ms - bar_ms:
                continue
            o, h, l, c = float(r[1]), float(r[2]), float(r[3]), float(r[4])
            vq = float(r[7]) if len(r) > 7 and r[7] else 0.0
            if vq <= 0:
                vq = float(r[5]) * c
            by_ts[ts] = {"t": ts, "o": o, "h": h, "l": l, "c": c, "v": vq}
        return oldest

    j = get_keepalive_json(
        bgf.OKX_HOST,
        f"/api/v5/market/candles?instId={inst_id}&bar={bar}&limit=300",
        limiter=OKX_LIMITER,
    )
    rows = j.get("data") or []
    if not rows:
        return []
    cursor = ingest(rows)

    max_pages = 260 if bar == "15m" else 40
    for _ in range(max_pages):
        if cursor is None or cursor <= since_ms:
            break
        j = get_keepalive_json(
            bgf.OKX_HOST,
            f"/api/v5/market/history-candles?instId={inst_id}&bar={bar}&limit=100&after={cursor}",
            limiter=OKX_LIMITER,
        )
        rows = j.get("data") or []
        if not rows:
            break
        nxt = ingest(rows)
        if nxt is None or nxt >= cursor:
            break
        cursor = nxt

    return [by_ts[k] for k in sorted(by_ts.keys()) if k >= since_ms]


def download_oos_pair(sym: str, inst_id: str, qv24: float, okx_qv24: float,
                      start_ms: int, end_ms: int) -> tuple:
    t0 = time.time()
    warm_4h = start_ms - 40 * IV_1D
    warm_15m = start_ms - 2 * IV_1D

    c4h = fetch_okx_candles_fast(inst_id, "4H", IV_4H, warm_4h, end_ms)
    if not c4h or c4h[0]["t"] > start_ms + 10 * IV_1D:
        return None, f"SKIP {sym}: insufficient 4H history ({len(c4h)} bars)"

    c15 = fetch_okx_candles_fast(inst_id, "15m", IV_15M, warm_15m, end_ms)
    if len(c15) < 10_000:
        return None, f"SKIP {sym}: insufficient 15m history ({len(c15)} bars)"

    c1h = b180.resample_1h_from_15m(c15)
    c1d = bgf.resample_1d_from_4h(c4h)
    dt = time.time() - t0
    rec = {
        "qv24": qv24,
        "okx_qv24": okx_qv24,
        "1d": c1d,
        "4h": c4h,
        "1h": c1h,
        "15m": c15,
        "oi_4h": [],
        "taker_4h": [],
        "taker_1h": [],
    }
    return rec, f"{sym:12s} | 4h={len(c4h):4d} | 1h={len(c1h):4d} | 15m={len(c15):5d} ({dt:.1f}s)"


def build_or_load_oos_cache(train_cache: dict, target_new: int = 20,
                            workers: int = 4, refresh: bool = False) -> dict:
    if os.path.exists(OOS_CACHE_PATH) and not refresh:
        with open(OOS_CACHE_PATH, "r", encoding="utf-8") as f:
            c = json.load(f)
        print(f"[OOS CACHE] Loaded {OOS_CACHE_PATH} ({len(c['symbols']) - 1} brand-new coins + BTCUSDT)")
        return c

    train_syms = set(train_cache["symbols"])
    start_ms = train_cache["start_ms"]
    end_ms = train_cache["end_ms"]

    data = {"BTCUSDT": train_cache["data"]["BTCUSDT"]}
    new_syms = []

    if os.path.exists(OOS_PART_PATH) and not refresh:
        try:
            with open(OOS_PART_PATH, "r", encoding="utf-8") as f:
                part = json.load(f)
            if part.get("start_ms") == start_ms and part.get("end_ms") == end_ms:
                for s, v in part.get("data", {}).items():
                    if s != "BTCUSDT" and s not in train_syms:
                        data[s] = v
                        new_syms.append(s)
                print(f"[RESUME] Loaded {len(new_syms)} brand-new coins from checkpoint.")
        except Exception:
            pass

    candidates = b180.fetch_ranked_candidates()
    fresh = [c for c in candidates if c[0] not in train_syms and c[0] not in data]
    print(f"[OOS] Found {len(fresh)} unseen Bitunix ∩ OKX pairs. Target: {target_new} full-180d unseen coins.")

    lock = threading.Lock()
    idx = 0

    def save_part():
        tmp = OOS_PART_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"start_ms": start_ms, "end_ms": end_ms, "data": {s: data[s] for s in new_syms}}, f)
        os.replace(tmp, OOS_PART_PATH)

    while len(new_syms) < target_new and idx < len(fresh):
        need = target_new - len(new_syms)
        bsz = min(max(workers, need), len(fresh) - idx, 8)
        batch = fresh[idx : idx + bsz]
        idx += bsz

        with ThreadPoolExecutor(max_workers=workers) as ex:
            futs = {
                ex.submit(download_oos_pair, c[0], c[1], c[2], c[3], start_ms, end_ms): c
                for c in batch
            }
            for fut in as_completed(futs):
                sym = futs[fut][0]
                try:
                    rec, msg = fut.result()
                except Exception as e:
                    print(f"  [ERR] {sym}: {e}")
                    continue
                with lock:
                    if rec is None:
                        print(f"  [SKIP] {msg}")
                        continue
                    if len(new_syms) >= target_new:
                        continue
                    data[sym] = rec
                    new_syms.append(sym)
                    print(f"  [{len(new_syms)}/{target_new}] {msg}")
                    save_part()

    syms = ["BTCUSDT"] + new_syms[:target_new]
    final_data = {s: data[s] for s in syms}
    oos_cache = {
        "version": "oos_20_v1",
        "fetched_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "days": train_cache["days"],
        "start_ms": start_ms,
        "end_ms": end_ms,
        "symbols": syms,
        "data": final_data,
    }
    tmp = OOS_CACHE_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(oos_cache, f)
    os.replace(tmp, OOS_CACHE_PATH)
    if os.path.exists(OOS_PART_PATH):
        try:
            os.remove(OOS_PART_PATH)
        except Exception:
            pass
    print(f"[OOS CACHE] Saved {OOS_CACHE_PATH} ({len(new_syms)} unseen coins + BTCUSDT)")
    return oos_cache


def evaluate_frozen_hybrid(cache: dict, exclude_btc_trades: bool = True) -> list:
    """Evaluates FROZEN H1, H2, H4, H6, H7 (zero parameter changes) strictly on unseen coins."""
    btc_d1, _, _, btc_streak = v3.build_btc_regime(cache)

    def btc_ok_short(bt):
        day_t = (bt // IV_1D) * IV_1D
        bdi = btc_d1.get(day_t)
        if not bdi:
            return False
        _, dn_st = btc_streak.get(day_t, (0, 0))
        return bool(bdi["d1_dn"] and dn_st >= 2)

    g_sigs = v3.generate_3engine_signals(cache, btc_dn_streak_min=2)
    e1_long = [
        dict(s, rr=4.0, ttl=96)
        for s in g_sigs
        if s["rule"] == "E1_LONG_BASE" and (not exclude_btc_trades or s["sym"] != "BTCUSDT")
    ]
    e3_sw_s = [
        dict(s, rr=2.5, ttl=48)
        for s in g_sigs
        if s["rule"] == "E3_SHORT_SWEEP" and (not exclude_btc_trades or s["sym"] != "BTCUSDT")
    ]

    eqh_s = []
    fvg_s = []
    for sym in cache["symbols"]:
        if exclude_btc_trades and sym == "BTCUSDT":
            continue
        res = lux.run_luxalgo_smc_on_series(
            cache["data"][sym]["1h"], sym, IV_1H,
            cache["start_ms"], cache["end_ms"],
            swing_len=50, int_len=5, eq_len=3, eq_thresh=0.1,
        )
        for s in res["L4_EQHL_SWEEP"]:
            if s["side"] == "SHORT" and btc_ok_short(s["bt"]):
                eqh_s.append(dict(s, rule="LUX_EQH_SHORT", rr=3.0, ttl=72, score=8.0))
        for s in res["L5_FVG_RETEST"]:
            if s["side"] == "SHORT" and btc_ok_short(s["bt"]):
                fvg_s.append(dict(s, rule="LUX_FVG_SHORT", rr=3.0, ttl=72, score=7.0))

    c15_ts = {s: [x["t"] for x in cache["data"][s]["15m"]] for s in cache["symbols"]}

    def run_set(name, sigs, max_open=3):
        simmed = []
        for s in sigs:
            sym = s["sym"]
            sim = v2.simulate_trade_trail(
                s["price"], s["stopP"], s["side"], s["sig_ts"],
                cache["data"][sym]["15m"], c15_ts[sym],
                rr_mult=s["rr"], trail_r=0.0, activate_r=0.0, ttl_hours=s["ttl"],
            )
            fee_r = 0.08 / max(s["stopPct"], 0.1)
            rec = dict(s)
            rec["sim"] = sim
            rec["sim_net"] = dict(sim, r=sim["r"] - fee_r)
            simmed.append(rec)

        trades = v2.apply_portfolio_cap(simmed, max_open=max_open, max_per_bar=2)
        sn = bgf.compute_stats(trades, "sim_net")
        sg = bgf.compute_stats(trades, "sim")
        pm, ms = lab.monthly_pos_count(trades, cache["start_ms"], cache["end_ms"], "sim_net")
        mcl = 0; cur = 0
        for t in sorted(trades, key=lambda x: (x["sim_net"]["exit_ts"], x["sig_ts"])):
            if t["sim_net"]["r"] < 0:
                cur += 1; mcl = max(mcl, cur)
            else:
                cur = 0
        return (name, trades, sg, sn, pm, ms, mcl)

    sets = [
        ("Engine 1: E1_LONG_BASE (1:4)", e1_long, 3),
        ("Engine 2: E3_SHORT_SWEEP (1:2.5)", e3_sw_s, 3),
        ("Engine 3: LUX_EQH_SHORT (1:3)", eqh_s, 3),
        ("Engine 4: LUX_FVG_SHORT (1:3)", fvg_s, 3),
        ("H1: E1 + E3 (Gerchik)", e1_long + e3_sw_s, 3),
        ("H2: E1 + LUX_EQH", e1_long + eqh_s, 3),
        ("H4: E1 + E3 + LUX_EQH", e1_long + e3_sw_s + eqh_s, 3),
        ("H6: E1 + LUX_EQH + LUX_FVG", e1_long + eqh_s + fvg_s, 3),
        ("H7: ALL 4 (E1+E3+EQH+FVG)", e1_long + e3_sw_s + eqh_s + fvg_s, 3),
    ]
    return [run_set(nm, sg, cap) for nm, sg, cap in sets]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pairs", type=int, default=20)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    t0 = time.time()
    with open(TRAIN_CACHE_PATH, "r", encoding="utf-8") as f:
        train_cache = json.load(f)

    oos_cache = build_or_load_oos_cache(
        train_cache, target_new=args.pairs, workers=args.workers, refresh=args.refresh
    )
    unseen = [s for s in oos_cache["symbols"] if s != "BTCUSDT"]
    rows = evaluate_frozen_hybrid(oos_cache, exclude_btc_trades=True)

    lines = [
        "# Слепой Out-of-Sample экзамен: 20 новых монет (180 дней, замороженные правила)",
        "",
        f"**Новые монеты ({len(unseen)}, 0 пересечений с train-выборкой):** {', '.join(unseen)}",
        "**Условия:** строгий `Zero-Lookahead`, `SL-First`, `PortCap=3`, вычет `0.08%` комиссий + проскальзывания, `BTCUSDT` используется только как поводырь.",
        "",
        "| Вариант | Сделок | WR % | Gross R | **Net R** | Net Exp | Net DD | Net PF | +Мес/6 | MaxCL | M1..M6 (Net R) |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | :--- |",
    ]
    for nm, trades, sg, sn, pm, ms, mcl in rows:
        lines.append(
            f"| {nm} | {sn['n']} | {sn['wr']:.1f}% | {sg['total_r']:+.1f}R | "
            f"**{sn['total_r']:+.1f}R** | {sn['exp_r']:+.3f}R | {sn['max_dd']:.1f}R | "
            f"{bgf.fmt_pf(sn['pf'])} | {pm}/6 | {mcl} | {' / '.join(ms)} |"
        )

    md = "\n".join(lines) + "\n"
    with open(OOS_REPORT_PATH, "w", encoding="utf-8") as f:
        f.write(md)

    print(f"\n[DONE] Blind OOS report saved to {OOS_REPORT_PATH} in {time.time() - t0:.1f}s\n")
    print("\n".join(lines[5:]))


if __name__ == "__main__":
    main()
