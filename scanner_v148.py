#!/usr/bin/env python3
"""
Bitunix PRO v14.8 — УЛЬТРА-РЕДКИЙ 24/7 СКАНЕР ДЛЯ GITHUB ACTIONS
Расход квоты Google UrlFetchApp = 0!
Логика 1-в-1 соответствует Code_PRO_v14.8 (Zero Lookahead, Чистый 5D ATR <= 100%, стоп >= 0.8%, AGG OI OKX + Gate.io).
"""
import os
import sys
import json
import time
import math
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests

BASE = "https://fapi.bitunix.com"
WEBHOOK_URL = os.environ.get("WEBHOOK_URL", "").strip()
WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "bitunix_v148").strip()
MIN_VOL_CRYPTO = float(os.environ.get("MIN_VOL_CRYPTO", "1000000") or "1000000")
MIN_VOL_TRADFI = float(os.environ.get("MIN_VOL_TRADFI", "0") or "0")

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "BitunixPRO-v14.8-Scanner/1.0"})

TRADFI_SET = {
    "CLUSDT", "DKNGUSDT", "SKHYUSDT", "EWZSUSDT", "NGUSDT", "BRENTUSDT", "WTIUSDT",
    "XAGUSDT", "XAUUSDT", "XAUTUSDT", "SPXUSDT", "NDXUSDT", "US30USDT", "US100USDT", "US500USDT",
    "SPYUSDT", "QQQUSDT", "DIAUSDT", "IWMUSDT", "NVDAUSDT", "AAPLUSDT", "TSLAUSDT", "MSFTUSDT",
    "AMZNUSDT", "METAUSDT", "GOOGLUSDT", "NFLXUSDT", "AMDUSDT", "INTCUSDT", "AVGOUSDT", "PLTRUSDT",
    "COINUSDT", "MSTRUSDT", "HOODUSDT", "SOXLUSDT", "SOXSUSDT", "TQQQUSDT", "SQQQUSDT", "UVXYUSDT",
    "BABAUSDT", "JDUSDT", "PDDUSDT", "NIOUSDT", "BAUSDT", "DISUSDT", "NKEUSDT", "KOUSDT", "PEPUSDT",
    "WMTUSDT", "COSTUSDT", "JPMUSDT", "BACUSDT", "GSUSDT", "VUSDT", "MAUSDT", "XOMUSDT", "CVXUSDT",
    "LLYUSDT", "JNJUSDT", "PFEUSDT", "UNHUSDT", "MUUSDT", "MUUUSDT", "KORUUSDT", "TSMUSDT", "ASMLUSDT",
    "SMCIUSDT", "ARMUSDT", "ORCLUSDT", "CRMUSDT", "ADBEUSDT", "PYPLUSDT", "UBERUSDT", "ABNBUSDT",
    "RIVNUSDT", "LCIDUSDT", "GMEUSDT", "AMCUSDT", "TLTUSDT", "GLDUSDT", "SLVUSDT", "USOUSDT"
}


def is_tradfi(sym: str) -> bool:
    return sym in TRADFI_SET or sym.startswith("CSOP") or sym.endswith("STOCKUSDT")


def get_json(url: str, timeout: int = 10):
    try:
        r = SESSION.get(url, timeout=timeout)
        if r.status_code == 200:
            return r.json()
    except Exception:
        pass
    return None


