#!/usr/bin/env python3
"""
Bitunix PRO v20.0 (7 ВОРОНОК: КРИПТО + TRADFI ETF/СЫРЬЁ + АКЦИИ × S&P 500) — 24/7 СКАНЕР ДЛЯ GITHUB ACTIONS (AIMD ANTI-429 · ЛЕНИВЫЙ 1H/15M · 100% ОХВАТ)
1) Читает настройки с вкладки "⚙️ НАСТРОЙКИ" Google Таблицы (doGet с ретраями).
2) Адаптивный AIMD-ограничитель скорости Bitunix + ленивая загрузка 1H/15M (экономия ~400 запросов, 0 пропусков, drop -> 0).
3) Отправляет сигналы (TOP-6 v19 + SMC LuxAlgo + HA CDV + AGG OI) в 5 вкладок таблицы (doPost с ретраями при Busy/5xx).
"""
import os
import sys
import time
import random
import threading
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from requests.adapters import HTTPAdapter

BASE = "https://fapi.bitunix.com"
WEBHOOK_URL = os.environ.get("WEBHOOK_URL", "").strip()
WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "").strip()

_TLS = threading.local()


def get_session() -> requests.Session:
    s = getattr(_TLS, "session", None)
    if s is None:
        s = requests.Session()
        ad = HTTPAdapter(pool_connections=4, pool_maxsize=4)
        s.mount("https://", ad)
        s.mount("http://", ad)
        s.headers.update({"User-Agent": "BitunixPRO-v21.1-Scanner/1.0"})
        _TLS.session = s
    return s

_STAT_LOCK = threading.Lock()
NET_STATS = {"req": 0, "ok": 0, "http_429": 0, "http_err": 0, "exc": 0, "saved_1h": 0}


class BitunixRateLimiter:
    """Адаптивный потокобезопасный AIMD-ограничитель для Bitunix (сам подстраивается под лимит биржи)."""
    def __init__(self, init_gap: float = 0.095, min_gap: float = 0.088, max_gap: float = 0.145):
        self._lock = threading.Lock()
        self._gap = init_gap
        self._min_gap = min_gap
        self._max_gap = max_gap
        self._next_t = 0.0
        self._ok_streak = 0

    def acquire(self):
        with self._lock:
            now = time.monotonic()
            wait = self._next_t - now
            if wait > 0:
                self._next_t = now + wait + self._gap
            else:
                wait = 0.0
                self._next_t = now + self._gap
        if wait > 0:
            time.sleep(wait)

    def on_ok(self):
        with self._lock:
            self._ok_streak += 1
            if self._ok_streak >= 35 and self._gap > self._min_gap:
                self._gap = max(self._min_gap, self._gap - 0.005)
                self._ok_streak = 0

    def on_429(self, cooldown: float = 0.25):
        with self._lock:
            self._ok_streak = 0
            self._gap = min(self._max_gap, self._gap + 0.008)
            now = time.monotonic()
            self._next_t = max(self._next_t, now + cooldown)


BITUNIX_LIMITER = BitunixRateLimiter()


def _bump_stat(key: str, n: int = 1):
    with _STAT_LOCK:
        NET_STATS[key] = NET_STATS.get(key, 0) + n


def round_price(p: float) -> float:
    """Точное адаптивное округление цены (от мемкоинов 0.00001 до BTC 100000)."""
    p = float(p)
    ap = abs(p)
    if ap >= 1000:
        return round(p, 2)
    if ap >= 10:
        return round(p, 3)
    if ap >= 1:
        return round(p, 4)
    if ap >= 0.01:
        return round(p, 5)
    if ap >= 0.0001:
        return round(p, 6)
    return round(p, 8)

DEFAULT_CFG = {
    "minVolCrypto": 0.0,
    "minVolTradfi": 0.0,
    "minVol1h": 10000.0,
    "minStopPct": 1.2,
    "maxStopPct": 3.5,
    "minAtrPct": 50.0,
    "maxAtrPct": 100.0,
    "rrMult": 2.0,
    "strictOiLong": True,
    "strictOiShort": True,
    "strictBtcLeader": True,
    "vetoToxicHours": False,
    "vetoTradfiWeekend": True,
    "btcInclude15m": False,
    "maxDistPct": 0.8,
    "atrLowMult": 0.5,
    "atrHighMult": 2.0,
    "minOiChgPct": 0.25,
    "requireCvdShortLp": True,
    "enableShort1hBrk": False,
    "showGradeB": False,
    "requireNoBaseShortLp": True,
}

TRADFI_SET = {
    "CLUSDT", "DKNGUSDT", "SKHYUSDT", "EWZSUSDT", "NGUSDT", "BRENTUSDT", "WTIUSDT",
    "XAGUSDT", "XAUUSDT", "XAUTUSDT", "NDXUSDT", "US30USDT", "US100USDT", "US500USDT",
    "SPYUSDT", "QQQUSDT", "IWMUSDT", "NVDAUSDT", "GPROUSDT", "AAPLUSDT", "TSLAUSDT", "MSFTUSDT",
    "AMZNUSDT", "METAUSDT", "GOOGLUSDT", "NFLXUSDT", "AMDUSDT", "INTCUSDT", "AVGOUSDT", "PLTRUSDT",
    "COINUSDT", "MSTRUSDT", "HOODUSDT", "SOXLUSDT", "SOXSUSDT", "TQQQUSDT", "SQQQUSDT", "UVXYUSDT",
    "BABAUSDT", "JDUSDT", "PDDUSDT", "NIOUSDT", "BAUSDT", "DISUSDT", "NKEUSDT", "KOUSDT", "PEPUSDT",
    "WMTUSDT", "COSTUSDT", "JPMUSDT", "BACUSDT", "GSUSDT", "VUSDT", "MAUSDT", "XOMUSDT", "CVXUSDT",
    "LLYUSDT", "JNJUSDT", "PFEUSDT", "UNHUSDT", "MUUSDT", "MUUUSDT", "KORUUSDT", "TSMUSDT", "ASMLUSDT",
    "SMCIUSDT", "ARMUSDT", "ORCLUSDT", "CRMUSDT", "ADBEUSDT", "PYPLUSDT", "UBERUSDT", "ABNBUSDT",
    "RIVNUSDT", "LCIDUSDT", "GMEUSDT", "AMCUSDT", "TLTUSDT", "GLDUSDT", "SLVUSDT", "USOUSDT",
    "ABBVUSDT", "ACNUSDT", "AMATUSDT", "AMGNUSDT", "ANETUSDT", "ANTHROPICUSDT", "APPUSDT", "BITOUSDT",
    "BYDUSDT", "CCJUSDT", "CEGUSDT", "CIENUSDT", "COPPERUSDT", "CRCLUSDT", "CRWDUSDT", "CSCOUSDT",
    "DDOGUSDT", "DELLUSDT", "DJTUSDT", "EWJUSDT", "EWTUSDT", "EWYUSDT", "EWZUSDT", "FUTUUSDT",
    "GDXUSDT", "GEVUSDT", "GTLBUSDT", "HDUSDT", "HPEUSDT", "HYUNDAIUSDT", "IBITUSDT", "IBMUSDT",
    "KLACUSDT", "LRCXUSDT", "MCDUSDT", "MDBUSDT", "MEITUANUSDT", "MELIUSDT", "MRKUSDT", "MRNAUSDT",
    "MRVLUSDT", "MSTUUSDT", "NATGASUSDT", "NAVERUSDT", "NETUSDT", "NOKUSDT", "NOWUSDT", "NUUSDT",
    "NVDLUSDT", "NVOUSDT", "OPENAIUSDT", "OXYUSDT", "PANWUSDT", "POPMARTUSDT", "QCOMUSDT", "RDDTUSDT",
    "SAMSUNGUSDT", "SHEINUSDT", "SHOPUSDT", "SKHYNIXUSDT", "SMHUSDT", "SNOWUSDT", "SNPSUSDT", "SOFIUSDT",
    "SONYUSDT", "SOXXUSDT", "TBTUSDT", "TEAMUSDT", "TENCENTUSDT", "TERUSDT", "TSLLUSDT", "TTWOUSDT",
    "TXNUSDT", "TZAUSDT", "URNMUSDT", "VSTUSDT", "WDCUSDT", "XBIUSDT", "XIAOMIUSDT", "XLEUSDT",
    "XPDUSDT", "XPTUSDT", "ZSUSDT",
    "SAMSUNGEMUSDT", "BRKBUSDT", "CATERPILLARUSDT", "BWETUSDT", "LITEUSDT", "STXXUSDT",
    "ETNUSDT", "COHRUSDT", "ALABUSDT", "VRTUSDT", "BEUSDT", "FRHCUSDT", "SPCXUSDT",
    "HANMIUSDT", "BXUSDT", "CRDOUSDT", "UNITREEUSDT", "LGEUSDT", "TWSTUSDT", "EBAYUSDT",
    "GLWUSDT", "STRCUSDT", "IGVUSDT", "CBRSUSDT", "MDTUSUSDT", "NBISUSDT", "BZUSDT",
    "AKAMUSDT", "SNDKUSDT", "ZMUSDT", "ZHONGJIUSDT", "IBKRUSDT", "FLEXUSDT", "CVNAUSDT",
    "KODEX200USDT", "ARTYUSDT", "SHLDUSDT", "TEMUSDT", "PENGUINSOLUTIONSUSDT", "HUTUSDT",
    "MOONSHOTUSDT", "RKLBUSDT", "EQTUSDT", "OURAUSDT", "CRWVUSDT", "BSPUSDT", "ZHIPUUSDT",
    "AAOIUSDT", "STMUSDT", "DRAMUSDT", "AXTIUSDT", "MPUSDT", "QNTXUSDT", "GIGADEVUSDT",
    "AMDLUSDT", "VKTXUSDT", "TMFUSDT", "ASTSUSDT", "GAMESTOPUSDT", "IONQUSDT", "OKLOUSDT",
    "ZCSHUSDT", "SHAZUSDT", "KSTRUSDT", "LYTEUSDT", "HIMSUSDT", "MINIMAXUSDT", "IRENUSDT",
    "BMNRUSDT", "PAYPUSDT", "APLDUSDT", "PATHUSDT", "SKUUUSDT", "EIDOUSDT"
}


ETF_COMM_SET = {
    "CLUSDT", "NGUSDT", "BRENTUSDT", "WTIUSDT", "NATGASUSDT", "COPPERUSDT", "USOUSDT",
    "XAGUSDT", "XAUUSDT", "XAUTUSDT", "XPTUSDT", "XPDUSDT", "GLDUSDT", "SLVUSDT",
    "SPYUSDT", "QQQUSDT", "IWMUSDT", "TLTUSDT", "TBTUSDT", "TMFUSDT",
    "SOXLUSDT", "SOXSUSDT", "TQQQUSDT", "SQQQUSDT", "UVXYUSDT", "AMDLUSDT", "NVDLUSDT", "TSLLUSDT", "MSTUUSDT", "TZAUSDT",
    "SMHUSDT", "SOXXUSDT", "XLEUSDT", "XBIUSDT", "GDXUSDT", "URNMUSDT", "IGVUSDT", "SHLDUSDT", "ARTYUSDT",
    "EWJUSDT", "EWYUSDT", "EWTUSDT", "EWZUSDT", "EWZSUSDT", "EIDOUSDT", "KODEX200USDT",
    "IBITUSDT", "BITOUSDT", "BWETUSDT"
}


def is_tradfi(sym: str) -> bool:
    if sym in ("SPXUSDT", "DIAUSDT") or sym.startswith("TEST"):
        return False
    return (
        sym in TRADFI_SET
        or sym.startswith(("CSOP", "KODEX", "SAMSUNG"))
        or sym.endswith(("STOCKUSDT", "SOLUTIONSUSDT"))
    )


def is_etf_comm(sym: str) -> bool:
    return sym in ETF_COMM_SET or sym.startswith(("CSOP", "KODEX"))


ASIA_STOCKS_SET = {
    "SAMSUNGUSDT", "SAMSUNGEMUSDT", "SKHYNIXUSDT", "SKHYUSDT", "HYUNDAIUSDT", "NAVERUSDT",
    "LGEUSDT", "HANMIUSDT", "BYDUSDT", "TENCENTUSDT", "XIAOMIUSDT", "MEITUANUSDT",
    "POPMARTUSDT", "SONYUSDT", "BABAUSDT", "JDUSDT", "PDDUSDT", "NIOUSDT", "FUTUUSDT",
    "ZHIPUUSDT", "MINIMAXUSDT", "UNITREEUSDT", "ZHONGJIUSDT", "BZUSDT", "SHEINUSDT",
    "TSMUSDT", "KORUUSDT"
}


def is_asia_stock(sym: str) -> bool:
    return sym in ASIA_STOCKS_SET or sym.startswith(("SAMSUNG", "SKHY"))