def fetch_klines(sym: str, interval: str, limit: int):
    j = get_json(f"{BASE}/api/v1/futures/market/kline?symbol={sym}&interval={interval}&limit={limit}")
    if not j or not isinstance(j.get("data"), list):
        return []
    iv_ms = {"15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000}.get(interval, 3600000)
    now_ms = int(time.time() * 1000)
    out = []
    for k in j["data"]:
        try:
            t = int(k.get("time", 0))
            o, h, l, c = float(k["open"]), float(k["high"]), float(k["low"]), float(k["close"])
            v = float(k.get("quoteVol") or k.get("baseVol") or 0.0)
            if o > 0 and h >= l:
                out.append({"t": t, "o": o, "h": h, "l": l, "c": c, "v": v})
        except Exception:
            continue
    out.sort(key=lambda x: x["t"])
    # Защита от незакрытой свечи (Zero Lookahead)
    if out and (now_ms - out[-1]["t"]) < iv_ms * 0.98 and interval != "1d":
        out.pop()
    return out


def calc_ema(vals, period: int):
    if not vals:
        return []
    k = 2.0 / (period + 1)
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
            out.append(sum(tr[: i + 1]) / (i + 1))
        else:
            out.append((out[-1] * (period - 1) + tr[i]) / period)
    return out


def calc_clean_daily_atr5(c1d) -> float:
    """Модифицированный 5-дневный ATR без паранормально больших (>2x) и маленьких (<0.5x) баров."""
    if not c1d or len(c1d) < 7:
        return 0.0
    closed_cnt = len(c1d) - 1  # без текущего незакрытого дня
    ranges = [c1d[i]["h"] - c1d[i]["l"] for i in range(max(0, closed_cnt - 20), closed_cnt) if c1d[i]["h"] > c1d[i]["l"]]
    if not ranges:
        return 0.0
    sr = sorted(ranges)
    mid = len(sr) // 2
    med = sr[mid] if len(sr) % 2 == 1 else (sr[mid - 1] + sr[mid]) / 2.0
    if med <= 0:
        return 0.0
    lo, hi = med * 0.5, med * 2.0
    clean = []
    for i in range(closed_cnt - 1, -1, -1):
        if len(clean) >= 5:
            break
        r = c1d[i]["h"] - c1d[i]["l"]
        if lo <= r <= hi:
            clean.append(r)
    while len(clean) < 5:
        clean.append(med)
    return sum(clean) / 5.0


def analyze_cvd(candles):
    """Точная формула CVD (LonesomeTheBlue 0.5/2.0/1.0/1.0)."""
    n = len(candles)
    if n < 15:
        return {"dir": "FLAT", "bullDiv": False, "bearDiv": False}
    cvd = []
    cum = 0.0
    for c in candles:
        h, l, o, cl, v = c["h"], c["l"], c["o"], c["c"], c["v"]
        rng = h - l
        if rng > 0 and v > 0:
            tw = h - max(o, cl)
            bw = min(o, cl) - l
            body = abs(cl - o)
            denom = 0.5 * (tw + bw) + body
            if denom > 0:
                if cl >= o:
                    buy_v = v * (0.5 * (tw + bw) + body) / denom
                    sell_v = v * (0.5 * (tw + bw)) / denom
                else:
                    sell_v = v * (0.5 * (tw + bw) + body) / denom
                    buy_v = v * (0.5 * (tw + bw)) / denom
                cum += (buy_v - sell_v)
        cvd.append(cum)
    d = "UP" if cvd[-1] > cvd[-7] else ("DOWN" if cvd[-1] < cvd[-7] else "FLAT")
    p1, p2 = candles[-14:-7], candles[-7:]
    c1, c2 = cvd[-14:-7], cvd[-7:]
    bull_div = min(x["l"] for x in p2) < min(x["l"] for x in p1) and min(c2) > min(c1)
    bear_div = max(x["h"] for x in p2) > max(x["h"] for x in p1) and max(c2) < max(c1)
    return {"dir": d, "bullDiv": bull_div, "bearDiv": bear_div}


def trend_from_klines(candles) -> str:
    if len(candles) < 25:
        return "FLAT"
    closes = [x["c"] for x in candles]
    e9, e21 = calc_ema(closes, 9)[-1], calc_ema(closes, 21)[-1]
    if e9 > e21 * 1.001:
        return "UP"
    if e9 < e21 * 0.999:
        return "DOWN"
    return "FLAT"


def get_context(price: float, c1d, c4h, c1h):
    dc = [x["c"] for x in c1d]
    df, ds = calc_ema(dc, 7)[-1], calc_ema(dc, 21)[-1]
    a1d = calc_clean_daily_atr5(c1d)
    day_bar = c1d[-1]
    atr_pct = ((day_bar["h"] - day_bar["l"]) / a1d) * 100.0 if a1d > 0 else 999.0
    d1_up, d1_dn = df > ds, df < ds

    hc = [x["c"] for x in c1h]
    hf, hs = calc_ema(hc, 9)[-1], calc_ema(hc, 21)[-1]
    a1h = calc_atr(c1h, 14)[-1]
    h1_up, h1_dn = hf > hs, hf < hs

    lb4 = c4h[-25:]
    hi4, lo4 = max(x["h"] for x in lb4), min(x["l"] for x in lb4)
    pos4 = (price - lo4) / (hi4 - lo4) if hi4 > lo4 else 0.5

    # 1H база: 4+ свечей в узком диапазоне <= 1.6 * ATR_1H
    b_slice = c1h[-7:-1]
    b_hi, b_lo = max(x["h"] for x in b_slice), min(x["l"] for x in b_slice)
    base1h = (b_hi - b_lo) <= (a1h * 1.65) if a1h > 0 else False

    return {
        "atrPct": atr_pct, "d1Up": d1_up, "d1Dn": d1_dn,
        "h1Up": h1_up, "h1Dn": h1_dn, "pos4": pos4, "base1h": base1h
    }


def analyze_break(direction: str, candles):
    if len(candles) < 40:
        return None
    a_arr = calc_atr(candles, 14)
    a = a_arr[-1]
    if a <= 0:
        return None
    bar, prev = candles[-1], candles[-2]
    lb = candles[-37:-1]
    lvl = max(x["h"] for x in lb) if direction == "LONG" else min(x["l"] for x in lb)
    price = bar["c"]
    dist_pct = abs(price - lvl) / price * 100.0

    # Проверка пробоя или готовности к пробою (<= 0.8% от уровня)
    if direction == "LONG":
        broke = bar["c"] > lvl and prev["c"] <= lvl * 1.002
        near = (lvl >= bar["c"]) and ((lvl - bar["c"]) / bar["c"] <= 0.008)
    else:
        broke = bar["c"] < lvl and prev["c"] >= lvl * 0.998
        near = (bar["c"] >= lvl) and ((bar["c"] - lvl) / bar["c"] <= 0.008)
    if not (broke or near):
        return None

    # Запил (mChop)
    last6 = candles[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    avg_b = sum(x["h"] - x["l"] for x in last6) / 6.0
    m_chop = (rng6 < a * 1.15) or (avg_b < a * 0.45)

    # Признаки PA
    vols = [x["v"] for x in candles[-21:-1]]
    avg_v = sum(vols) / len(vols) if vols else 1.0
    vol_r = bar["v"] / avg_v if avg_v > 0 else 1.0
    p_big = (bar["h"] - bar["l"]) >= a * 1.25
    b3 = candles[-4:-1]
    p_podzh = (b3[0]["l"] <= b3[1]["l"] <= b3[2]["l"]) if direction == "LONG" else (b3[0]["h"] >= b3[1]["h"] >= b3[2]["h"])
    pa_brk = (abs(bar["c"] - bar["o"]) >= (bar["h"] - bar["l"]) * 0.55) if (bar["h"] > bar["l"]) else False

    stop_p = (min(bar["l"], prev["l"]) - 0.15 * a) if direction == "LONG" else (max(bar["h"], prev["h"]) + 0.15 * a)
    stop_pct = abs(price - stop_p) / price * 100.0

    return {
        "lvl": lvl, "price": price, "distPct": round(dist_pct, 2),
        "status": "ВХОД (Пробой)" if broke else "ГОТОВ К ПРОБОЮ",
        "rank": 1 if broke else 2, "mChop": m_chop, "volRatio": vol_r,
        "pBigBars": p_big, "pPodzh": p_podzh, "paBrk": pa_brk,
        "stopP": stop_p, "stopPct": stop_pct
    }


def analyze_lp(direction: str, candles):
    if len(candles) < 40:
        return None
    a = calc_atr(candles, 14)[-1]
    if a <= 0:
        return None
    bar, prev = candles[-1], candles[-2]
    lb = candles[-37:-1]
    lvl = min(x["l"] for x in lb) if direction == "LONG" else max(x["h"] for x in lb)
    price = bar["c"]

    if direction == "LONG":
        is_lp = (bar["l"] < lvl and bar["c"] > lvl) or (prev["l"] < lvl and bar["c"] > lvl and bar["c"] > bar["o"])
        stop_p = min(bar["l"], prev["l"]) - 0.15 * a
    else:
        is_lp = (bar["h"] > lvl and bar["c"] < lvl) or (prev["h"] > lvl and bar["c"] < lvl and bar["c"] < bar["o"])
        stop_p = max(bar["h"], prev["h"]) + 0.15 * a
    if not is_lp:
        return None

    last6 = candles[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    m_chop = rng6 < a * 1.1
    vols = [x["v"] for x in candles[-21:-1]]
    avg_v = sum(vols) / len(vols) if vols else 1.0
    vol_r = bar["v"] / avg_v if avg_v > 0 else 1.0
    m_sharp = (prev["h"] - prev["l"]) > a * 1.9
    b3 = candles[-4:-1]
    p_bez = all(x["c"] < x["o"] for x in b3) if direction == "LONG" else all(x["c"] > x["o"] for x in b3)
    stop_pct = abs(price - stop_p) / price * 100.0
    return {
        "lvl": lvl, "price": price, "distPct": round(abs(price - lvl) / price * 100.0, 2),
        "status": "ВХОД (ЛП / Отбой)", "rank": 1, "mChop": m_chop,
        "volRatio": vol_r, "mSharp": m_sharp, "pBez": p_bez,
        "stopP": stop_p, "stopPct": stop_pct
    }


def fetch_agg_oi_cvd(sym: str, tf_label: str):
    base = sym[:-4]
    okx_inst = f"{base}-USDT-SWAP"
    gate_con = f"{base}_USDT"
    okx_per = "15m" if tf_label == "15M" else ("4H" if tf_label == "4H" else "1H")
    gate_iv = "15m" if tf_label == "15M" else ("4h" if tf_label == "4H" else "1h")

    j_okx_oi = get_json(f"https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId={okx_inst}&period={okx_per}&limit=8", 6)
    j_gate_oi = get_json(f"https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract={gate_con}&interval={gate_iv}&limit=8", 6)
    j_okx_c = get_json(f"https://www.okx.com/api/v5/market/candles?instId={okx_inst}&bar={okx_per}&limit=10", 6)

    oi_chgs, srcs = [], []
    if j_okx_oi and isinstance(j_okx_oi.get("data"), list) and len(j_okx_oi["data"]) >= 4:
        arr = list(reversed(j_okx_oi["data"]))
        v0, v1 = float(arr[-4][1]), float(arr[-1][1])
        if v0 > 0:
            oi_chgs.append((v1 - v0) / v0 * 100.0)
            srcs.append("OKX")
    if isinstance(j_gate_oi, list) and len(j_gate_oi) >= 4:
        v0, v1 = float(j_gate_oi[-4].get("open_interest_usd") or 0), float(j_gate_oi[-1].get("open_interest_usd") or 0)
        if v0 > 0:
            oi_chgs.append((v1 - v0) / v0 * 100.0)
            srcs.append("Gate")

    if not oi_chgs:
        return None
    oi_chg = round(sum(oi_chgs) / len(oi_chgs), 2)
    oi_dir = "UP" if oi_chg > 0.25 else ("DOWN" if oi_chg < -0.25 else "FLAT")

    p_up = True
    if j_okx_c and isinstance(j_okx_c.get("data"), list) and len(j_okx_c["data"]) >= 4:
        c_arr = list(reversed(j_okx_c["data"]))
        p_up = float(c_arr[-1][4]) >= float(c_arr[-4][4])

    if oi_dir == "FLAT":
        regime = "NEUTRAL"
    elif p_up and oi_dir == "UP":
        regime = "NEW_LONGS"
    elif p_up and oi_dir == "DOWN":
        regime = "SHORT_SQUEEZE"
    elif (not p_up) and oi_dir == "UP":
        regime = "NEW_SHORTS"
    else:
        regime = "LONG_LIQ"

    return {"src": "+".join(srcs), "oiChg": oi_chg, "regime": regime}


def round_price(p: float) -> float:
    if p >= 100:
        return round(p, 2)
    if p >= 1:
        return round(p, 4)
    return round(p, 6)


def main():
    t0 = time.time()
    now_utc = datetime.now(timezone.utc)
    h_utc = now_utc.hour
    is_weekend = now_utc.weekday() >= 5
    sess_name = (
        "Азия (00–07 UTC)" if h_utc < 7 else
        "Лондон (07–13 UTC)" if h_utc < 13 else
        "NY Open (13–17 UTC)" if h_utc < 17 else
        "NY Вечер (17–21 UTC)" if h_utc < 21 else
        "Ночь (21–00 UTC)"
    )

    tj = get_json(f"{BASE}/api/v1/futures/market/tickers", 12)
    if not tj or not isinstance(tj.get("data"), list):
        print("ERROR: Bitunix tickers unavailable")
        sys.exit(1)

    cryptos_all, tradfis_all = [], []
    seen = set()
    for x in tj["data"]:
        s = x.get("symbol", "")
        if not s.endswith("USDT") or s in seen:
            continue
        seen.add(s)
        qv = float(x.get("quoteVol") or 0)
        if is_tradfi(s):
            tradfis_all.append({"sym": s, "qv": qv})
        else:
            cryptos_all.append({"sym": s, "qv": qv})

    cryptos_all.sort(key=lambda x: x["qv"], reverse=True)
    tradfis_all.sort(key=lambda x: x["qv"], reverse=True)
    cryptos = [p for p in cryptos_all if p["qv"] >= MIN_VOL_CRYPTO] if MIN_VOL_CRYPTO > 0 else cryptos_all
    tradfis = [p for p in tradfis_all if p["qv"] >= MIN_VOL_TRADFI] if MIN_VOL_TRADFI > 0 else tradfis_all

    # Лидеры BTC & SPY
    btc_1d = fetch_klines("BTCUSDT", "1d", 35)
    btc_4h = fetch_klines("BTCUSDT", "4h", 45)
    btc_1h = fetch_klines("BTCUSDT", "1h", 60)
    spy_1h = fetch_klines("SPYUSDT", "1h", 60)
    spy_4h = fetch_klines("SPYUSDT", "4h", 45)

    btc1h, btc4h = trend_from_klines(btc_1h), trend_from_klines(btc_4h)
    spy1h, spy4h = trend_from_klines(spy_1h), trend_from_klines(spy_4h)
    btc_agg = fetch_agg_oi_cvd("BTCUSDT", "1H")
    btc_ctx = get_context(btc_1h[-1]["c"], btc_1d, btc_4h, btc_1h) if (btc_1d and btc_4h and btc_1h) else {"atrPct": 0}
    btc_qv = next((x["qv"] for x in cryptos_all if x["sym"] == "BTCUSDT"), 0.0)

    live = {"BTC": [], "CL": [], "CS": [], "TL": [], "TS": []}

    # 0. BTC PRO (v14.8: только 4H + 1H, чистый 5D ATR <= 100%, стоп >= 0.8%)
    if btc_1d and btc_4h and btc_1h and btc_ctx["atrPct"] <= 100:
        oi_reg = btc_agg["regime"] if btc_agg else "NONE"
        oi_tag = f"({btc_agg['src']} {btc_agg['oiChg']:+.2f}%)" if btc_agg else ""
        for tf_name, c_e in [("4H", btc_4h), ("1H", btc_1h)]:
            if len(c_e) < 40:
                continue
            cvd = analyze_cvd(c_e)
            brk = analyze_break("SHORT", c_e)
            if brk and not brk["mChop"] and btc_ctx["d1Dn"] and oi_reg != "LONG_LIQ":
                if (btc_ctx["base1h"] or brk["stopPct"] > 1.5) and 0.8 <= brk["stopPct"] <= 4.5:
                    pl = [f"1D↓", f"Fib4H:{int(btc_ctx['pos4']*100)}%", f"ATR:{int(btc_ctx['atrPct'])}%", f"Стоп:{brk['stopPct']:.1f}%"]
                    if oi_reg == "NEW_SHORTS":
                        pl.insert(0, f"🔥 BTC OI: NEW_SHORTS {oi_tag}")
                    live["BTC"].append({
                        "sym": "BTCUSDT", "qv": round(btc_qv), "tf": tf_name, "mode": "ПРОБОЙ",
                        "status": brk["status"], "rank": brk["rank"], "oiBoost": oi_reg == "NEW_SHORTS",
                        "price": round_price(brk["price"]), "lvl": round_price(brk["lvl"]),
                        "distPct": brk["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                    })
            lp = analyze_lp("SHORT", c_e)
            if lp and not lp["mChop"] and btc_ctx["pos4"] >= 0.382 and cvd["dir"] == "UP" and 0.8 <= lp["stopPct"] <= 1.8:
                pl = ["CVD↑", f"Fib4H:{int(btc_ctx['pos4']*100)}%", f"ATR:{int(btc_ctx['atrPct'])}%", f"Стоп:{lp['stopPct']:.1f}%"]
                live["BTC"].append({
                    "sym": "BTCUSDT", "qv": round(btc_qv), "tf": tf_name, "mode": "ЛП / ОТБОЙ",
                    "status": lp["status"], "rank": lp["rank"], "oiBoost": False,
                    "price": round_price(lp["price"]), "lvl": round_price(lp["lvl"]),
                    "distPct": lp["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                })

    # 1–2. КРИПТО (параллельно в 12 потоков — ~15-25 сек на весь рынок!)
    def scan_crypto_one(p):
        sym, qv = p["sym"], p["qv"]
        c1h = fetch_klines(sym, "1h", 60)
        if len(c1h) < 45:
            return None, None
        last = c1h[-1]["c"]
        lb = c1h[-37:-1]
        res, sup = max(x["h"] for x in lb), min(x["l"] for x in lb)
        if abs(res - last) / last > 0.022 and abs(last - sup) / last > 0.022:
            return None, None

        c1d = fetch_klines(sym, "1d", 35)
        c4h = fetch_klines(sym, "4h", 45)
        c15 = fetch_klines(sym, "15m", 55)
        if len(c1d) < 25 or len(c4h) < 25:
            return None, None

        ctx = get_context(last, c1d, c4h, c1h)
        if ctx["atrPct"] > 100:
            return None, None

        cl_sig, cs_sig = None, None
        # 1. Крипто LONG: 1H ПРОБОЙ (BTC 1H↑ + Fib 0.382-0.618 + ATR<70% + Бол.бары + стоп >=0.8%), затем строго AGG OI: NEW_LONGS
        if btc1h == "UP" and 0.382 <= ctx["pos4"] <= 0.618 and ctx["atrPct"] < 70:
            pa = analyze_break("LONG", c1h)
            if pa and not pa["mChop"] and pa["pBigBars"] and 0.8 <= pa["stopPct"] <= 4.5:
                agg = fetch_agg_oi_cvd(sym, "1H")
                if agg and agg["regime"] == "NEW_LONGS":
                    cl_sig = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ",
                        "status": pa["status"], "rank": pa["rank"], "oiBoost": True,
                        "price": round_price(pa["price"]), "lvl": round_price(pa["lvl"]),
                        "distPct": pa["distPct"],
                        "pluses": f"🔥 AGG OI: NEW_LONGS ({agg['src']} {agg['oiChg']:+.2f}%), BTC 1H↑, Fib4H:{int(ctx['pos4']*100)}%, ATR:{int(ctx['atrPct'])}%, Стоп:{pa['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }

        # 2. Крипто SHORT v14.8:
        #   A) 15M ПРОБОЙ (BTC 1H↓ + 1D↓ + 1H↓ + Fib>=0.50 + 1H база + стоп>=0.8%) -> строго AGG OI: LONG_LIQ
        if btc1h == "DOWN" and ctx["d1Dn"] and ctx["h1Dn"] and ctx["pos4"] >= 0.50 and ctx["base1h"] and len(c15) >= 45:
            pa15 = analyze_break("SHORT", c15)
            if pa15 and not pa15["mChop"] and 0.8 <= pa15["stopPct"] <= 4.5:
                agg = fetch_agg_oi_cvd(sym, "15M")
                if agg and agg["regime"] == "LONG_LIQ":
                    cs_sig = {
                        "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ПРОБОЙ",
                        "status": pa15["status"], "rank": pa15["rank"], "oiBoost": True,
                        "price": round_price(pa15["price"]), "lvl": round_price(pa15["lvl"]),
                        "distPct": pa15["distPct"],
                        "pluses": f"🔥 AGG OI: LONG_LIQ ({agg['src']} {agg['oiChg']:+.2f}%), BTC 1H↓, 1D↓, 1H база, ATR:{int(ctx['atrPct'])}%, Стоп:{pa15['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }
        #   B) 1H ЛП (1D↓ + Fib>=0.75 + CVD↑ + Об>=0.8x + стоп>=0.8%) -> строго AGG OI: SHORT_SQUEEZE
        if cs_sig is None and ctx["d1Dn"] and ctx["pos4"] >= 0.75:
            lp1 = analyze_lp("SHORT", c1h)
            cvd1 = analyze_cvd(c1h)
            if lp1 and not lp1["mChop"] and lp1["volRatio"] >= 0.8 and cvd1["dir"] == "UP" and 0.8 <= lp1["stopPct"] <= 4.5:
                agg = fetch_agg_oi_cvd(sym, "1H")
                if agg and agg["regime"] == "SHORT_SQUEEZE":
                    cs_sig = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                        "status": lp1["status"], "rank": lp1["rank"], "oiBoost": True,
                        "price": round_price(lp1["price"]), "lvl": round_price(lp1["lvl"]),
                        "distPct": lp1["distPct"],
                        "pluses": f"🔥 AGG OI: SHORT_SQUEEZE ({agg['src']} {agg['oiChg']:+.2f}%), 1D↓, CVD↑, Fib4H:{int(ctx['pos4']*100)}%, ATR:{int(ctx['atrPct'])}%, Стоп:{lp1['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }
        return cl_sig, cs_sig

    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(scan_crypto_one, p) for p in cryptos]
        for fut in as_completed(futs):
            cl_s, cs_s = fut.result()
            if cl_s:
                live["CL"].append(cl_s)
            if cs_s:
                live["CS"].append(cs_s)

    # 3–4. TRADFI (только в будни Пн–Пт; в Сб–Вс биржа США закрыта!)
    checked_t = 0
    if not is_weekend:
        def scan_tradfi_one(p):
            sym, qv = p["sym"], p["qv"]
            c1d = fetch_klines(sym, "1d", 35)
            c4h = fetch_klines(sym, "4h", 35)
            c1h = fetch_klines(sym, "1h", 60)
            c15 = fetch_klines(sym, "15m", 55)
            if len(c1d) < 25 or len(c4h) < 22 or len(c1h) < 45:
                return None, None
            ctx = get_context(c1h[-1]["c"], c1d, c4h, c1h)
            tl_s, ts_s = None, None
            if len(c15) >= 45 and ctx["atrPct"] < 50:
                pa = analyze_break("LONG", c15)
                if pa and not pa["mChop"] and pa["pPodzh"] and pa["volRatio"] >= 1.2 and pa["paBrk"] and 0.8 <= pa["stopPct"] <= 4.5:
                    tl_s = {
                        "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ПРОБОЙ",
                        "status": pa["status"], "rank": pa["rank"], "oiBoost": False,
                        "price": round_price(pa["price"]), "lvl": round_price(pa["lvl"]),
                        "distPct": pa["distPct"], "pluses": f"Поджатие, ATR:{int(ctx['atrPct'])}%, Объём↑, Стоп:{pa['stopPct']:.1f}%", "minuses": "Чисто"
                    }
                else:
                    lp = analyze_lp("LONG", c15)
                    if lp and not lp["mChop"] and ctx["pos4"] <= 0.80 and lp["pBez"] and 0.8 <= lp["stopPct"] <= 4.5:
                        tl_s = {
                            "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ЛП / ОТБОЙ",
                            "status": lp["status"], "rank": lp["rank"], "oiBoost": False,
                            "price": round_price(lp["price"]), "lvl": round_price(lp["lvl"]),
                            "distPct": lp["distPct"], "pluses": f"Безоткат, ATR:{int(ctx['atrPct'])}%, Стоп:{lp['stopPct']:.1f}%", "minuses": "Чисто"
                        }
            # TradFi SHORT
            pa1 = analyze_break("SHORT", c1h)
            if pa1 and not pa1["mChop"] and ctx["pos4"] <= 0.25 and ctx["atrPct"] < 70 and pa1["volRatio"] >= 1.2 and 0.8 <= pa1["stopPct"] <= 4.5:
                ts_s = {
                    "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ",
                    "status": pa1["status"], "rank": pa1["rank"], "oiBoost": False,
                    "price": round_price(pa1["price"]), "lvl": round_price(pa1["lvl"]),
                    "distPct": pa1["distPct"], "pluses": f"Fib4H:{int(ctx['pos4']*100)}%, ATR:{int(ctx['atrPct'])}%, Объём↑, Стоп:{pa1['stopPct']:.1f}%", "minuses": "Чисто"
                }
            elif len(c15) >= 45 and spy1h == "DOWN" and spy4h == "DOWN" and ctx["base1h"] and ctx["pos4"] <= 0.50:
                pa15 = analyze_break("SHORT", c15)
                if pa15 and not pa15["mChop"] and 0.8 <= pa15["stopPct"] <= 4.5:
                    ts_s = {
                        "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ПРОБОЙ",
                        "status": pa15["status"], "rank": pa15["rank"], "oiBoost": False,
                        "price": round_price(pa15["price"]), "lvl": round_price(pa15["lvl"]),
                        "distPct": pa15["distPct"], "pluses": f"SPY↓, 1H база, Стоп:{pa15['stopPct']:.1f}%", "minuses": "Чисто"
                    }
            elif 0.236 <= ctx["pos4"] <= 0.786 and not ctx["base1h"] and ctx["atrPct"] >= 70:
                lp1 = analyze_lp("SHORT", c1h)
                if lp1 and not lp1["mChop"] and not lp1["mSharp"] and lp1["volRatio"] >= 0.8 and 0.8 <= lp1["stopPct"] <= 4.5:
                    ts_s = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                        "status": lp1["status"], "rank": lp1["rank"], "oiBoost": False,
                        "price": round_price(lp1["price"]), "lvl": round_price(lp1["lvl"]),
                        "distPct": lp1["distPct"], "pluses": f"ATR>=70%, Нет 1H базы, Стоп:{lp1['stopPct']:.1f}%", "minuses": "Чисто"
                    }
            return tl_s, ts_s

        with ThreadPoolExecutor(max_workers=8) as ex:
            futs = [ex.submit(scan_tradfi_one, p) for p in tradfis]
            for fut in as_completed(futs):
                checked_t += 1
                tl_s, ts_s = fut.result()
                if tl_s:
                    live["TL"].append(tl_s)
                if ts_s:
                    live["TS"].append(ts_s)

    btc_oi_s = f" | AGG OI({btc_agg['src']}): {btc_agg['oiChg']:+.2f}% [{btc_agg['regime']}]" if btc_agg else ""
    btc_brief = f"BTC 1H: {btc1h} | 4H: {btc4h} | 1D ATR(5D чист.): {int(btc_ctx['atrPct'])}%{btc_oi_s} | Сессия: {sess_name}"

    payload = {
        "secret": WEBHOOK_SECRET,
        "meta": {
            "btc": f"{btc1h}/{btc4h}", "spy": f"{spy1h}/{spy4h}",
            "checkedC": len(cryptos), "totalC": len(cryptos_all),
            "checkedT": checked_t, "totalT": len(tradfis_all),
            "sessName": sess_name + (" (Выходной — TradFi пауза)" if is_weekend else ""),
            "btcBrief": btc_brief,
            "sec": round(time.time() - t0, 1)
        },
        "BTC": live["BTC"], "CL": live["CL"], "CS": live["CS"], "TL": live["TL"], "TS": live["TS"]
    }

    print(f"DONE in {payload['meta']['sec']}s | Signals: BTC={len(live['BTC'])}, CL={len(live['CL'])}, CS={len(live['CS'])}, TL={len(live['TL'])}, TS={len(live['TS'])}")
    if WEBHOOK_URL:
        r = requests.post(WEBHOOK_URL, json=payload, timeout=30)
        print("Webhook status:", r.status_code, r.text[:200])
    else:
        print("WEBHOOK_URL not set — dry run complete.")


if __name__ == "__main__":
    main()