def resample_4h_from_1h(c1h):
    """Точная сборка закрытых 4H-свечей из 1H (экономит ~220 HTTP-запросов для TradFi без потерь)."""
    if not c1h:
        return []
    buckets = {}
    for x in c1h:
        b = (x["t"] // 14400000) * 14400000
        if b not in buckets:
            buckets[b] = {"t": b, "o": x["o"], "h": x["h"], "l": x["l"], "c": x["c"], "v": x["v"], "cnt": 1}
        else:
            cur = buckets[b]
            if x["h"] > cur["h"]: cur["h"] = x["h"]
            if x["l"] < cur["l"]: cur["l"] = x["l"]
            cur["c"] = x["c"]
            cur["v"] += x["v"]
            cur["cnt"] += 1
    out = [buckets[k] for k in sorted(buckets.keys()) if buckets[k]["cnt"] == 4]
    return out


def resample_1d_from_4h(c4h, forming_bar=None):
    """Точная сборка 1D-свечей из 200 свечей 4H (~33 дня); forming_bar обновляет только текущий день today_tr (фикс 03–07 МСК)."""
    if not c4h:
        return []
    buckets = {}
    src = list(c4h) + ([forming_bar] if forming_bar else [])
    for x in src:
        b = (x["t"] // 86400000) * 86400000
        if b not in buckets:
            buckets[b] = {"t": b, "o": x["o"], "h": x["h"], "l": x["l"], "c": x["c"], "v": x["v"], "cnt": 1}
        else:
            cur = buckets[b]
            if x["h"] > cur["h"]: cur["h"] = x["h"]
            if x["l"] < cur["l"]: cur["l"] = x["l"]
            cur["c"] = x["c"]
            cur["v"] += x["v"]
            cur["cnt"] += 1
    ks = sorted(buckets.keys())
    return [buckets[k] for i, k in enumerate(ks) if buckets[k]["cnt"] == 6 or i == len(ks) - 1]


def get_json(url: str, timeout: int = 10, retries: int = 4):
    is_bitunix = url.startswith(BASE)
    delays = (0.5, 1.1, 2.0, 3.2)
    for attempt in range(retries + 1):
        if is_bitunix:
            BITUNIX_LIMITER.acquire()
        _bump_stat("req")
        try:
            r = get_session().get(url, timeout=timeout)
            if r.status_code == 200:
                j = r.json()
                if is_bitunix and isinstance(j, dict) and j.get("code") not in (None, 0, "0"):
                    code_s = str(j.get("code") or "")
                    msg_s = str(j.get("msg") or j.get("message") or "").lower()
                    is_rl = ("429" in code_s) or ("limit" in msg_s) or ("too many" in msg_s) or ("frequent" in msg_s) or ("rate" in msg_s)
                    if is_rl:
                        _bump_stat("http_429")
                        BITUNIX_LIMITER.on_429(0.25)
                        if attempt < retries:
                            time.sleep(delays[min(attempt, len(delays) - 1)] + random.uniform(0.05, 0.35))
                            continue
                    _bump_stat("http_err")
                    return None
                if is_bitunix:
                    BITUNIX_LIMITER.on_ok()
                _bump_stat("ok")
                return j
            if r.status_code == 429:
                _bump_stat("http_429")
                if is_bitunix:
                    BITUNIX_LIMITER.on_429(0.30)
                if attempt < retries:
                    ra = r.headers.get("Retry-After")
                    base_w = float(ra) if (ra and ra.replace(".", "", 1).isdigit()) else delays[min(attempt, len(delays) - 1)]
                    time.sleep(min(base_w, 8.0) + random.uniform(0.05, 0.35))
                    continue
                return None
            if r.status_code >= 500:
                _bump_stat("http_err")
                if attempt < retries:
                    time.sleep(delays[min(attempt, len(delays) - 1)] + random.uniform(0.05, 0.3))
                    continue
                return None
            _bump_stat("http_err")
            return None
        except Exception:
            _bump_stat("exc")
            if attempt < retries:
                time.sleep(delays[min(attempt, len(delays) - 1)] + random.uniform(0.05, 0.3))
                continue
    return None


def load_sheet_config():
    cfg = dict(DEFAULT_CFG)
    if not WEBHOOK_URL:
        return cfg
    for attempt in range(3):
        try:
            r = get_session().get(WEBHOOK_URL, params={"action": "config", "secret": WEBHOOK_SECRET}, timeout=18)
            if r.status_code == 200:
                j = r.json()
                if isinstance(j, dict) and j.get("ok") and isinstance(j.get("config"), dict):
                    cfg.update(j["config"])
                    print("Loaded config from Sheet ⚙️ НАСТРОЙКИ:", cfg)
                    return cfg
        except Exception as e:
            print(f"Config fetch attempt {attempt + 1} failed:", e)
        if attempt < 2:
            time.sleep(2.0 * (attempt + 1))
    print("Config fetch fallback to defaults")
    return cfg


def post_webhook_with_retry(payload):
    if not WEBHOOK_URL:
        return
    for attempt in range(4):
        try:
            r = get_session().post(WEBHOOK_URL, json=payload, timeout=35)
            txt = (r.text or "")[:200]
            if r.status_code == 200 and '"ok":true' in txt.replace(" ", "").lower():
                print("Webhook OK:", r.status_code, txt)
                return
            print(f"Webhook attempt {attempt + 1} non-ok:", r.status_code, txt)
        except Exception as e:
            print(f"Webhook attempt {attempt + 1} error:", e)
        if attempt < 3:
            time.sleep(2.5 * (attempt + 1))
    print("ERROR: All 4 webhook attempts failed — failing job so GitHub alerts user!")
    sys.exit(1)


def fetch_klines(sym: str, interval: str, limit: int, return_forming: bool = False):
    j = get_json(f"{BASE}/api/v1/futures/market/kline?symbol={sym}&interval={interval}&limit={limit}")
    if not j or not isinstance(j.get("data"), list):
        return ([], None) if return_forming else []
    iv_ms = {"15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000}.get(interval, 3600000)
    now_ms = int(time.time() * 1000)
    out = []
    for k in j["data"]:
        try:
            t = int(k.get("time", 0))
            o, h, l, c = float(k["open"]), float(k["high"]), float(k["low"]), float(k["close"])
            qv_bar = float(k.get("quoteVol") or 0.0)
            v = qv_bar if qv_bar > 0 else (float(k.get("baseVol") or 0.0) * c)
            if o > 0 and h >= l:
                out.append({"t": t, "o": o, "h": h, "l": l, "c": c, "v": v})
        except Exception:
            continue
    out.sort(key=lambda x: x["t"])
    forming = None
    if out and (now_ms - out[-1]["t"]) < iv_ms * 0.98 and interval != "1d":
        forming = out.pop()
    return (out, forming) if return_forming else out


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


def fmt_atr_num(val: float) -> str:
    if val >= 100:
        return f"{val:,.0f}"
    if val >= 10:
        return f"{val:.2f}"
    if val >= 0.1:
        return f"{val:.3f}"
    return f"{val:.5f}"


def fmt_vol_usd(val: float) -> str:
    if val >= 1e9:
        return f"${val/1e9:.2f}B"
    if val >= 1e6:
        return f"${val/1e6:.2f}M"
    if val >= 1e3:
        return f"${val/1e3:.0f}K"
    return f"${val:.0f}"


def calc_vol_1h_val(c15, c1h) -> float:
    """Точный проторгованный объём в USD за последний час по закрытым барам (4×15M или закрытый 1H)."""
    if c15 and len(c15) >= 4:
        return round(sum(float(x.get("v") or 0.0) for x in c15[-4:]))
    if c1h and len(c1h) >= 1:
        return round(float(c1h[-1].get("v") or 0.0))
    return 0.0


def calc_clean_daily_atr5(c1d, lo_m: float = 0.5, hi_m: float = 2.0, is_tradfi: bool = False) -> float:
    """Модифицированный 5-дневный ATR (True Range по UTC-дням TV) без паранормальных баров и выходных TradFi."""
    if not c1d or len(c1d) < 7:
        return 0.0
    closed_cnt = len(c1d) - 1
    valid_trs = []
    for i in range(1, closed_cnt):
        bar = c1d[i]
        if is_tradfi and bar.get("t", 0) > 0:
            wd = datetime.fromtimestamp(bar["t"] / 1000.0, tz=timezone.utc).weekday()
            if wd >= 5:  # Сб/Вс исключаем из расчёта базового 5D ATR для акций/ETF
                continue
        pc = c1d[i - 1]["c"]
        tr = max(bar["h"] - bar["l"], abs(bar["h"] - pc), abs(bar["l"] - pc))
        if tr > 0:
            valid_trs.append(tr)
    if not valid_trs:
        return 0.0
    ref = valid_trs[-20:]
    sr = sorted(ref)
    mid = len(sr) // 2
    med = sr[mid] if len(sr) % 2 == 1 else (sr[mid - 1] + sr[mid]) / 2.0
    if med <= 0:
        return 0.0
    lo, hi = med * lo_m, med * hi_m
    clean = []
    for tr in reversed(valid_trs):
        if len(clean) >= 5:
            break
        if lo <= tr <= hi:
            clean.append(tr)
    if len(clean) < 3:
        return 0.0  # Недостаточно реальных нормальных дней — без подмены медианой!
    return sum(clean) / float(len(clean))


def analyze_cvd(candles):
    """Точная реализация Cumulative Delta Volume (LonesomeTheBlue + Heikin Ashi) по эталону TradingView."""
    n = len(candles)
    if n < 15:
        return {"dir": "FLAT", "haDir": "FLAT", "bullDiv": False, "bearDiv": False}
    cvd, cum = [], 0.0
    ha_open = None
    ha_close_prev = None
    ha_bull = False
    for c in candles:
        h, l, o, cl, v = c["h"], c["l"], c["o"], c["c"], c["v"]
        prev_cum = cum
        if v > 0:
            tw = max(h - max(o, cl), 0.0)
            bw = max(min(o, cl) - l, 0.0)
            body = abs(cl - o)
            denom = tw + bw + body
            rate = (0.5 * (tw + bw + 2.0 * body) / denom) if denom > 0 else 0.5
            delta = (v * rate) if cl >= o else (-v * rate)
            cum += delta
        cvd.append(cum)
        co, cc = prev_cum, cum
        ch, cl_v = max(co, cc), min(co, cc)
        ha_close = (co + ch + cl_v + cc) / 4.0
        if ha_open is None:
            ha_open = (co + cc) / 2.0
        else:
            ha_open = (ha_open + ha_close_prev) / 2.0
        ha_close_prev = ha_close
        ha_bull = (ha_open <= ha_close)
    ha_d = "UP" if ha_bull else "DOWN"
    d = "UP" if cvd[-1] > cvd[-7] else ("DOWN" if cvd[-1] < cvd[-7] else "FLAT")
    p1, p2, c1, c2 = candles[-14:-7], candles[-7:], cvd[-14:-7], cvd[-7:]
    bull_div = min(x["l"] for x in p2) < min(x["l"] for x in p1) and min(c2) > min(c1)
    bear_div = max(x["h"] for x in p2) > max(x["h"] for x in p1) and max(c2) < max(c1)
    return {"dir": d, "haDir": ha_d, "bullDiv": bull_div, "bearDiv": bear_div}


def trend_from_klines(candles, fast: int = 9, slow: int = 21) -> str:
    if len(candles) < max(25, slow + 2):
        return "FLAT"
    closes = [x["c"] for x in candles]
    ef, es = calc_ema(closes, fast)[-1], calc_ema(closes, slow)[-1]
    return "UP" if ef > es * 1.001 else ("DOWN" if ef < es * 0.999 else "FLAT")


def get_context_4h1d(c1d, c4h, lo_m: float = 0.5, hi_m: float = 2.0, is_tradfi: bool = False):
    """Быстрый контекст по 1D+4H без запроса 1H (экономит ~400 HTTP-запросов Bitunix без единого пропуска)."""
    if (not c1d) or (not c4h) or len(c1d) < 7 or len(c4h) < 10:
        return None
    dc = [x["c"] for x in c1d[:-1]] if len(c1d) >= 22 else [x["c"] for x in c1d]
    df, ds = calc_ema(dc, 7)[-1], calc_ema(dc, 21)[-1]
    a1d = calc_clean_daily_atr5(c1d, lo_m, hi_m, is_tradfi=is_tradfi)
    day_bar = c1d[-1]
    prev_c = c1d[-2]["c"] if len(c1d) >= 2 else day_bar["o"]
    today_tr = max(day_bar["h"] - day_bar["l"], abs(day_bar["h"] - prev_c), abs(day_bar["l"] - prev_c))
    if a1d <= 0:
        return None
    atr_pct = (today_tr / a1d) * 100.0
    atr_txt = f"{int(round(atr_pct))}% ({fmt_atr_num(today_tr)}/{fmt_atr_num(a1d)})"
    lb4 = c4h[-25:]
    hi4, lo4 = max(x["h"] for x in lb4), min(x["l"] for x in lb4)
    if hi4 <= lo4:
        return None
    price = c4h[-1]["c"]
    pos4 = (price - lo4) / (hi4 - lo4)
    return {"atrPct": atr_pct, "atr5d": a1d, "todayTr": today_tr, "atrTxt": atr_txt, "d1Up": df > ds, "d1Dn": df < ds, "pos4": pos4}


def get_context(price: float, c1d, c4h, c1h, lo_m: float = 0.5, hi_m: float = 2.0, is_tradfi: bool = False):
    if (not c1d) or (not c4h) or (not c1h) or len(c1d) < 7 or len(c4h) < 10 or len(c1h) < 22:
        return None
    dc = [x["c"] for x in c1d[:-1]] if len(c1d) >= 22 else [x["c"] for x in c1d]
    df, ds = calc_ema(dc, 7)[-1], calc_ema(dc, 21)[-1]
    a1d = calc_clean_daily_atr5(c1d, lo_m, hi_m, is_tradfi=is_tradfi)
    day_bar = c1d[-1]
    prev_c = c1d[-2]["c"] if len(c1d) >= 2 else day_bar["o"]
    today_tr = max(day_bar["h"] - day_bar["l"], abs(day_bar["h"] - prev_c), abs(day_bar["l"] - prev_c))
    if a1d <= 0:
        return None
    atr_pct = (today_tr / a1d) * 100.0
    atr_txt = f"{int(round(atr_pct))}% ({fmt_atr_num(today_tr)}/{fmt_atr_num(a1d)})"
    hc = [x["c"] for x in c1h]
    hf, hs = calc_ema(hc, 9)[-1], calc_ema(hc, 21)[-1]
    a1h = calc_atr(c1h, 14)[-1]
    lb4 = c4h[-25:]
    hi4, lo4 = max(x["h"] for x in lb4), min(x["l"] for x in lb4)
    if hi4 <= lo4 or a1h <= 0:
        return None  # Мёртвый/плоский график — отсеиваем без подмены pos4=0.5!
    pos4 = (price - lo4) / (hi4 - lo4)
    b_slice = c1h[-7:-1]
    base1h = (max(x["h"] for x in b_slice) - min(x["l"] for x in b_slice)) <= (a1h * 1.65)
    return {"atrPct": atr_pct, "atr5d": a1d, "todayTr": today_tr, "atrTxt": atr_txt, "d1Up": df > ds, "d1Dn": df < ds, "h1Up": hf > hs, "h1Dn": hf < hs, "pos4": pos4, "base1h": base1h}


def analyze_break(direction: str, candles, max_dist_pct: float = 0.8, rr_mult: float = 2.0):
    if len(candles) < 40:
        return None
    a = calc_atr(candles, 14)[-1]
    if a <= 0:
        return None
    bar, prev = candles[-1], candles[-2]
    lb = candles[-37:-1]
    lvl = max(x["h"] for x in lb) if direction == "LONG" else min(x["l"] for x in lb)
    price = bar["c"]
    dist_pct = abs(price - lvl) / price * 100.0
    if direction == "LONG":
        broke = bar["c"] > lvl and prev["c"] <= lvl * 1.002
        near = (lvl >= bar["c"]) and ((lvl - bar["c"]) / bar["c"] <= max_dist_pct / 100.0)
    else:
        broke = bar["c"] < lvl and prev["c"] >= lvl * 0.998
        near = (bar["c"] >= lvl) and ((bar["c"] - lvl) / bar["c"] <= max_dist_pct / 100.0)
    if not (broke or near):
        return None
    last6 = candles[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    avg_b = sum(x["h"] - x["l"] for x in last6) / 6.0
    m_chop = (rng6 < a * 1.15) or (avg_b < a * 0.45)
    vols = [x["v"] for x in candles[-21:-1] if x["v"] > 0]
    avg_v = sum(vols) / len(vols) if vols else 0.0
    vol_r = (bar["v"] / avg_v) if (avg_v > 0 and bar["v"] > 0) else 0.0
    p_big = (bar["h"] - bar["l"]) >= a * 1.25
    b3 = candles[-4:-1]
    p_podzh = (b3[0]["l"] <= b3[1]["l"] <= b3[2]["l"]) if direction == "LONG" else (b3[0]["h"] >= b3[1]["h"] >= b3[2]["h"])
    pa_brk = (abs(bar["c"] - bar["o"]) >= (bar["h"] - bar["l"]) * 0.55) if (bar["h"] > bar["l"]) else False
    stop_p = (min(bar["l"], prev["l"]) - 0.15 * a) if direction == "LONG" else (max(bar["h"], prev["h"]) + 0.15 * a)
    stop_pct = abs(price - stop_p) / price * 100.0
    tp_p = (price + rr_mult * (price - stop_p)) if direction == "LONG" else (price - rr_mult * (stop_p - price))
    return {
        "lvl": lvl, "price": price, "stopP": stop_p, "tpP": tp_p, "distPct": round(dist_pct, 2),
        "status": "ВХОД (Пробой)" if broke else "ГОТОВ К ПРОБОЮ",
        "rank": 1 if broke else 2, "mChop": m_chop, "volRatio": vol_r,
        "pBigBars": p_big, "pPodzh": p_podzh, "paBrk": pa_brk, "stopPct": stop_pct
    }


def analyze_lp(direction: str, candles, rr_mult: float = 2.0):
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
    m_chop = (max(x["h"] for x in last6) - min(x["l"] for x in last6)) < a * 1.1
    vols = [x["v"] for x in candles[-21:-1] if x["v"] > 0]
    avg_v = sum(vols) / len(vols) if vols else 0.0
    vol_r = (bar["v"] / avg_v) if (avg_v > 0 and bar["v"] > 0) else 0.0
    m_sharp = (prev["h"] - prev["l"]) > a * 1.9
    b3 = candles[-4:-1]
    p_bez = all(x["c"] < x["o"] for x in b3) if direction == "LONG" else all(x["c"] > x["o"] for x in b3)
    rng_b = bar["h"] - bar["l"]
    if rng_b > 0:
        wick_r = ((min(bar["o"], bar["c"]) - bar["l"]) / rng_b) if direction == "LONG" else ((bar["h"] - max(bar["o"], bar["c"])) / rng_b)
    else:
        wick_r = 0.0
    stop_pct = abs(price - stop_p) / price * 100.0
    tp_p = (price + rr_mult * (price - stop_p)) if direction == "LONG" else (price - rr_mult * (stop_p - price))
    return {
        "lvl": lvl, "price": price, "stopP": stop_p, "tpP": tp_p, "distPct": round(abs(price - lvl) / price * 100.0, 2),
        "status": "ВХОД (ЛП / Отбой)", "rank": 1, "mChop": m_chop,
        "volRatio": vol_r, "mSharp": m_sharp, "pBez": p_bez, "stopPct": stop_pct, "wickRatio": round(wick_r, 3)
    }




def analyze_swing_break_4h(direction: str, candles, max_dist_pct: float = 0.8, rr_mult: float = 2.0):
    """Точная 1-в-1 копия бэктеста: пробой последнего подтверждённого 4H-свинга (k=3, Zero Lookahead)."""
    n = len(candles)
    if n < 30:
        return None
    a = calc_atr(candles, 14)[-1]
    if a <= 0:
        return None
    # Находим последний подтверждённый свинг (индекс p <= n-5, подтверждён 3 правыми закрытыми свечами до n-2)
    sw_lvl = None
    for p in range(n - 5, 3, -1):
        if direction == "LONG":
            if candles[p]["h"] == max(candles[j]["h"] for j in range(p - 3, p + 4)):
                sw_lvl = candles[p]["h"]
                break
        else:
            if candles[p]["l"] == min(candles[j]["l"] for j in range(p - 3, p + 4)):
                sw_lvl = candles[p]["l"]
                break
    if sw_lvl is None:
        return None
    bar, prev = candles[-1], candles[-2]
    price = bar["c"]
    dist_pct = abs(price - sw_lvl) / price * 100.0
    if direction == "LONG":
        broke = bar["c"] > sw_lvl and prev["c"] <= sw_lvl * 1.002
        near = (sw_lvl >= bar["c"]) and ((sw_lvl - bar["c"]) / bar["c"] <= max_dist_pct / 100.0)
        stop_p = min(bar["l"], prev["l"])
    else:
        broke = bar["c"] < sw_lvl and prev["c"] >= sw_lvl * 0.998
        near = (bar["c"] >= sw_lvl) and ((bar["c"] - sw_lvl) / bar["c"] <= max_dist_pct / 100.0)
        stop_p = max(bar["h"], prev["h"])
    if not (broke or near):
        return None
    last6 = candles[-6:]
    rng6 = max(x["h"] for x in last6) - min(x["l"] for x in last6)
    sum6 = sum(x["h"] - x["l"] for x in last6)
    m_chop = (rng6 > 0 and (sum6 / rng6) >= 3.2)
    stop_pct = abs(price - stop_p) / price * 100.0
    tp_p = (price + rr_mult * (price - stop_p)) if direction == "LONG" else (price - rr_mult * (stop_p - price))
    return {
        "lvl": sw_lvl, "price": price, "stopP": stop_p, "tpP": tp_p, "distPct": round(dist_pct, 2),
        "status": "ВХОД (4H Свинг-пробой)" if broke else "ГОТОВ К 4H ПРОБОЮ",
        "rank": 1 if broke else 2, "mChop": m_chop, "stopPct": stop_pct
    }


def analyze_luxalgo_smc_4h(candles, swing_len: int = 35, int_len: int = 5):
    """Точная Zero-Lookahead реализация LuxAlgo Smart Money Concepts на закрытых 4H-свечах.
    Возвращает словарь с активными на последнем закрытом баре сигналами:
    - long_int_bos: Internal Bullish BOS по Swing Trend UP
    - short_ob_retest: Ретест немитигированного Bearish Internal OB по Swing Trend DOWN
    - short_int_choch: Internal Bearish CHoCH по Swing Trend DOWN
    """
    n = len(candles)
    if n < swing_len + 15:
        return None
    h = [x["h"] for x in candles]
    l = [x["l"] for x in candles]
    c = [x["c"] for x in candles]
    a14 = calc_atr(candles, 14)
    a_vol = calc_atr(candles, min(100, max(20, n // 2)))
    if not a14 or a14[-1] <= 0:
        return None

    p_high = [l[i] if (h[i] - l[i]) >= 2.0 * a_vol[i] else h[i] for i in range(n)]
    p_low  = [h[i] if (h[i] - l[i]) >= 2.0 * a_vol[i] else l[i] for i in range(n)]

    sw_leg = 0
    in_leg = 0
    sw_hi = None; sw_hi_cr = False
    sw_lo = None; sw_lo_cr = False
    in_hi = None; in_hi_idx = 0; in_hi_cr = False
    in_lo = None; in_lo_idx = 0; in_lo_cr = False
    sw_bias = 0
    in_bias = 0
    int_obs = []

    res = {"swBias": 0, "longIntBos": None, "shortObRetest": None, "shortIntChoch": None}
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

        prev_in = in_leg
        if h[i - int_len] > max(h[i - int_len + 1:i + 1]):
            in_leg = 0
        elif l[i - int_len] < min(l[i - int_len + 1:i + 1]):
            in_leg = 1
        if in_leg != prev_in:
            if in_leg == 1:
                in_lo = l[i - int_len]; in_lo_idx = i - int_len; in_lo_cr = False
            else:
                in_hi = h[i - int_len]; in_hi_idx = i - int_len; in_hi_cr = False

        is_last = (i == n - 1)
        if in_hi is not None and (not in_hi_cr) and c[i - 1] <= in_hi and c[i] > in_hi:
            tag = "CHOCH" if in_bias == -1 else "BOS"
            in_hi_cr = True
            in_bias = 1
            slc = p_low[in_hi_idx:i]
            if slc:
                ob_i = in_hi_idx + slc.index(min(slc))
                int_obs.insert(0, {"hi": p_high[ob_i], "lo": p_low[ob_i], "bias": 1, "idx": ob_i})
                if len(int_obs) > 10:
                    int_obs.pop()
            if is_last and tag == "BOS" and sw_bias == 1:
                stp = min(l[i], l[i - 1])
                sp = (c[i] - stp) / c[i] * 100.0 if c[i] > stp else 0.0
                if 0.8 <= sp <= 5.0:
                    res["longIntBos"] = {"price": c[i], "lvl": in_hi, "stopP": stp, "stopPct": sp}

        if in_lo is not None and (not in_lo_cr) and c[i - 1] >= in_lo and c[i] < in_lo:
            tag = "CHOCH" if in_bias == 1 else "BOS"
            in_lo_cr = True
            in_bias = -1
            slc = p_high[in_lo_idx:i]
            if slc:
                ob_i = in_lo_idx + slc.index(max(slc))
                int_obs.insert(0, {"hi": p_high[ob_i], "lo": p_low[ob_i], "bias": -1, "idx": ob_i})
                if len(int_obs) > 10:
                    int_obs.pop()
            if is_last and tag == "CHOCH" and sw_bias == -1:
                stp = max(h[i], h[i - 1])
                sp = (stp - c[i]) / c[i] * 100.0 if stp > c[i] else 0.0
                if 0.8 <= sp <= 5.0:
                    res["shortIntChoch"] = {"price": c[i], "lvl": in_lo, "stopP": stp, "stopPct": sp}

        if sw_hi is not None and (not sw_hi_cr) and c[i - 1] <= sw_hi and c[i] > sw_hi:
            sw_hi_cr = True; sw_bias = 1
        if sw_lo is not None and (not sw_lo_cr) and c[i - 1] >= sw_lo and c[i] < sw_lo:
            sw_lo_cr = True; sw_bias = -1

        new_obs = []
        for ob in int_obs:
            if ob["bias"] == 1:
                if l[i] < ob["lo"]:
                    continue
                if l[i] <= ob["hi"] and c[i] > ob["lo"] and (i - ob["idx"]) >= 2:
                    continue
            else:
                if h[i] > ob["hi"]:
                    continue
                if h[i] >= ob["lo"] and c[i] < ob["hi"] and (i - ob["idx"]) >= 2:
                    if is_last and sw_bias == -1 and res["shortObRetest"] is None:
                        stp = ob["hi"] + 0.1 * a14[i]
                        sp = (stp - c[i]) / c[i] * 100.0 if stp > c[i] else 0.0
                        if 0.8 <= sp <= 5.0:
                            res["shortObRetest"] = {"price": c[i], "lvl": ob["lo"], "stopP": stp, "stopPct": sp}
                    continue
            new_obs.append(ob)
        int_obs = new_obs
    res["swBias"] = sw_bias
    return res


def fetch_ext_24h_volumes():
    """Параллельный 24ч объём в USD по всем фьючерсам OKX и Gate.io (возвращает (dict, both_ok))."""
    ext = {}
    j_okx = get_json("https://www.okx.com/api/v5/market/tickers?instType=SWAP", 10)
    okx_ok = bool(j_okx and isinstance(j_okx.get("data"), list) and len(j_okx["data"]) > 50)
    if okx_ok:
        for x in j_okx["data"]:
            inst = str(x.get("instId") or "")
            if inst.endswith("-USDT-SWAP"):
                sym = inst.replace("-USDT-SWAP", "USDT")
                try:
                    v_usd = float(x.get("volCcy24h") or 0) * float(x.get("last") or 0)
                    if v_usd > 0:
                        ext[sym] = ext.get(sym, 0.0) + v_usd
                except Exception:
                    pass
    j_gate = get_json("https://api.gateio.ws/api/v4/futures/usdt/tickers", 10)
    gate_ok = bool(isinstance(j_gate, list) and len(j_gate) > 50)
    if gate_ok:
        for x in j_gate:
            con = str(x.get("contract") or "")
            if con.endswith("_USDT"):
                sym = con.replace("_USDT", "USDT")
                try:
                    v_usd = float(x.get("volume_24h_quote") or x.get("volume_24h_settle") or 0)
                    if v_usd > 0:
                        ext[sym] = ext.get(sym, 0.0) + v_usd
                except Exception:
                    pass
    return ext, (okx_ok and gate_ok)


def _parse_okx_candles(j):
    if not j or not isinstance(j.get("data"), list):
        return []
    out = []
    for r in reversed(j["data"]):
        try:
            if len(r) >= 9 and str(r[8]) != "1":
                continue
            out.append({"o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4]), "v": float(r[7] if len(r) > 7 else r[5])})
        except Exception:
            pass
    return out


def _parse_gate_candles(arr, iv_sec: int = 3600):
    if not isinstance(arr, list):
        return []
    out = []
    now_sec = int(time.time())
    for d in arr:
        try:
            t = int(d.get("t", 0))
            if t + iv_sec > now_sec:  # Строго только 100% закрытые свечи Gate.io!
                continue
            out.append({"o": float(d["o"]), "h": float(d["h"]), "l": float(d["l"]), "c": float(d["c"]), "v": float(d.get("sum") or d.get("v") or 0)})
        except Exception:
            pass
    return out


def _calc_vol_ratio(candles):
    if len(candles) < 10:
        return None
    vols = [x["v"] for x in candles[-15:-1] if x["v"] > 0]
    if not vols:
        return None
    avg_v = sum(vols) / len(vols)
    return round(candles[-1]["v"] / avg_v, 2) if avg_v > 0 else None


_OI_CACHE_LOCK = threading.Lock()
_OI_CACHE = {}
_EXT_VOL_KNOWN = set()


def fetch_agg_oi_cvd(sym: str, tf_label: str, min_oi_chg: float = 0.25, fallback_p_up: bool = None, bitunix_cvd: str = "FLAT"):
    """Честный агрегированный OI (в контрактах на OKX+Gate, без искажения ценой), CVD и объём свечи по 3 биржам."""
    if _EXT_VOL_KNOWN and (sym not in _EXT_VOL_KNOWN):
        return None
    ckey = (sym, tf_label)
    with _OI_CACHE_LOCK:
        if ckey in _OI_CACHE:
            return _OI_CACHE[ckey]
    base = sym[:-4]
    okx_inst, gate_con = f"{base}-USDT-SWAP", f"{base}_USDT"
    okx_per = "15m" if tf_label == "15M" else ("4H" if tf_label == "4H" else "1H")
    gate_iv = "15m" if tf_label == "15M" else ("4h" if tf_label == "4H" else "1h")

    j_okx_oi = get_json(f"https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId={okx_inst}&period={okx_per}&limit=8", 6)
    j_gate_oi = get_json(f"https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract={gate_con}&interval={gate_iv}&limit=8", 6)
    j_okx_c = get_json(f"https://www.okx.com/api/v5/market/candles?instId={okx_inst}&bar={okx_per}&limit=20", 6)
    j_gate_c = get_json(f"https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract={gate_con}&interval={gate_iv}&limit=20", 6)

    oi_chgs, oi1_chgs, srcs = [], [], []
    if j_okx_oi and isinstance(j_okx_oi.get("data"), list) and len(j_okx_oi["data"]) >= 4:
        arr = list(reversed(j_okx_oi["data"]))
        v0, v_prev, v1 = float(arr[-4][1]), float(arr[-2][1]), float(arr[-1][1])  # Чистый OI в контрактах
        if v0 > 0:
            oi_chgs.append((v1 - v0) / v0 * 100.0)
            srcs.append("OKX")
        if v_prev > 0:
            oi1_chgs.append((v1 - v_prev) / v_prev * 100.0)
    if isinstance(j_gate_oi, list) and len(j_gate_oi) >= 4:
        # СТРОГО чистый OI в контрактах (open_interest), без подмены на open_interest_usd!
        v0 = float(j_gate_oi[-4].get("open_interest") or 0)
        v_prev = float(j_gate_oi[-2].get("open_interest") or 0)
        v1 = float(j_gate_oi[-1].get("open_interest") or 0)
        if v0 > 0:
            oi_chgs.append((v1 - v0) / v0 * 100.0)
            srcs.append("Gate")
        if v_prev > 0:
            oi1_chgs.append((v1 - v_prev) / v_prev * 100.0)
    if not oi_chgs:
        with _OI_CACHE_LOCK:
            _OI_CACHE[ckey] = None
        return None

    k_okx = _parse_okx_candles(j_okx_c)
    gate_iv_sec = 900 if tf_label == "15M" else (14400 if tf_label == "4H" else 3600)
    k_gate = _parse_gate_candles(j_gate_c, gate_iv_sec)

    # Направление цены по OKX + Gate + Bitunix (устраняет баг залипания p_up=True для монет только на Gate!)
    p_votes = []
    for kc in (k_okx, k_gate):
        if len(kc) >= 4:
            p_votes.append(1 if kc[-1]["c"] >= kc[-4]["c"] else -1)
    if p_votes:
        p_up = sum(p_votes) >= 0
    elif fallback_p_up is not None:
        p_up = bool(fallback_p_up)
    else:
        return None  # Нет реальных свечей для направления цены — не угадываем!

    # Параллельный CVD и всплеск объёма свечи (Bitunix + OKX + Gate)
    cvd_votes = []
    if bitunix_cvd in ("UP", "DOWN"):
        cvd_votes.append(1 if bitunix_cvd == "UP" else -1)
    ext_vrs = []
    for kc in (k_okx, k_gate):
        if len(kc) >= 15:
            cd = analyze_cvd(kc)["dir"]
            if cd in ("UP", "DOWN"):
                cvd_votes.append(1 if cd == "UP" else -1)
        vr = _calc_vol_ratio(kc)
        if vr is not None:
            ext_vrs.append(vr)
    agg_cvd = "UP" if sum(cvd_votes) > 0 else ("DOWN" if sum(cvd_votes) < 0 else "FLAT")
    ext_vol_r = round(sum(ext_vrs) / len(ext_vrs), 2) if ext_vrs else None

    oi_chg = round(sum(oi_chgs) / len(oi_chgs), 2)
    oi_dir = "UP" if oi_chg > min_oi_chg else ("DOWN" if oi_chg < -min_oi_chg else "FLAT")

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

    oi1_chg = round(sum(oi1_chgs) / len(oi1_chgs), 2) if oi1_chgs else 0.0
    res_oi = {
        "oiChg": oi_chg, "oi1Chg": oi1_chg, "regime": regime, "src": "+".join(srcs),
        "aggCvd": agg_cvd, "extVolR": ext_vol_r
    }
    with _OI_CACHE_LOCK:
        _OI_CACHE[ckey] = res_oi
    return res_oi


def main():
    t0 = time.time()
    cfg = load_sheet_config()
    min_vol_c = float(cfg.get("minVolCrypto", 0))
    min_vol_t = float(cfg.get("minVolTradfi", 0))
    min_vol_1h = max(0.0, float(cfg.get("minVol1h", 10000)))
    min_stop = float(cfg.get("minStopPct", 0.8))
    max_stop = float(cfg.get("maxStopPct", 4.5))
    min_atr = float(cfg.get("minAtrPct", 40.0))
    max_atr = float(cfg.get("maxAtrPct", 100.0))
    rr_mult = max(1.5, min(5.0, float(cfg.get("rrMult", 2.0))))
    strict_oi_l = bool(cfg.get("strictOiLong", True))
    strict_oi_s = bool(cfg.get("strictOiShort", True))
    strict_btc = bool(cfg.get("strictBtcLeader", True))
    veto_hours = bool(cfg.get("vetoToxicHours", False))
    veto_tf_wknd = bool(cfg.get("vetoTradfiWeekend", True))
    btc_15m = bool(cfg.get("btcInclude15m", False))
    max_dist = float(cfg.get("maxDistPct", 0.8))
    atr_lo = float(cfg.get("atrLowMult", 0.5))
    atr_hi = float(cfg.get("atrHighMult", 2.0))
    min_oi_chg = float(cfg.get("minOiChgPct", 0.25))
    req_cvd_slp = bool(cfg.get("requireCvdShortLp", True))
    show_b = bool(cfg.get("showGradeB", False))
    req_nobase_slp = bool(cfg.get("requireNoBaseShortLp", True))

    now_utc = datetime.now(timezone.utc)
    h_utc = now_utc.hour
    is_weekend = now_utc.weekday() >= 5
    is_toxic = veto_hours and (17 <= h_utc <= 23)
    sess_name = (
        "Азия (03:00–10:00 МСК)" if h_utc < 7 else
        "Лондон (10:00–16:00 МСК)" if h_utc < 13 else
        "NY Open (16:00–20:00 МСК)" if h_utc < 17 else
        "NY Вечер (20:00–00:00 МСК)" if h_utc < 21 else
        "Ночь (00:00–03:00 МСК)"
    )

    tj = get_json(f"{BASE}/api/v1/futures/market/tickers", 12)
    if not tj or not isinstance(tj.get("data"), list):
        print("ERROR: Bitunix tickers unavailable")
        sys.exit(1)
    tp_j = get_json(f"{BASE}/api/v1/futures/market/trading_pairs", 12)

    qv_map = {}
    for x in tj["data"]:
        s = str(x.get("symbol") or "")
        if s.endswith("USDT") and (not s.startswith("TEST")):
            qv_map[s] = float(x.get("quoteVol") or 0)
    if tp_j and isinstance(tp_j.get("data"), list):
        for x in tp_j["data"]:
            s = str(x.get("symbol") or "")
            if s.endswith("USDT") and (not s.startswith("TEST")) and s not in qv_map:
                qv_map[s] = 0.0

    cryptos_all, tradfis_all, stocks_all = [], [], []
    for s, qv in qv_map.items():
        if is_tradfi(s):
            if is_etf_comm(s):
                tradfis_all.append({"sym": s, "qv": qv})
            else:
                stocks_all.append({"sym": s, "qv": qv})
        else:
            cryptos_all.append({"sym": s, "qv": qv})

    ext_vol24, ext_both_ok = fetch_ext_24h_volumes()
    _EXT_VOL_KNOWN.clear()
    if ext_both_ok:
        _EXT_VOL_KNOWN.update(ext_vol24.keys())
    _OI_CACHE.clear()
    for p in cryptos_all:
        p["extQv"] = ext_vol24.get(p["sym"], 0.0)
    cryptos_all.sort(key=lambda x: x["qv"], reverse=True)
    tradfis_all.sort(key=lambda x: x["qv"], reverse=True)
    stocks_all.sort(key=lambda x: x["qv"], reverse=True)
    cryptos = [p for p in cryptos_all if p["qv"] >= min_vol_c] if min_vol_c > 0 else cryptos_all
    tradfis = [p for p in tradfis_all if p["qv"] >= min_vol_t] if min_vol_t > 0 else tradfis_all
    stocks = [p for p in stocks_all if p["qv"] >= min_vol_t] if min_vol_t > 0 else stocks_all

    btc_1d = fetch_klines("BTCUSDT", "1d", 35)
    btc_4h = fetch_klines("BTCUSDT", "4h", 120)
    btc_1h = fetch_klines("BTCUSDT", "1h", 60)
    btc_15 = fetch_klines("BTCUSDT", "15m", 55) if btc_15m else []
    spy_1d = fetch_klines("SPYUSDT", "1d", 35)
    spy_1h = fetch_klines("SPYUSDT", "1h", 60) or fetch_klines("QQQUSDT", "1h", 60)
    spy_4h = fetch_klines("SPYUSDT", "4h", 60) or fetch_klines("QQQUSDT", "4h", 60)
    qqq_1h = fetch_klines("QQQUSDT", "1h", 60)
    qqq_4h = fetch_klines("QQQUSDT", "4h", 60)

    btc1h, btc4h = trend_from_klines(btc_1h, 9, 21), trend_from_klines(btc_4h, 20, 50)
    spy1h, spy4h = trend_from_klines(spy_1h, 9, 21), trend_from_klines(spy_4h, 20, 50)
    qqq1h, qqq4h = trend_from_klines(qqq_1h, 9, 21), trend_from_klines(qqq_4h, 20, 50)
    spy_ctx = (get_context(spy_1h[-1]["c"], spy_1d, spy_4h, spy_1h, atr_lo, atr_hi, is_tradfi=True) if (spy_1d and spy_4h and spy_1h) else None) or {"atrTxt": "Н/Д"}
    btc_agg = fetch_agg_oi_cvd("BTCUSDT", "1H", min_oi_chg, fallback_p_up=(btc_1h[-1]["c"] >= btc_1h[-4]["c"]) if len(btc_1h) >= 4 else None, bitunix_cvd=analyze_cvd(btc_1h)["dir"] if len(btc_1h) >= 15 else "FLAT")
    btc_agg_4h = fetch_agg_oi_cvd("BTCUSDT", "4H", min_oi_chg, fallback_p_up=(btc_4h[-1]["c"] >= btc_4h[-4]["c"]) if len(btc_4h) >= 4 else None, bitunix_cvd=analyze_cvd(btc_4h)["dir"] if len(btc_4h) >= 15 else "FLAT")
    btc_ctx = (get_context(btc_1h[-1]["c"], btc_1d, btc_4h, btc_1h, atr_lo, atr_hi) if (btc_1d and btc_4h and btc_1h) else None) or {"atrPct": -1, "atrTxt": "Н/Д"}
    btc_qv = next((x["qv"] for x in cryptos_all if x["sym"] == "BTCUSDT"), 0.0)

    live = {"BTC": [], "CL": [], "CS": [], "TL": [], "TS": [], "SL": [], "SS": []}
    btc_v1h_val = calc_vol_1h_val(btc_15, btc_1h)
    btc_v1h_tag = f"Объём 1ч:{fmt_vol_usd(btc_v1h_val)}" if btc_v1h_val > 0 else ""

    btc_min_stop = min_stop
    if (not is_toxic) and btc_1d and btc_4h and btc_1h and 0 <= btc_ctx["atrPct"] <= max_atr:
        btc_oi_use = btc_agg_4h or btc_agg
        oi_reg = btc_oi_use["regime"] if btc_oi_use else "NONE"
        oi_tag = f"({btc_oi_use['src']} {btc_oi_use['oiChg']:+.2f}%)" if btc_oi_use else ""
        # v20.2 аудит: 1H BTC PRO отключён (WR 16.7%, SL 66.7%, PF 0.39); оставлено чистое 4H-ядро (6W/0L, +11.4R!)
        tfs_btc = [("4H", btc_4h)] + ([("15M", btc_15)] if btc_15m else [])
        for tf_name, c_e in tfs_btc:
            if len(c_e) < 40:
                continue
            cvd = analyze_cvd(c_e)
            brk = analyze_swing_break_4h("SHORT", c_e, max_dist, rr_mult) if tf_name == "4H" else analyze_break("SHORT", c_e, max_dist, rr_mult)
            if brk and not brk["mChop"] and btc_ctx["d1Dn"] and oi_reg != "LONG_LIQ":
                if (btc_ctx["base1h"] or brk["stopPct"] > 1.5) and btc_min_stop <= brk["stopPct"] <= max_stop:
                    be_b = round_price(brk["price"] - 1.2 * (brk["stopP"] - brk["price"]))
                    pl = [f"Вход: Рынок | БУ +1.2R: {be_b}", "1D↓", f"Fib4H:{int(btc_ctx['pos4']*100)}%", f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{brk['stopPct']:.1f}%"] + ([btc_v1h_tag] if btc_v1h_tag else [])
                    if oi_reg == "NEW_SHORTS":
                        pl.insert(0, f"\U0001f525 BTC OI: NEW_SHORTS {oi_tag}")
                    live["BTC"].append({
                        "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": tf_name, "mode": "ПРОБОЙ",
                        "status": brk["status"], "rank": brk["rank"], "oiBoost": oi_reg == "NEW_SHORTS",
                        "price": round_price(brk["price"]), "lvl": round_price(brk["lvl"]), "stopP": round_price(brk["stopP"]), "tpP": round_price(brk["tpP"]), "stopPct": round(brk["stopPct"], 2),
                        "distPct": brk["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                    })
            if btc_ctx["d1Up"]:
                brk_l = analyze_swing_break_4h("LONG", c_e, max_dist, rr_mult) if tf_name == "4H" else analyze_break("LONG", c_e, max_dist, rr_mult)
                if brk_l and not brk_l["mChop"] and oi_reg == "NEW_LONGS" and btc_min_stop <= brk_l["stopPct"] <= max_stop:
                    be_bl = round_price(brk_l["price"] + 1.2 * (brk_l["price"] - brk_l["stopP"]))
                    pl = [f"\U0001f525 BTC LONG 1D↑ {oi_tag}", f"Вход: Рынок | БУ +1.2R: {be_bl}", f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{brk_l['stopPct']:.1f}%"]
                    live["BTC"].append({
                        "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": tf_name, "mode": "ПРОБОЙ",
                        "status": brk_l["status"] + " (LONG)", "rank": brk_l["rank"], "oiBoost": True,
                        "price": round_price(brk_l["price"]), "lvl": round_price(brk_l["lvl"]), "stopP": round_price(brk_l["stopP"]), "tpP": round_price(brk_l["tpP"]), "stopPct": round(brk_l["stopPct"], 2),
                        "distPct": brk_l["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                    })
            lp = analyze_lp("SHORT", c_e, rr_mult)
            if lp and not lp["mChop"] and btc_ctx["pos4"] >= 0.382 and cvd["haDir"] == "UP" and btc_min_stop <= lp["stopPct"] <= 2.5:
                be_lp = round_price(lp["price"] - 1.2 * (lp["stopP"] - lp["price"]))
                pl = [f"Вход: Рынок | БУ +1.2R: {be_lp}", "HA CDV↑", f"Fib4H:{int(btc_ctx['pos4']*100)}%", f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{lp['stopPct']:.1f}%"] + ([btc_v1h_tag] if btc_v1h_tag else [])
                live["BTC"].append({
                    "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": tf_name, "mode": "ЛП / ОТБОЙ",
                    "status": lp["status"], "rank": lp["rank"], "oiBoost": False,
                    "price": round_price(lp["price"]), "lvl": round_price(lp["lvl"]), "stopP": round_price(lp["stopP"]), "tpP": round_price(lp["tpP"]), "stopPct": round(lp["stopPct"], 2),
                    "distPct": lp["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                })
            if not (17 <= h_utc < 21):
                lp_l = analyze_lp("LONG", c_e, rr_mult)
                if lp_l and not lp_l["mChop"] and cvd["haDir"] == "UP" and oi_reg not in ("NEW_SHORTS", "LONG_LIQ") and btc_min_stop <= lp_l["stopPct"] <= 2.5:
                    be_lpl = round_price(lp_l["price"] + 1.2 * (lp_l["price"] - lp_l["stopP"]))
                    pl = [f"Вход: Рынок | БУ +1.2R: {be_lpl}", "HA CDV↑", f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{lp_l['stopPct']:.1f}%"] + ([btc_v1h_tag] if btc_v1h_tag else [])
                    live["BTC"].append({
                        "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": tf_name, "mode": "ЛП / ОТБОЙ",
                        "status": lp_l["status"] + " (LONG)", "rank": lp_l["rank"], "oiBoost": oi_reg == "NEW_LONGS",
                        "price": round_price(lp_l["price"]), "lvl": round_price(lp_l["lvl"]), "stopP": round_price(lp_l["stopP"]), "tpP": round_price(lp_l["tpP"]), "stopPct": round(lp_l["stopPct"], 2),
                        "distPct": lp_l["distPct"], "pluses": ", ".join(pl), "minuses": "Чисто"
                    })

    MAX_SCAN_SEC = 250.0

    def scan_crypto_one(p):
        if is_toxic:
            return "toxic", None, None
        if (time.time() - t0) >= MAX_SCAN_SEC:
            return "budget", None, None
        sym, qv = p["sym"], p["qv"]
        c4h_full, c4h_forming = fetch_klines(sym, "4h", 200, return_forming=True)
        if not c4h_full:
            return "api_drop", None, None
        if len(c4h_full) < 40:
            return "short_hist", None, None
        c1d = resample_1d_from_4h(c4h_full, forming_bar=c4h_forming)
        c4h = c4h_full[-120:]
        if len(c1d) < 25:
            return "short_hist", None, None
        ctx4 = get_context_4h1d(c1d, c4h, atr_lo, atr_hi)
        if not ctx4:
            return "no_ctx", None, None
        if ctx4["atrPct"] > max(max_atr, 120.0):
            _bump_stat("saved_1h")
            return "ok", None, None

        atr_in_range = (min_atr <= ctx4["atrPct"] <= max_atr)
        btc_ok_l = (btc1h == "UP") or (not strict_btc)
        btc_ok_s = (btc1h == "DOWN") or (not strict_btc)
        utc_hr = datetime.now(timezone.utc).hour
        cl_sig, cs_sig = None, None
        c1h, c15 = None, None

        # Сначала проверяем все 1H/15M триггеры, только если предварительные 1D+4H условия допускают вход (экономия ~400 запросов Bitunix!)
        need_1h_l_brk = atr_in_range and btc_ok_l and (0.34 <= ctx4["pos4"] <= 0.66)
        need_1h_l_lp = ctx4["d1Up"] and (ctx4["atrPct"] <= max_atr)
        need_15m_s_brk = atr_in_range and btc_ok_s and ctx4["d1Dn"] and (ctx4["pos4"] >= 0.45)
        need_1h_s_lp = ctx4["d1Dn"] and (ctx4["pos4"] >= 0.70) and (48.0 <= ctx4["atrPct"] <= 72.0)

        ctx = ctx4
        if need_1h_l_brk or need_1h_l_lp or need_15m_s_brk or need_1h_s_lp:
            c1h = fetch_klines(sym, "1h", 60)
            if not c1h:
                return "api_drop", None, None
            if len(c1h) < 45:
                return "short_hist", None, None
            ctx_full = get_context(c1h[-1]["c"], c1d, c4h, c1h, atr_lo, atr_hi)
            if not ctx_full:
                return "no_ctx", None, None
            ctx = ctx_full
            atr_in_range = (min_atr <= ctx["atrPct"] <= max_atr)
        else:
            _bump_stat("saved_1h")

        # 1A: КРИПТО LONG 1H ПРОБОЙ
        if c1h is not None and atr_in_range and btc_ok_l and (not ctx["base1h"]) and 0.382 <= ctx["pos4"] <= 0.618:
            pa = analyze_break("LONG", c1h, max_dist, rr_mult)
            cvd_l = analyze_cvd(c1h)
            if pa and not pa["mChop"] and pa["pBigBars"] and pa["volRatio"] >= 1.2 and cvd_l["dir"] == "UP" and min_stop <= pa["stopPct"] <= max_stop:
                p_up_1h = c1h[-1]["c"] >= c1h[-4]["c"]
                agg = fetch_agg_oi_cvd(sym, "1H", min_oi_chg, fallback_p_up=p_up_1h, bitunix_cvd=cvd_l["dir"])
                ext_vr_ok = (agg is None) or (agg.get("extVolR") is None) or (agg["extVolR"] >= 0.85)
                has_oi = bool(agg and agg["regime"] == "NEW_LONGS" and agg["aggCvd"] != "DOWN" and ext_vr_ok)
                ext_v_s = f" | ExtVol:{agg['extVolR']}x" if (agg and agg.get("extVolR") is not None) else ""
                if has_oi or (not strict_oi_l):  # v20.2: ранг B без OI в LONG отключён (SL 71%, -14.1R!)
                    tag = f"\U0001f525 AGG OI: NEW_LONGS ({agg['src']} {agg['oiChg']:+.2f}%{ext_v_s}), " if has_oi else "Без OI (на заметку), "
                    cl_sig = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ",
                        "status": pa["status"] if has_oi else (pa["status"] + " (Нет OI)"),
                        "rank": pa["rank"] if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                        "price": round_price(pa["price"]), "lvl": round_price(pa["lvl"]), "stopP": round_price(pa["stopP"]), "tpP": round_price(pa["tpP"]), "stopPct": round(pa["stopPct"], 2),
                        "distPct": pa["distPct"],
                        "pluses": f"{tag}CVD↑, Об≥1.2x, БЕЗ 1H базы, Fib4H:{int(ctx['pos4']*100)}%, ATR:{ctx['atrTxt']}, Стоп:{pa['stopPct']:.1f}%",
                        "minuses": "Чисто" if has_oi else "Нет AGG OI NEW_LONGS"
                    }

        # 1B-NEW (v19.5, 7.5/10): КРИПТО LONG 1H ЛП (1D↑ + Глубокий хвост >=45% + Рынок -> WR 47.8%, Blind PF 3.62, DD 2.1R!)
        if c1h is not None and cl_sig is None and ctx["d1Up"] and ctx["atrPct"] <= max_atr:
            lp_1hl = analyze_lp("LONG", c1h, rr_mult)
            if lp_1hl and (not lp_1hl["mChop"]) and lp_1hl["wickRatio"] >= 0.45 and min_stop <= lp_1hl["stopPct"] <= max_stop:
                agg = fetch_agg_oi_cvd(sym, "1H", min_oi_chg, fallback_p_up=(c1h[-1]["c"] >= c1h[-4]["c"]), bitunix_cvd=analyze_cvd(c1h)["dir"])
                has_oi = bool(agg and agg["regime"] in ("NEW_LONGS", "SHORT_SQUEEZE"))
                be_p = round_price(lp_1hl["price"] + 1.2 * (lp_1hl["price"] - lp_1hl["stopP"]))
                tp_1hl = lp_1hl["price"] + rr_mult * (lp_1hl["price"] - lp_1hl["stopP"])
                oi_s = f"AGG OI: {agg['regime']} ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else ""
                cl_sig = {
                    "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                    "status": "ВХОД: Рынок (Хвост≥45%)",
                    "rank": 1, "oiBoost": True, "warnBg": False,
                    "price": round_price(lp_1hl["price"]), "lvl": round_price(lp_1hl["lvl"]),
                    "stopP": round_price(lp_1hl["stopP"]), "tpP": round_price(tp_1hl), "stopPct": round(lp_1hl["stopPct"], 2),
                    "distPct": lp_1hl["distPct"],
                    "pluses": f"\U0001f3c6 [ТОП-1 LONG ЛП] Вход: Рынок | БУ +1.2R: {be_p} | Хвост:{int(lp_1hl['wickRatio']*100)}%, 1D↑, {oi_s}ATR:{ctx['atrTxt']}, Стоп:{lp_1hl['stopPct']:.1f}%",
                    "minuses": "Чисто"
                }

        # 1C-SMC (v19.5 TOP-6): LuxAlgo 4H LONG Internal BOS (Swing↑ + OI:NEW_LONGS + БУ +1.2R -> PF 2.84, DD 3.1R!)
        smc4 = analyze_luxalgo_smc_4h(c4h, swing_len=35, int_len=5) if len(c4h) >= 50 else None
        if cl_sig is None and ctx["atrPct"] <= max_atr and (btc4h != "DOWN" or (not strict_btc)) and smc4 and smc4["longIntBos"] and min_stop <= smc4["longIntBos"]["stopPct"] <= max_stop:
            lb = smc4["longIntBos"]
            agg = fetch_agg_oi_cvd(sym, "4H", min_oi_chg, fallback_p_up=(c4h[-1]["c"] >= c4h[-4]["c"]), bitunix_cvd=analyze_cvd(c4h)["dir"])
            has_oi = bool(agg and agg["regime"] == "NEW_LONGS" and agg.get("oi1Chg", 0.0) > 0)
            if has_oi or (not strict_oi_l):  # v20.2: ранг B без OI в LONG отключён (OOS SL 92%!)
                tp_sl = lb["price"] + rr_mult * (lb["price"] - lb["stopP"])
                be_sl = round_price(lb["price"] + 1.2 * (lb["price"] - lb["stopP"]))
                oi_lbl = f"\U0001f3c6 [SMC 4H LONG BOS] OI:NEW_LONGS ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else "SMC 4H LONG BOS (без OI, ранг B), "
                cl_sig = {
                    "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ПРОБОЙ",
                    "status": "ВХОД: Рынок (SMC BOS)" if has_oi else "SMC BOS (Нет OI)",
                    "rank": 1 if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                    "price": round_price(lb["price"]), "lvl": round_price(lb["lvl"]),
                    "stopP": round_price(lb["stopP"]), "tpP": round_price(tp_sl), "stopPct": round(lb["stopPct"], 2),
                    "distPct": round(abs(lb["price"] - lb["lvl"]) / lb["price"] * 100.0, 2),
                    "pluses": f"{oi_lbl}Вход: Рынок | БУ +1.2R: {be_sl} | Swing↑, ATR:{ctx['atrTxt']}, Стоп:{lb['stopPct']:.1f}%",
                    "minuses": "Чисто" if has_oi else "Нет AGG OI NEW_LONGS"
                }

        # 2.0-NEW (v19.5, 9/10 ГЛАВНЫЙ ЛОКОМОТИВ): КРИПТО SHORT 4H ПРОБОЙ (BTC4H↓ + 1D↓ + OI:NEW_SHORTS >=+1.5% или Ловушка >=+1.0%+CVD↑ + Рынок + БУ +1.2R -> SL 28.7%, PF 3.28!)
        btc4_ok_s = (btc4h == "DOWN") or (not strict_btc)
        if cs_sig is None and btc4_ok_s and ctx["d1Dn"] and ctx["atrPct"] <= max_atr and len(c4h) >= 40:
            pa4s = analyze_swing_break_4h("SHORT", c4h, max_dist, rr_mult)
            if pa4s and (not pa4s["mChop"]) and max(min_stop, 1.5) <= pa4s["stopPct"] <= max_stop:
                p_up_4h = c4h[-1]["c"] >= c4h[-4]["c"]
                cvd4s = analyze_cvd(c4h)["dir"]
                agg = fetch_agg_oi_cvd(sym, "4H", min_oi_chg, fallback_p_up=p_up_4h, bitunix_cvd=cvd4s)
                oi_val = agg["oiChg"] if (agg and agg.get("oiChg") is not None) else 0.0
                oi1_val = agg.get("oi1Chg", 0.0) if agg else 0.0
                is_top_ns = bool(agg and agg["regime"] == "NEW_SHORTS" and oi_val >= 1.5 and oi1_val > 0)
                is_trap = bool(agg and agg["regime"] == "NEW_SHORTS" and oi_val >= 1.0 and oi1_val > 0 and cvd4s == "UP")
                has_elite = is_top_ns or is_trap
                if has_elite or (not strict_oi_s) or show_b:
                    tp_4s = pa4s["price"] - rr_mult * (pa4s["stopP"] - pa4s["price"])
                    be_4s = round_price(pa4s["price"] - 1.2 * (pa4s["stopP"] - pa4s["price"]))
                    if is_trap:
                        oi_lbl = f"\U0001f3c6 [ТОП-1 ЛОВУШКА] OI:NEW_SHORTS ({agg['src']} {oi_val:+.2f}%) + CVD↑, "
                    elif is_top_ns:
                        oi_lbl = f"\U0001f3c6 [ТОП-1 4H] OI:NEW_SHORTS ({agg['src']} {oi_val:+.2f}%), "
                    else:
                        oi_lbl = f"4H Пробой (слабый OI {oi_val:+.2f}%, ранг B), "
                    cs_sig = {
                        "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ПРОБОЙ",
                        "status": "ВХОД: Рынок (4H ТОП-1)" if has_elite else (pa4s["status"] + " (Слабый OI)"),
                        "rank": 1 if has_elite else 3, "oiBoost": has_elite, "warnBg": not has_elite,
                        "price": round_price(pa4s["price"]), "lvl": round_price(pa4s["lvl"]),
                        "stopP": round_price(pa4s["stopP"]), "tpP": round_price(tp_4s), "stopPct": round(pa4s["stopPct"], 2),
                        "distPct": pa4s["distPct"],
                        "pluses": f"{oi_lbl}Вход: Рынок | БУ +1.2R: {be_4s} | BTC4H↓, 1D↓, ATR:{ctx['atrTxt']}, Стоп:{pa4s['stopPct']:.1f}%",
                        "minuses": "Чисто" if has_elite else "OI NEW_SHORTS < +1.5%"
                    }

        # 2.1-SMC (v19.5 TOP-6, 9/10): LuxAlgo 4H SHORT OB Retest (Swing↓ + OI:NEW_SHORTS + HA CDV↓ + БУ +1.2R -> PF 3.40, OOS SL 8.3%!)
        if (cs_sig is None or not cs_sig.get("oiBoost")) and ctx["atrPct"] <= max_atr and smc4 and smc4["shortObRetest"] and min_stop <= smc4["shortObRetest"]["stopPct"] <= max_stop:
            ob = smc4["shortObRetest"]
            cvd_ob = analyze_cvd(c4h)
            agg = fetch_agg_oi_cvd(sym, "4H", min_oi_chg, fallback_p_up=(c4h[-1]["c"] >= c4h[-4]["c"]), bitunix_cvd=cvd_ob["dir"])
            has_oi = bool(agg and agg["regime"] == "NEW_SHORTS" and cvd_ob["haDir"] == "DOWN")
            if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                tp_ob = ob["price"] - rr_mult * (ob["stopP"] - ob["price"])
                be_ob = round_price(ob["price"] - 1.2 * (ob["stopP"] - ob["price"]))
                oi_lbl = f"\U0001f3c6 [SMC 4H OB RETEST] OI:NEW_SHORTS ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else "SMC 4H OB Retest (без OI, ранг B), "
                cs_sig = {
                    "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ЛП / ОТБОЙ",
                    "status": "ВХОД: Рынок (SMC OB)" if has_oi else "SMC OB (Нет OI)",
                    "rank": 1 if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                    "price": round_price(ob["price"]), "lvl": round_price(ob["lvl"]),
                    "stopP": round_price(ob["stopP"]), "tpP": round_price(tp_ob), "stopPct": round(ob["stopPct"], 2),
                    "distPct": round(abs(ob["price"] - ob["lvl"]) / ob["price"] * 100.0, 2),
                    "pluses": f"{oi_lbl}Вход: Рынок (откат OB) | БУ +1.2R: {be_ob} | Swing↓, ATR:{ctx['atrTxt']}, Стоп:{ob['stopPct']:.1f}%",
                    "minuses": "Чисто" if has_oi else "Нет AGG OI NEW_SHORTS"
                }

        # 2.2-SMC (v19.5 TOP-6, 8.5/10): LuxAlgo 4H SHORT Internal CHoCH (Swing↓ + OI:NEW_SHORTS + БУ +1.2R -> PF 2.11, OOS SL 30.3%!)
        if (cs_sig is None or not cs_sig.get("oiBoost")) and ctx["atrPct"] <= max_atr and smc4 and smc4["shortIntChoch"] and min_stop <= smc4["shortIntChoch"]["stopPct"] <= max_stop:
            ch = smc4["shortIntChoch"]
            agg = fetch_agg_oi_cvd(sym, "4H", min_oi_chg, fallback_p_up=(c4h[-1]["c"] >= c4h[-4]["c"]), bitunix_cvd=analyze_cvd(c4h)["dir"])
            has_oi = bool(agg and agg["regime"] == "NEW_SHORTS")
            if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                tp_ch = ch["price"] - rr_mult * (ch["stopP"] - ch["price"])
                be_ch = round_price(ch["price"] - 1.2 * (ch["stopP"] - ch["price"]))
                oi_lbl = f"\U0001f3c6 [SMC 4H CHoCH] OI:NEW_SHORTS ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else "SMC 4H CHoCH (без OI, ранг B), "
                cs_sig = {
                    "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ПРОБОЙ",
                    "status": "ВХОД: Рынок (SMC CHoCH)" if has_oi else "SMC CHoCH (Нет OI)",
                    "rank": 1 if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                    "price": round_price(ch["price"]), "lvl": round_price(ch["lvl"]),
                    "stopP": round_price(ch["stopP"]), "tpP": round_price(tp_ch), "stopPct": round(ch["stopPct"], 2),
                    "distPct": round(abs(ch["price"] - ch["lvl"]) / ch["price"] * 100.0, 2),
                    "pluses": f"{oi_lbl}Вход: Рынок (слом отката) | БУ +1.2R: {be_ch} | Swing↓, ATR:{ctx['atrTxt']}, Стоп:{ch['stopPct']:.1f}%",
                    "minuses": "Чисто" if has_oi else "Нет AGG OI NEW_SHORTS"
                }

        # 2C-NEW (v19.5, 8/10): КРИПТО SHORT 4H ЛП NY (Fib4H>=60% + ВЕТО Лондон 08-15 UTC + Об 0.8-1.8x + HA CDV↑ + БУ +1.2R)
        is_london_veto = (7 <= utc_hr <= 15)
        is_ny_prime = (16 <= utc_hr <= 23)
        if (cs_sig is None or (is_ny_prime and not cs_sig.get("oiBoost"))) and (not is_london_veto) and ctx["pos4"] >= 0.60 and ctx["atrPct"] <= 120.0 and len(c4h) >= 40:
            lp4 = analyze_lp("SHORT", c4h, rr_mult)
            cvd4_obj = analyze_cvd(c4h) if lp4 else None
            if lp4 and (not lp4["mChop"]) and max(min_stop, 1.5) <= lp4["stopPct"] <= max_stop and 0.8 <= lp4["volRatio"] <= 1.8 and cvd4_obj["haDir"] == "UP":
                p_up_4h = c4h[-1]["c"] >= c4h[-4]["c"]
                cvd4 = cvd4_obj["dir"]
                agg = fetch_agg_oi_cvd(sym, "4H", min_oi_chg, fallback_p_up=p_up_4h, bitunix_cvd=cvd4)
                oi_s = f"OI:{agg['regime']} ({agg['src']} {agg['oiChg']:+.2f}%), " if (agg and agg.get("regime") not in (None, "NEUTRAL")) else ""
                tp_4lp = lp4["price"] - rr_mult * (lp4["stopP"] - lp4["price"])
                be_4lp = round_price(lp4["price"] - 1.2 * (lp4["stopP"] - lp4["price"]))
                sess_tag = "NY 19:00–02:00 МСК" if is_ny_prime else "Азия 03:00–10:00 МСК"
                cs_sig = {
                    "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ЛП / ОТБОЙ",
                    "status": f"ВХОД: Рынок (4H ЛП · {sess_tag})",
                    "rank": 1 if is_ny_prime else 2, "oiBoost": is_ny_prime, "warnBg": not is_ny_prime,
                    "price": round_price(lp4["price"]), "lvl": round_price(lp4["lvl"]),
                    "stopP": round_price(lp4["stopP"]), "tpP": round_price(tp_4lp), "stopPct": round(lp4["stopPct"], 2),
                    "distPct": lp4["distPct"],
                    "pluses": f"\U0001f3c6 [ТОП-2 4H ЛП] Вход: Рынок ({sess_tag}) | БУ +1.2R: {be_4lp} | Об:{lp4['volRatio']:.1f}x, Fib4H:{int(ctx['pos4']*100)}%, {oi_s}ATR:{ctx['atrTxt']}, Стоп:{lp4['stopPct']:.1f}%",
                    "minuses": "Чисто" if is_ny_prime else "Азия (лучше NY 19:00–02:00 МСК)"
                }

        # Бонусные редкие элитные снайперы v18.2 (2A: 15M ПРОБОЙ, 2B: 1H ЛП)
        if c1h is not None and atr_in_range and (cs_sig is None or not cs_sig.get("oiBoost")) and btc_ok_s and ctx["d1Dn"] and ctx["h1Dn"] and ctx["pos4"] >= 0.50 and ctx["base1h"]:
            if c15 is None:
                c15 = fetch_klines(sym, "15m", 55)
            pa15 = analyze_break("SHORT", c15, max_dist, rr_mult) if len(c15) >= 45 else None
            if pa15 and not pa15["mChop"] and min_stop <= pa15["stopPct"] <= max_stop:
                agg = fetch_agg_oi_cvd(sym, "15M", min_oi_chg, fallback_p_up=(c15[-1]["c"] >= c15[-4]["c"]), bitunix_cvd=analyze_cvd(c15)["dir"])
                has_oi = bool(agg and agg["regime"] == "LONG_LIQ")
                if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                    tag = f"\U0001f525 AGG OI: LONG_LIQ ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else "Без OI (на заметку), "
                    tp_15s = pa15["price"] - rr_mult * (pa15["stopP"] - pa15["price"])
                    be_15s = round_price(pa15["price"] - 1.2 * (pa15["stopP"] - pa15["price"]))
                    cs_sig = {
                        "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ПРОБОЙ",
                        "status": pa15["status"] if has_oi else (pa15["status"] + " (Нет OI)"),
                        "rank": pa15["rank"] if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                        "price": round_price(pa15["price"]), "lvl": round_price(pa15["lvl"]),
                        "stopP": round_price(pa15["stopP"]), "tpP": round_price(tp_15s), "stopPct": round(pa15["stopPct"], 2),
                        "distPct": pa15["distPct"],
                        "pluses": f"{tag}Вход: Рынок | БУ +1.2R: {be_15s} | 1D↓, 1H база, ATR:{ctx['atrTxt']}, Стоп:{pa15['stopPct']:.1f}%",
                        "minuses": "Чисто" if has_oi else "Нет AGG OI LONG_LIQ"
                    }
        if c1h is not None and (cs_sig is None or not cs_sig.get("oiBoost")) and ctx["d1Dn"] and ctx["pos4"] >= 0.75 and 50.0 <= ctx["atrPct"] <= 70.0 and ((not req_nobase_slp) or (not ctx["base1h"])):
            lp1 = analyze_lp("SHORT", c1h, rr_mult)
            cvd1 = analyze_cvd(c1h)
            if lp1 and not lp1["mChop"] and lp1["volRatio"] >= 1.2 and (cvd1["dir"] == "UP" or (not req_cvd_slp)) and min_stop <= lp1["stopPct"] <= max_stop:
                agg = fetch_agg_oi_cvd(sym, "1H", min_oi_chg, fallback_p_up=(c1h[-1]["c"] >= c1h[-4]["c"]), bitunix_cvd=cvd1["dir"])
                ext_vr_ok = (agg is None) or (agg.get("extVolR") is None) or (agg["extVolR"] >= 0.85)
                has_oi = bool(agg and agg["regime"] == "SHORT_SQUEEZE" and ext_vr_ok)
                if has_oi or ((cs_sig is None) and ((not strict_oi_s) or show_b)):
                    tag = f"\U0001f525 AGG OI: SHORT_SQUEEZE ({agg['src']} {agg['oiChg']:+.2f}%), " if has_oi else "Без OI (на заметку), "
                    tp_1lp = lp1["price"] - rr_mult * (lp1["stopP"] - lp1["price"])
                    be_1lp = round_price(lp1["price"] - 1.2 * (lp1["stopP"] - lp1["price"]))
                    cs_sig = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                        "status": lp1["status"] if has_oi else (lp1["status"] + " (Нет OI)"),
                        "rank": lp1["rank"] if has_oi else 3, "oiBoost": has_oi, "warnBg": not has_oi,
                        "price": round_price(lp1["price"]), "lvl": round_price(lp1["lvl"]),
                        "stopP": round_price(lp1["stopP"]), "tpP": round_price(tp_1lp), "stopPct": round(lp1["stopPct"], 2),
                        "distPct": lp1["distPct"],
                        "pluses": f"{tag}Вход: Рынок | БУ +1.2R: {be_1lp} | 1D↓, CVD↑, Fib4H:{int(ctx['pos4']*100)}%, ATR:{ctx['atrTxt']}, Стоп:{lp1['stopPct']:.1f}%",
                        "minuses": "Чисто" if has_oi else "Нет AGG OI SHORT_SQUEEZE"
                    }
        if (cl_sig or cs_sig) and c15 is None:
            c15 = fetch_klines(sym, "15m", 10)
        v1h_val = calc_vol_1h_val(c15 or [], c1h or []) if (cl_sig or cs_sig) else 0
        if cl_sig:
            cl_sig["vol1h"] = v1h_val
        if cs_sig:
            cs_sig["vol1h"] = v1h_val
        ext_qv = p.get("extQv", 0.0)
        if ext_qv > 0:
            v_str = f"Vol24(O+G):{fmt_vol_usd(ext_qv)}"
            if cl_sig:
                cl_sig["pluses"] += ", " + v_str
            if cs_sig:
                cs_sig["pluses"] += ", " + v_str
        return "ok", cl_sig, cs_sig

    c_stat = {"ok": 0, "short_hist": 0, "no_ctx": 0, "api_drop": 0, "exc": 0, "toxic": 0, "budget": 0}
    c_errs, c_retry = [], []
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(scan_crypto_one, p): p for p in cryptos}
        for fut in as_completed(futs):
            p_item = futs[fut]
            try:
                st, cl_s, cs_s = fut.result()
                if st == "api_drop":
                    c_retry.append(p_item)
                else:
                    c_stat[st] = c_stat.get(st, 0) + 1
            except Exception as ex_err:
                c_stat["exc"] += 1
                if len(c_errs) < 5:
                    c_errs.append(f"{p_item['sym']}: {type(ex_err).__name__}: {ex_err}")
                continue
            if cl_s:
                live["CL"].append(cl_s)
            if cs_s:
                live["CS"].append(cs_s)
    # 2-й спокойный проход добора для пар, попавших под 429 (сводим drop -> 0!)
    if c_retry and (time.time() - t0) < (MAX_SCAN_SEC - 15.0):
        time.sleep(2.0)
        with ThreadPoolExecutor(max_workers=3) as ex2:
            futs2 = {ex2.submit(scan_crypto_one, p): p for p in c_retry}
            for fut in as_completed(futs2):
                p_item = futs2[fut]
                try:
                    st, cl_s, cs_s = fut.result()
                    c_stat[st] = c_stat.get(st, 0) + 1
                except Exception as ex_err:
                    c_stat["exc"] += 1
                    continue
                if cl_s:
                    live["CL"].append(cl_s)
                if cs_s:
                    live["CS"].append(cs_s)
    else:
        c_stat["api_drop"] += len(c_retry)
    if c_errs:
        print("CRYPTO WORKER ERRORS (sample):", c_errs)

    checked_t, checked_s = 0, 0
    now_ny = now_utc.astimezone(ZoneInfo("America/New_York"))
    h_ny = now_ny.hour
    is_us_cash_now = (9 <= h_ny < 16)       # NYSE/NASDAQ 09:00-16:00 NY (авто-DST: 17-00 МСК зима / 16-23 МСК лето)
    is_asia_cash_now = (0 <= h_utc < 8)     # KRX/HKEX/TSE 03:00-11:00 МСК
    is_asia_tf = (0 <= h_utc < 7)           # Азия ETF 03:00-10:00 МСК
    is_ny_eve_tf = (17 <= h_utc < 21)       # NY Вечер 20:00-00:00 МСК (строго по UTC-сетке 4H-свечей Bitunix, без обеда 16 UTC!)

    if not (veto_tf_wknd and is_weekend):
        # === ВОРОНКИ №3 и №4: TRADFI ETF / СЫРЬЁ / МЕТАЛЛЫ (44 инструмента) ===
        def scan_tradfi_one(p):
            if (time.time() - t0) >= MAX_SCAN_SEC:
                return "budget", None, None
            if not (is_asia_tf or is_ny_eve_tf):
                return "off_session", None, None
            sym, qv = p["sym"], p["qv"]
            c1d = fetch_klines(sym, "1d", 35)
            c1h_full = fetch_klines(sym, "1h", 180)
            if (not c1d) or (not c1h_full):
                return "api_drop", None, None
            c4h = resample_4h_from_1h(c1h_full)
            c1h = c1h_full[-60:]
            if len(c1d) < 25 or len(c4h) < 22 or len(c1h) < 45:
                return "short_hist", None, None
            ctx = get_context(c1h[-1]["c"], c1d, c4h, c1h, atr_lo, atr_hi, is_tradfi=True)
            if not ctx:
                return "no_ctx", None, None

            tl_s, ts_s = None, None
            # 3. TRADFI ETF LONG (v20.4): 4H ЛП перепролива (ATR > 100%) в NY Вечер (17-21 UTC) -> WR 58.3%, PF 2.49, OOS 1.94!
            if is_ny_eve_tf and len(c4h) >= 40 and ctx["atrPct"] > 100.0:
                lp4 = analyze_lp("LONG", c4h, rr_mult)
                if lp4 and not lp4["mChop"] and min_stop <= lp4["stopPct"] <= max_stop:
                    be_p = round_price(lp4["price"] + 1.2 * (lp4["price"] - lp4["stopP"]))
                    tl_s = {
                        "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ЛП / ОТБОЙ",
                        "status": "ВХОД: Рынок (ETF NY Вечер)", "rank": 1, "oiBoost": True,
                        "price": round_price(lp4["price"]), "lvl": round_price(lp4["lvl"]),
                        "stopP": round_price(lp4["stopP"]), "tpP": round_price(lp4["tpP"]),
                        "stopPct": round(lp4["stopPct"], 2), "distPct": lp4["distPct"],
                        "pluses": f"\U0001f3c6 [TRADFI ETF LONG] NY Вечер 20:00–00:00 МСК | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{lp4['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }

            # 4A. TRADFI ETF SHORT (ТОП-1): 1H Пробой в Азию (00-07 UTC) + БУ +1.2R (PF 2.06, SL 35.2%, DD 3.5R, OOS PF 1.98!)
            if is_asia_tf and ctx["atrPct"] <= max_atr:
                pa1 = analyze_swing_break_4h("SHORT", c1h, max_dist, rr_mult)
                if pa1 and not pa1["mChop"] and min_stop <= pa1["stopPct"] <= max_stop:
                    be_p = round_price(pa1["price"] - 1.2 * (pa1["stopP"] - pa1["price"]))
                    ts_s = {
                        "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ",
                        "status": "ВХОД: Рынок (ETF 1H Азия)" if pa1["rank"] == 1 else "ГОТОВ К 1H ПРОБОЮ",
                        "rank": pa1["rank"], "oiBoost": True,
                        "price": round_price(pa1["price"]), "lvl": round_price(pa1["lvl"]),
                        "stopP": round_price(pa1["stopP"]), "tpP": round_price(pa1["tpP"]),
                        "stopPct": round(pa1["stopPct"], 2), "distPct": pa1["distPct"],
                        "pluses": f"\U0001f3c6 [TRADFI 1H SHORT] Азия 03:00–10:00 МСК | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{pa1['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }

            # 4B. TRADFI ETF SHORT (ТОП-2): 4H Пробой/ЛП в NY Вечер (17-21 UTC) + БУ +1.2R (PF 1.34, OOS PF 1.60)
            if ts_s is None and is_ny_eve_tf and len(c4h) >= 40 and ctx["atrPct"] <= max_atr:
                pa4 = analyze_swing_break_4h("SHORT", c4h, max_dist, rr_mult)
                if pa4 and not pa4["mChop"] and min_stop <= pa4["stopPct"] <= max_stop:
                    be_p = round_price(pa4["price"] - 1.2 * (pa4["stopP"] - pa4["price"]))
                    ts_s = {
                        "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ПРОБОЙ",
                        "status": "ВХОД: Рынок (ETF 4H NY)" if pa4["rank"] == 1 else "ГОТОВ К 4H ПРОБОЮ",
                        "rank": pa4["rank"], "oiBoost": True,
                        "price": round_price(pa4["price"]), "lvl": round_price(pa4["lvl"]),
                        "stopP": round_price(pa4["stopP"]), "tpP": round_price(pa4["tpP"]),
                        "stopPct": round(pa4["stopPct"], 2), "distPct": pa4["distPct"],
                        "pluses": f"\U0001f3c6 [TRADFI 4H SHORT] NY Вечер 20:00–00:00 МСК | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{pa4['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }

            v1h_tf_val = calc_vol_1h_val([], c1h) if (tl_s or ts_s) else 0
            if tl_s: tl_s["vol1h"] = v1h_tf_val
            if ts_s: ts_s["vol1h"] = v1h_tf_val
            return "ok", tl_s, ts_s

        # === ВОРОНКИ №5 и №6: АКЦИИ (ЖЁСТКИЕ БИРЖЕВЫЕ СЕССИИ: США 14–21 UTC / АЗИЯ 00–08 UTC) ===
        # Сессии is_us_cash_now (авто-DST NY) и is_asia_cash_now вычислены выше

        def scan_stock_one(p):
            if (time.time() - t0) >= MAX_SCAN_SEC:
                return "budget", None, None
            sym, qv = p["sym"], p["qv"]
            is_as = is_asia_stock(sym)
            # ЖЁСТКОЕ ПРАВИЛО СЕССИЙ: вне регулярной биржевой сессии акцию не торгуем (исключаем оранжевый баннер Bitunix!)
            if is_as and (not is_asia_cash_now):
                return "off_session", None, None
            if (not is_as) and (not is_us_cash_now):
                return "off_session", None, None

            c1d = fetch_klines(sym, "1d", 35)
            c1h_full = fetch_klines(sym, "1h", 180)
            if (not c1d) or (not c1h_full):
                return "api_drop", None, None
            c4h = resample_4h_from_1h(c1h_full)
            c1h = c1h_full[-60:]
            if len(c1d) < 25 or len(c4h) < 22 or len(c1h) < 45:
                return "short_hist", None, None
            ctx = get_context(c1h[-1]["c"], c1d, c4h, c1h, atr_lo, atr_hi, is_tradfi=True)
            if not ctx:
                return "no_ctx", None, None

            sl_s, ss_s = None, None
            c15 = None

            if is_as:
                # --- АЗИАТСКИЕ АКЦИИ (KRX/HKEX/TSE, 00–08 UTC) ---
                # 5-ASIA LONG: 15M Пробой (WR 50%, SL 25%, PF 2.71, OOS 4.93!)
                lb12 = c1h[-12:]
                h12, l12 = max(x["h"] for x in lb12), min(x["l"] for x in lb12)
                pos12 = (c1h[-1]["c"] - l12) / (h12 - l12) if h12 > l12 else 0.5
                if ctx["atrPct"] <= max_atr and pos12 >= 0.45:
                    c15 = fetch_klines(sym, "15m", 55)
                    if c15 and len(c15) >= 45:
                        pa15 = analyze_swing_break_4h("LONG", c15, max_dist, rr_mult)
                        if pa15 and not pa15["mChop"] and min_stop <= pa15["stopPct"] <= max_stop:
                            be_p = round_price(pa15["price"] + 1.2 * (pa15["price"] - pa15["stopP"]))
                            sl_s = {
                                "sym": sym, "qv": round(qv), "tf": "15M", "mode": "ПРОБОЙ",
                                "status": "ВХОД: Рынок (Азия 15M)" if pa15["rank"] == 1 else "ГОТОВ К 15M ПРОБОЮ",
                                "rank": pa15["rank"], "oiBoost": True,
                                "price": round_price(pa15["price"]), "lvl": round_price(pa15["lvl"]),
                                "stopP": round_price(pa15["stopP"]), "tpP": round_price(pa15["tpP"]),
                                "stopPct": round(pa15["stopPct"], 2), "distPct": pa15["distPct"],
                                "pluses": f"\U0001f3c6 [АКЦИИ АЗИЯ LONG] Сессия KRX/HKEX 03:00–11:00 МСК | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{pa15['stopPct']:.1f}%",
                                "minuses": "Чисто"
                            }
                # 6-ASIA SHORT: 1H Пробой/ЛП при SPY 4H != UP (PF 1.83, SL 35.3%, OOS 2.12!)
                if spy4h != "UP" and ctx["atrPct"] <= max_atr:
                    pa1s = analyze_swing_break_4h("SHORT", c1h, max_dist, rr_mult)
                    if pa1s and not pa1s["mChop"] and min_stop <= pa1s["stopPct"] <= max_stop:
                        be_p = round_price(pa1s["price"] - 1.2 * (pa1s["stopP"] - pa1s["price"]))
                        ss_s = {
                            "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ",
                            "status": "ВХОД: Рынок (Азия 1H)" if pa1s["rank"] == 1 else "ГОТОВ К 1H ПРОБОЮ",
                            "rank": pa1s["rank"], "oiBoost": True,
                            "price": round_price(pa1s["price"]), "lvl": round_price(pa1s["lvl"]),
                            "stopP": round_price(pa1s["stopP"]), "tpP": round_price(pa1s["tpP"]),
                            "stopPct": round(pa1s["stopPct"], 2), "distPct": pa1s["distPct"],
                            "pluses": f"\U0001f3c6 [АКЦИИ АЗИЯ SHORT] Сессия 03:00–11:00 МСК, SPY4H:{spy4h} | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{pa1s['stopPct']:.1f}%",
                            "minuses": "Чисто"
                        }
                    if ss_s is None:
                        lp1s = analyze_lp("SHORT", c1h, rr_mult)
                        if lp1s and not lp1s["mChop"] and min_stop <= lp1s["stopPct"] <= max_stop:
                            be_p = round_price(lp1s["price"] - 1.2 * (lp1s["stopP"] - lp1s["price"]))
                            ss_s = {
                                "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                                "status": "ВХОД: Рынок (Азия 1H ЛП)", "rank": 1, "oiBoost": True,
                                "price": round_price(lp1s["price"]), "lvl": round_price(lp1s["lvl"]),
                                "stopP": round_price(lp1s["stopP"]), "tpP": round_price(lp1s["tpP"]),
                                "stopPct": round(lp1s["stopPct"], 2), "distPct": lp1s["distPct"],
                                "pluses": f"\U0001f3c6 [АКЦИИ АЗИЯ ЛП] Сессия 03:00–11:00 МСК, SPY4H:{spy4h} | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{lp1s['stopPct']:.1f}%",
                                "minuses": "Чисто"
                            }
            else:
                # --- АМЕРИКАНСКИЕ АКЦИИ (NYSE/NASDAQ, СТРОГО 14:00–21:00 UTC = 9:00–16:00 EST) ---
                # 5-US LONG: 1H ЛП строго по тренду S&P 500 (SPY 4H = UP -> SL 38.9%, PF 1.29, OOS 1.54, DD 4.2R!)
                if spy4h == "UP" and ctx["atrPct"] <= max_atr:
                    lp1l = analyze_lp("LONG", c1h, rr_mult)
                    if lp1l and not lp1l["mChop"] and min_stop <= lp1l["stopPct"] <= max_stop:
                        be_p = round_price(lp1l["price"] + 1.2 * (lp1l["price"] - lp1l["stopP"]))
                        sl_s = {
                            "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                            "status": "ВХОД: Рынок (США 1H ЛП)", "rank": 1, "oiBoost": True,
                            "price": round_price(lp1l["price"]), "lvl": round_price(lp1l["lvl"]),
                            "stopP": round_price(lp1l["stopP"]), "tpP": round_price(lp1l["tpP"]),
                            "stopPct": round(lp1l["stopPct"], 2), "distPct": lp1l["distPct"],
                            "pluses": f"\U0001f3c6 [АКЦИИ США LONG × SPY↑] Сессия NYSE 17:00–00:00 МСК | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{lp1l['stopPct']:.1f}%",
                            "minuses": "Чисто"
                        }

                # 6A-US SHORT: 1H ЛП при SPY 4H != UP в сессию США (OOS PF 1.77!)
                if spy4h != "UP" and ctx["atrPct"] <= max_atr:
                    lp1s = analyze_lp("SHORT", c1h, rr_mult)
                    if lp1s and not lp1s["mChop"] and min_stop <= lp1s["stopPct"] <= max_stop:
                        be_p = round_price(lp1s["price"] - 1.2 * (lp1s["stopP"] - lp1s["price"]))
                        ss_s = {
                            "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ",
                            "status": "ВХОД: Рынок (США 1H ЛП)", "rank": 1, "oiBoost": True,
                            "price": round_price(lp1s["price"]), "lvl": round_price(lp1s["lvl"]),
                            "stopP": round_price(lp1s["stopP"]), "tpP": round_price(lp1s["tpP"]),
                            "stopPct": round(lp1s["stopPct"], 2), "distPct": lp1s["distPct"],
                            "pluses": f"\U0001f3c6 [АКЦИИ США SHORT ЛП] Сессия NYSE 17:00–00:00 МСК, SPY4H:{spy4h} | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{lp1s['stopPct']:.1f}%",
                            "minuses": "Чисто"
                        }

                # 6B-US SHORT: 4H Слабость к SPY 4H = UP строго в NY Вечер (17–21 UTC, PF 1.37, DD 4.3R, OOS 1.74!)
                if ss_s is None and is_ny_eve_tf and spy4h == "UP" and len(c4h) >= 30 and ctx["atrPct"] <= max_atr:
                    pa4s = analyze_swing_break_4h("SHORT", c4h, max_dist, rr_mult)
                    if pa4s and not pa4s["mChop"] and min_stop <= pa4s["stopPct"] <= max_stop:
                        be_p = round_price(pa4s["price"] - 1.2 * (pa4s["stopP"] - pa4s["price"]))
                        ss_s = {
                            "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ПРОБОЙ",
                            "status": "ВХОД: Рынок (США Слабость)" if pa4s["rank"] == 1 else "ГОТОВ К 4H ПРОБОЮ",
                            "rank": pa4s["rank"], "oiBoost": True,
                            "price": round_price(pa4s["price"]), "lvl": round_price(pa4s["lvl"]),
                            "stopP": round_price(pa4s["stopP"]), "tpP": round_price(pa4s["tpP"]),
                            "stopPct": round(pa4s["stopPct"], 2), "distPct": pa4s["distPct"],
                            "pluses": f"\U0001f3c6 [АКЦИИ США 4H RelWeak] NY Вечер 20:00–00:00 МСК, SPY4H↑ | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{pa4s['stopPct']:.1f}%",
                            "minuses": "Чисто"
                        }

            v1h_st_val = calc_vol_1h_val(c15 or [], c1h) if (sl_s or ss_s) else 0
            if sl_s: sl_s["vol1h"] = v1h_st_val
            if ss_s: ss_s["vol1h"] = v1h_st_val
            return "ok", sl_s, ss_s

        t_errs, s_errs, t_retry, s_retry = [], [], [], []
        with ThreadPoolExecutor(max_workers=6) as ex:
            futs_t = {ex.submit(scan_tradfi_one, p): p for p in tradfis}
            for fut in as_completed(futs_t):
                p_t = futs_t[fut]
                try:
                    st_t, tl_s, ts_s = fut.result()
                    if st_t == "ok": checked_t += 1
                    elif st_t == "api_drop": t_retry.append(p_t)
                except Exception as ex_t:
                    if len(t_errs) < 5: t_errs.append(f"{p_t['sym']}: {type(ex_t).__name__}: {ex_t}")
                    continue
                if tl_s: live["TL"].append(tl_s)
                if ts_s: live["TS"].append(ts_s)

            futs_s = {ex.submit(scan_stock_one, p): p for p in stocks}
            for fut in as_completed(futs_s):
                p_s = futs_s[fut]
                try:
                    st_s, sl_s, ss_s = fut.result()
                    if st_s == "ok": checked_s += 1
                    elif st_s == "api_drop": s_retry.append(p_s)
                except Exception as ex_s:
                    if len(s_errs) < 5: s_errs.append(f"{p_s['sym']}: {type(ex_s).__name__}: {ex_s}")
                    continue
                if sl_s: live["SL"].append(sl_s)
                if ss_s: live["SS"].append(ss_s)

        if (t_retry or s_retry) and (time.time() - t0) < (MAX_SCAN_SEC - 10.0):
            time.sleep(2.0)
            with ThreadPoolExecutor(max_workers=3) as ex2:
                for fut in as_completed([ex2.submit(scan_tradfi_one, p) for p in t_retry]):
                    try:
                        st_t, tl_s, ts_s = fut.result()
                        if st_t == "ok": checked_t += 1
                        if tl_s: live["TL"].append(tl_s)
                        if ts_s: live["TS"].append(ts_s)
                    except Exception:
                        pass
                for fut in as_completed([ex2.submit(scan_stock_one, p) for p in s_retry]):
                    try:
                        st_s, sl_s, ss_s = fut.result()
                        if st_s == "ok": checked_s += 1
                        if sl_s: live["SL"].append(sl_s)
                        if ss_s: live["SS"].append(ss_s)
                    except Exception:
                        pass
        if t_errs: print("TRADFI WORKER ERRORS:", t_errs)
        if s_errs: print("STOCKS WORKER ERRORS:", s_errs)

    # Фильтр по минимальному проторгованному объёму за 1 час (из ⚙️ НАСТРОЙКИ → B29)
    if min_vol_1h > 0:
        for k_f in ("CL", "CS", "TL", "TS", "SL", "SS"):
            live[k_f] = [s for s in live[k_f] if float(s.get("vol1h") or 0) >= min_vol_1h]

    # Маркируем [ЛИДЕР-1] / [ЛИДЕР-2] по суммарной ликвидности 3 бирж (защита cap=1..2 от кластерного риска)
    for k_side in ("CL", "CS"):
        elite = [s for s in live[k_side] if s.get("oiBoost")]
        elite.sort(key=lambda s: (s.get("qv", 0) + ext_vol24.get(s.get("sym", ""), 0.0)), reverse=True)
        for idx, s in enumerate(elite[:2], start=1):
            if not s["pluses"].startswith("\U0001f3c6 ["):
                s["pluses"] = f"\U0001f3c6 [ЛИДЕР-{idx}] " + s["pluses"]

    checked_c_real = c_stat["ok"]
    is_us_dst = bool(now_ny.dst() and now_ny.dst().total_seconds() > 0)
    ny_eve_lbl = "20–00 МСК"
    us_cash_lbl = "16–23 МСК" if is_us_dst else "17–00 МСК"
    tf_disp = f"{checked_t}/{len(tradfis)}" if (is_asia_tf or is_ny_eve_tf) else f"пауза (03–10/{ny_eve_lbl})"
    st_disp = f"{checked_s}/{len(stocks)} ({'Азия' if is_asia_cash_now else 'США'})" if (is_us_cash_now or is_asia_cash_now) else f"пауза (03–11/{us_cash_lbl})"
    diag_s = f"v21.5 · Крипта 24/7: {checked_c_real}/{len(cryptos)} · ETF: {tf_disp} · Акции: {st_disp} · 429:{NET_STATS['http_429']}"
    btc_oi_s = f" | AGG OI({btc_agg['src']}): {btc_agg['oiChg']:+.2f}% [{btc_agg['regime']}]" if btc_agg else ""
    btc_brief = f"BTC 1H: {btc1h} | 4H: {btc4h} | 1D ATR(5D чист.): {btc_ctx.get('atrTxt', str(int(btc_ctx['atrPct'])) + '%')}{btc_oi_s} | Сессия: {sess_name}"
    spy_brief = f"S&P 500 (SPY) 1H: {spy1h} | 4H: {spy4h} | Nasdaq (QQQ) 1H/4H: {qqq1h}/{qqq4h} | SPY 1D ATR: {spy_ctx.get('atrTxt', 'Н/Д')} | Сессия: {sess_name}"
    payload = {
        "secret": WEBHOOK_SECRET,
        "meta": {
            "btc": f"{btc1h}/{btc4h}", "spy": f"{spy1h}/{spy4h}",
            "checkedC": checked_c_real, "totalC": len(cryptos_all),
            "checkedT": checked_t, "totalT": len(tradfis_all),
            "checkedS": checked_s, "totalS": len(stocks_all),
            "sessName": sess_name + (" (Выходной — TradFi/Акции пауза)" if (veto_tf_wknd and is_weekend) else "") + f" | {diag_s}",
            "btcBrief": btc_brief, "spyBrief": spy_brief, "sec": round(time.time() - t0, 1),
            "cryptoSyms": sorted([p["sym"] for p in cryptos_all]),
            "tradfiSyms": sorted([p["sym"] for p in tradfis_all] + [p["sym"] for p in stocks_all])
        },
        "BTC": live["BTC"], "CL": live["CL"], "CS": live["CS"],
        "TL": live["TL"], "TS": live["TS"], "SL": live["SL"], "SS": live["SS"]
    }
    print(f"DONE in {payload['meta']['sec']}s | {diag_s} | Signals: BTC={len(live['BTC'])}, CL={len(live['CL'])}, CS={len(live['CS'])}, TL={len(live['TL'])}, TS={len(live['TS'])}, SL={len(live['SL'])}, SS={len(live['SS'])}")
    post_webhook_with_retry(payload)


if __name__ == "__main__":
    main()

