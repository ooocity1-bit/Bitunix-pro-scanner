#!/usr/bin/env python3
"""
Bitunix PRO v26.2 BTC-PRO + ADAPTIVE LONG (1A/1B/1C) + SHORT-MTF (7 ВОРОНОК: BTC 0A/0B/0C + КРИПТО 1A/1B/1C + S2_4H + TRADFI + АКЦИИ) — 24/7 СКАНЕР ДЛЯ GITHUB ACTIONS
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
COINALYZE_API_KEY = os.environ.get("COINALYZE_API_KEY", "").strip()
_CZ_LOCK = threading.Lock()
_CZ_LAST_TS = 0.0
_CZ_DISABLED = False
_CZ_VOL24 = {}
_CZ_MARKETS = {}  # sym -> {'Bin': 'BTCUSDT_PERP.A', 'Byb': 'BTCUSDT.6'}
_LIVE_EX_OK = []


_TLS = threading.local()




def get_session() -> requests.Session:
    s = getattr(_TLS, "session", None)
    if s is None:
        s = requests.Session()
        ad = HTTPAdapter(pool_connections=4, pool_maxsize=4)
        s.mount("https://", ad)
        s.mount("http://", ad)
        s.headers.update({"User-Agent": "BitunixPRO-v26.2-Scanner/1.0"})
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
    "minVolAll24": 0.0,
    "minStopPct": 0.8,
    "maxStopPct": 4.5,
    "minAtrPct": 40.0,
    "maxAtrPct": 75.0,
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
    "enableTradfiLong": False,
    "enableStocksLong": False,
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
    "BMNRUSDT", "PAYPUSDT", "APLDUSDT", "PATHUSDT", "SKUUUSDT", "EIDOUSDT",
    "IVVUSDT", "FTNTUSDT", "RBLXUSDT", "TSMCUSDT", "NVDUSDT", "FOXCONNUSDT", "MEDIATEKUSDT", "ASEUSDT", "DAMDUSDT", "ANDDUSDT", "ANUUUSDT", "STRNUSDT"
}




ETF_COMM_SET = {
    "CLUSDT", "NGUSDT", "BRENTUSDT", "WTIUSDT", "NATGASUSDT", "COPPERUSDT", "USOUSDT",
    "XAGUSDT", "XAUUSDT", "XAUTUSDT", "XPTUSDT", "XPDUSDT", "GLDUSDT", "SLVUSDT",
    "SPYUSDT", "QQQUSDT", "IWMUSDT", "TLTUSDT", "TBTUSDT", "TMFUSDT",
    "SOXLUSDT", "SOXSUSDT", "TQQQUSDT", "SQQQUSDT", "UVXYUSDT", "AMDLUSDT", "NVDLUSDT", "TSLLUSDT", "MSTUUSDT", "TZAUSDT",
    "SMHUSDT", "SOXXUSDT", "XLEUSDT", "XBIUSDT", "GDXUSDT", "URNMUSDT", "IGVUSDT", "SHLDUSDT", "ARTYUSDT",
    "EWJUSDT", "EWYUSDT", "EWTUSDT", "EWZUSDT", "EWZSUSDT", "EIDOUSDT", "KODEX200USDT",
    "IBITUSDT", "BITOUSDT", "BWETUSDT", "IVVUSDT"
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
    "TSMUSDT", "KORUUSDT", "TSMCUSDT", "FOXCONNUSDT", "MEDIATEKUSDT", "ASEUSDT"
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
    pending_eval = []
    if not WEBHOOK_URL:
        return cfg, pending_eval
    for attempt in range(3):
        try:
            r = get_session().get(WEBHOOK_URL, params={"action": "config", "secret": WEBHOOK_SECRET}, timeout=22)
            if r.status_code == 200:
                j = r.json()
                if isinstance(j, dict) and j.get("ok") and isinstance(j.get("config"), dict):
                    cfg.update(j["config"])
                    if isinstance(j.get("pendingEval"), list):
                        pending_eval = j["pendingEval"]
                    print("Loaded config from Sheet \u2699\ufe0f НАСТРОЙКИ:", cfg, f"| pendingEval: {len(pending_eval)}")
                    return cfg, pending_eval
        except Exception as e:
            print(f"Config fetch attempt {attempt + 1} failed:", e)
        if attempt < 2:
            time.sleep(2.0 * (attempt + 1))
    print("Config fetch fallback to defaults")
    return cfg, pending_eval




def evaluate_one_signal(sig: dict, candles: list, now_ms: int, rr_target: float = 2.0) -> str:
    """Честная свечная проверка отработки сигнала (SL-First, Zero-Illusion, MFE, БУ +1R, TTL)."""
    try:
        entry = float(sig.get("entry") or 0.0)
        stop_pct = float(sig.get("stopPct") or 0.0)
        first_ts = int(sig.get("firstTsMs") or 0)
    except Exception:
        return "\u26aa Нет ТВХ/SL"
    if entry <= 0.0 or stop_pct <= 0.0 or first_ts <= 0:
        return "\u26aa Нет ТВХ/SL"
    risk = entry * (stop_pct / 100.0)
    if risk <= 0.0:
        return "\u26aa Нет ТВХ/SL"


    side = str(sig.get("side") or "LONG").upper()
    is_long = (side != "SHORT")
    tf = str(sig.get("tf") or "1H").upper()
    is_ready = bool(sig.get("isReady", False))
    rr_tgt = max(1.5, min(5.0, float(rr_target or 2.0)))
    no_be = bool(sig.get("noBe", False))
    be_trig_r = 1.2
    ttl_override_h = float(sig.get("ttlHours") or 0.0)
    if sig.get("rrTarget"):
        try:
            rr_tgt = max(1.5, min(5.0, float(sig.get("rrTarget"))))
        except Exception:
            pass
    _meta_blob = " ".join([
        str(sig.get("evalKey") or ""),
        str(sig.get("pm") or ""),
        str(sig.get("status") or ""),
        str(sig.get("mode") or ""),
    ]).upper()
    if ("0B_BTC_FVG1H" in _meta_blob) or ("BTC 1H FVG" in _meta_blob):
        no_be = False
        be_trig_r = 1.5
        rr_tgt = 3.5
        ttl_override_h = 72.0
    elif ("0C_BTC_FVG4H" in _meta_blob) or ("BTC 4H FVG" in _meta_blob):
        no_be = True
        rr_tgt = 3.0
        ttl_override_h = 144.0
    elif ("0A_BTC_SW4H" in _meta_blob) or (("BTCUSDT" in _meta_blob) and ("4H СВИНГ-ПРОБОЙ" in _meta_blob)):
        no_be = False
        be_trig_r = 1.2
        rr_tgt = 2.0
        ttl_override_h = 96.0
    elif ("FVG" in _meta_blob) or ("S2_4H" in _meta_blob):
        no_be = True
        rr_tgt = 3.5
        ttl_override_h = 72.0
    elif ("1B_BEAR_SNAP_1H" in _meta_blob) or ("BEAR_SNAP" in _meta_blob) or ("SNAPBACK 1H" in _meta_blob):
        no_be = True
        rr_tgt = 2.5
        ttl_override_h = 48.0
    elif ("1C_BEAR_SWEEP_4H" in _meta_blob) or ("BEAR_SWEEP" in _meta_blob) or ("4H SWEEP" in _meta_blob):
        no_be = False
        be_trig_r = 1.2
        rr_tgt = 2.5
        ttl_override_h = 96.0
    elif ("(E1)" in _meta_blob) or ("E1_LONG" in _meta_blob) or ("БАЗА E1" in _meta_blob):
        no_be = True
        rr_tgt = 3.0
        ttl_override_h = 96.0
    elif "БЕЗ БУ" in _meta_blob:
        no_be = True


    if ttl_override_h > 0:
        ttl_ms = int(ttl_override_h * 3600 * 1000)
        ready_ttl_ms = int(max(12.0, ttl_override_h / 2.0) * 3600 * 1000)
    elif "15" in tf:
        ttl_ms = 24 * 3600 * 1000
        ready_ttl_ms = 12 * 3600 * 1000
    elif "4H" in tf:
        ttl_ms = 72 * 3600 * 1000
        ready_ttl_ms = 36 * 3600 * 1000
    else:
        ttl_ms = 48 * 3600 * 1000
        ready_ttl_ms = 24 * 3600 * 1000


    # Точный расчёт SL/TP: если переданы точные stopP/tpP — используем их без потери точности от округления stopPct
    raw_stop_p = float(sig.get("stopP") or 0.0)
    if raw_stop_p > 0.0 and ((is_long and raw_stop_p < entry) or ((not is_long) and raw_stop_p > entry)):
        sl_price = raw_stop_p
        risk = abs(entry - sl_price)
    else:
        risk = entry * (stop_pct / 100.0)
        sl_price = (entry - risk) if is_long else (entry + risk)
    if risk <= 0.0:
        return "\u26aa Нет ТВХ/SL"

    raw_tp_p = float(sig.get("tpP") or 0.0)
    if raw_tp_p > 0.0 and ((is_long and raw_tp_p > entry) or ((not is_long) and raw_tp_p < entry)):
        tp_price = raw_tp_p
    else:
        tp_price = (entry + rr_tgt * risk) if is_long else (entry - rr_tgt * risk)


    # Строгий Zero-Lookahead старт: начинаем проверку только со следующей свечи ПОСЛЕ появления сигнала
    end_t = first_ts + ttl_ms


    bars = [b for b in (candles or []) if b.get("t", 0) > first_ts and b.get("t", 0) <= end_t]
    bars.sort(key=lambda x: x["t"])


    if not bars:
        elapsed_ms = max(0, now_ms - first_ts)
        if is_ready and elapsed_ms >= ready_ttl_ms:
            return "\u26aa НЕ АКТИВИРОВАН"
        if elapsed_ms >= ttl_ms:
            return "\u23f1 ИСТЁК (нет свечей)"
        return "\u23f3 Ждёт ТВХ" if is_ready else "\u23f3 Ждёт свечу"


    activated = not is_ready
    max_r = 0.0
    hit_be = False
    last_close = entry
    rr_lbl = f"{rr_tgt:.0f}R" if abs(rr_tgt - round(rr_tgt)) < 0.01 else f"{rr_tgt:.1f}R"


    for b in bars:
        h, l, c, bt = b["h"], b["l"], b["c"], b["t"]
        last_close = c
        if not activated:
            if bt > first_ts + ready_ttl_ms:
                return "\u26aa НЕ АКТИВИРОВАН"
            if l <= entry <= h:
                activated = True
            continue


        eff_sl = entry if hit_be else sl_price
        if is_long:
            sl_hit = (l <= eff_sl)
            tp_hit = (h >= tp_price)
            bar_fav_r = (h - entry) / risk
        else:
            sl_hit = (h >= eff_sl)
            tp_hit = (l <= tp_price)
            bar_fav_r = (entry - l) / risk


        # ЖЁСТКОЕ ПРАВИЛО SL-FIRST: если в одной свече задело и активный SL (или БУ), и TP -> сначала SL/БУ!
        if sl_hit:
            if hit_be:
                return f"\U0001f7e1 БУ 0R (макс +{max_r:.1f}R)"
            if max_r >= 0.3:
                return f"\u274c СТОП -1R (макс +{max_r:.1f}R)"
            return "\u274c СТОП (-1R)"


        if bar_fav_r > max_r:
            max_r = bar_fav_r
        if (not no_be) and max_r >= be_trig_r:
            hit_be = True


        if tp_hit:
            if max_r >= rr_tgt + 0.2:
                return f"\u2705 TP +{rr_lbl} (макс +{max_r:.1f}R)"
            return f"\u2705 TP (+{rr_lbl})"


    elapsed_ms = max(0, now_ms - first_ts)
    if not activated:
        if elapsed_ms >= ready_ttl_ms:
            return "\u26aa НЕ АКТИВИРОВАН"
        return "\u23f3 Ждёт ТВХ"


    cur_r = ((last_close - entry) / risk) if is_long else ((entry - last_close) / risk)
    if elapsed_ms >= ttl_ms:
        return f"\u23f1 ИСТЁК ({cur_r:+.1f}R | макс +{max_r:.1f}R)"
    if hit_be:
        return f"\u23f3 В работе {cur_r:+.1f}R (БУ+ | макс +{max_r:.1f}R)"
    return f"\u23f3 В работе ({cur_r:+.1f}R | макс +{max_r:.1f}R)"




def evaluate_pending_signals(pending_list: list, rr_target: float = 2.0) -> dict:
    """Параллельно загружает свечи 15m (+1h для >46ч) для открытых сигналов из Истории и проверяет их отработку."""
    results = {}
    if not pending_list:
        return results
    now_ms = int(time.time() * 1000)
    by_sym = {}
    for sig in pending_list[:60]:
        if not isinstance(sig, dict):
            continue
        sym = str(sig.get("sym") or "").strip().upper()
        ek = str(sig.get("evalKey") or "").strip()
        if not sym or not ek:
            continue
        by_sym.setdefault(sym, []).append(sig)


    def _eval_sym(item):
        sym, sigs = item
        out_local = {}
        try:
            min_ts = min(int(s.get("firstTsMs") or now_ms) for s in sigs)
            age_h = max(0.0, (now_ms - min_ts) / 3600000.0)
            c15, f15 = fetch_klines(sym, "15m", 200, return_forming=True)
            bars = list(c15 or [])
            if f15:
                bars.append(f15)
            if age_h > 46.0:
                c1h, f1h = fetch_klines(sym, "1h", 160, return_forming=True)
                h_bars = list(c1h or [])
                if f1h:
                    h_bars.append(f1h)
                min_15_t = bars[0]["t"] if bars else now_ms
                older = [b for b in h_bars if b["t"] < min_15_t]
                bars = older + bars
            for s in sigs:
                ek = str(s.get("evalKey") or "")
                out_local[ek] = evaluate_one_signal(s, bars, now_ms, rr_target=rr_target)
        except Exception as e:
            print(f"Auto-eval error for {sym}: {e}")
        return out_local


    with ThreadPoolExecutor(max_workers=6) as ex:
        for part in ex.map(_eval_sym, by_sym.items()):
            results.update(part)
    print(f"Auto-eval checked {len(results)} signals across {len(by_sym)} symbols")
    return results




def post_webhook_with_retry(payload):
    if not WEBHOOK_URL:
        return
    for attempt in range(4):
        try:
            r = get_session().post(WEBHOOK_URL, json=payload, timeout=45)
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
    """Адаптивный 5-дневный ATR (Модель C R&D: чистый H-L + робастный MAD по 30 закрытым дням).
    Автоматически подстраивает коридор нормального бара под характер каждого инструмента
    (крипта / ETF / акции), исключая паранормальные и мелкие бары + выходные TradFi."""
    if not c1d or len(c1d) < 7:
        return 0.0
    closed_cnt = len(c1d) - 1
    valid_hls = []
    for i in range(0, closed_cnt):
        bar = c1d[i]
        if is_tradfi and bar.get("t", 0) > 0:
            wd = datetime.fromtimestamp(bar["t"] / 1000.0, tz=timezone.utc).weekday()
            if wd >= 5:  # Сб/Вс исключаем из расчёта базового 5D ATR для акций/ETF
                continue
        hl = bar["h"] - bar["l"]
        if hl > 0:
            valid_hls.append(hl)
    if len(valid_hls) < 5:
        return 0.0
    ref = valid_hls[-30:]
    sr = sorted(ref)
    mid = len(sr) // 2
    med = sr[mid] if len(sr) % 2 == 1 else (sr[mid - 1] + sr[mid]) / 2.0
    if med <= 0:
        return 0.0
    devs = sorted(abs(x - med) for x in ref)
    dmid = len(devs) // 2
    mad = (devs[dmid] if len(devs) % 2 == 1 else (devs[dmid - 1] + devs[dmid]) / 2.0) * 1.4826
    lo_floor = med * lo_m
    hi_ceil = med * hi_m
    lo = max(lo_floor, med - 1.25 * mad) if mad > 0 else lo_floor
    hi = min(hi_ceil, med + 1.25 * mad) if mad > 0 else hi_ceil
    clean = []
    for hl in reversed(valid_hls):
        if len(clean) >= 5:
            break
        if lo <= hl <= hi:
            clean.append(hl)
    if len(clean) < 5:
        # Добираем строго до 5 стандартных баров в коридоре [lo_m*med, hi_m*med]
        clean = [hl for hl in reversed(valid_hls) if lo_floor <= hl <= hi_ceil][:5]
    if len(clean) < 5:
        return 0.0
    return sum(clean) / 5.0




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




def luxalgo_swing_trend(candles, size: int = 35) -> str:
    """Точный LuxAlgo SMC leg(size) + close BOS/CHoCH (Zero-Lookahead, 0 EMA) — победитель комиссии на 4H."""
    n = len(candles)
    if n < size + 5:
        return "FLAT"
    hi = [x["h"] for x in candles]
    lo = [x["l"] for x in candles]
    cl = [x["c"] for x in candles]
    cur_leg = 0
    sh = None
    sl = None
    sh_x = True
    sl_x = True
    bias = "FLAT"
    for i in range(size, n):
        w_hi = max(hi[i - size + 1: i + 1])
        w_lo = min(lo[i - size + 1: i + 1])
        new_leg = cur_leg
        if hi[i - size] > w_hi:
            new_leg = 0
        elif lo[i - size] < w_lo:
            new_leg = 1
        if new_leg != cur_leg:
            if new_leg == 0:
                sh = hi[i - size]
                sh_x = False
            else:
                sl = lo[i - size]
                sl_x = False
            cur_leg = new_leg
        if (not sh_x) and (sh is not None) and cl[i] > sh:
            sh_x = True
            bias = "UP"
        elif (not sl_x) and (sl is not None) and cl[i] < sl:
            sl_x = True
            bias = "DOWN"
    return bias




def sancho_smc_trend(candles, lr: int = 3, require_fvg: bool = True, wick_break: bool = True) -> str:
    """Модель SanchoDT (Сильные/Слабые свинги + обязательный FVG-имбаланс при истинном сломе, Zero-Lookahead, 0 EMA).
    Победитель комиссии на 1D (lr=3, wick+FVG), 1H (lr=3, wick+FVG) и 15M (lr=2, close+FVG)."""
    n = len(candles)
    if n < lr * 2 + 5:
        return "FLAT"
    hi = [x["h"] for x in candles]
    lo = [x["l"] for x in candles]
    cl = [x["c"] for x in candles]
    last_sh = None
    last_sl = None
    strong_hl = None
    strong_lh = None
    bias = "FLAT"
    for i in range(lr * 2, n):
        p = i - lr
        if hi[p] >= max(hi[p - lr: i + 1]):
            last_sh = hi[p]
            if bias == "DOWN":
                strong_lh = hi[p]
        if lo[p] <= min(lo[p - lr: i + 1]):
            last_sl = lo[p]
            if bias == "UP":
                strong_hl = lo[p]
        has_bull_fvg = False
        has_bear_fvg = False
        for k in range(max(2, i - 2), i + 1):
            if lo[k] > hi[k - 2]:
                has_bull_fvg = True
            if hi[k] < lo[k - 2]:
                has_bear_fvg = True
        px_up = hi[i] if wick_break else cl[i]
        px_dn = lo[i] if wick_break else cl[i]
        up_lvl = strong_lh if (bias == "DOWN" and strong_lh is not None) else last_sh
        dn_lvl = strong_hl if (bias == "UP" and strong_hl is not None) else last_sl
        if (up_lvl is not None) and px_up > up_lvl:
            if (not require_fvg) or has_bull_fvg or bias == "UP":
                bias = "UP"
                strong_hl = last_sl
                last_sh = None
                strong_lh = None
        elif (dn_lvl is not None) and px_dn < dn_lvl:
            if (not require_fvg) or has_bear_fvg or bias == "DOWN":
                bias = "DOWN"
                strong_lh = last_sh
                last_sl = None
                strong_hl = None
    return bias




def smc_trend_side(candles, tf_code: str = "4H", side: str = "SHORT") -> str:
    """АСИММЕТРИЧНЫЙ движок структуры LuxAlgo x SanchoDT (ZERO EMA, ZERO LOOKAHEAD):
    Откалиброван раздельно для растущего рынка (LONG) и падающего рынка (SHORT) по всем 468 инструментам:
    - 1D LONG:  SanchoDT 5-bar (lr=2, wick+FVG)        [PF 2.34, SL 33.3%, OOS ∞]
    - 1D SHORT: LuxAlgo Swing leg(5) [close]           [PF 3.21, SL 33.3%, OOS PF 7.97]
    - 4H LONG:  SanchoDT 5-bar (lr=2, wick+FVG)        [быстрый разворот с FVG-фильтром]
    - 4H SHORT: LuxAlgo Swing leg(35->20->10) [close]  [мин. пила 0.49%, без ложных выносов]
    - 1H:       SanchoDT 7-bar (lr=3, wick+FVG)        [единственный положительный Edge на 1H]
    - 15M:      SanchoDT 5-bar (lr=2, close+FVG)       [пила 1.76% — в 3.4x чище без FVG]"""
    tf = str(tf_code or "4H").upper()
    is_l = (str(side or "SHORT").upper() == "LONG")
    if tf == "1D":
        if is_l:
            return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=True)
        for sz in (5, 3):
            if len(candles) >= sz + 6:
                b = luxalgo_swing_trend(candles, size=sz)
                if b != "FLAT":
                    return b
        return sancho_smc_trend(candles, lr=3, require_fvg=True, wick_break=True)
    if tf == "4H":
        if is_l:
            return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=True)
        for sz in (35, 20, 10):
            if len(candles) >= sz + 6:
                b = luxalgo_swing_trend(candles, size=sz)
                if b != "FLAT":
                    return b
        return "FLAT"
    if tf == "1H":
        return sancho_smc_trend(candles, lr=3, require_fvg=True, wick_break=True)
    return sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=False)




def _ext_pd_pos(candles, lookback: int = 40) -> float:
    """Позиция закрытия внутри внешнего диапазона 4H (0.0=лоу, 1.0=хай; Zero-Lookahead)."""
    if not candles or len(candles) < 20:
        return 0.5
    slc = candles[-lookback:]
    hi = max(x["h"] for x in slc)
    lo = min(x["l"] for x in slc)
    if hi <= lo:
        return 0.5
    return (candles[-1]["c"] - lo) / (hi - lo)




def minor_structure_tag(candles, side: str = "SHORT") -> str:
    """Майнер-структура SanchoDT (5-bar lr=2 + FVG): показывает синхронизацию внутренней структуры с внешней Swing-структурой."""
    m = sancho_smc_trend(candles, lr=2, require_fvg=True, wick_break=True)
    want = "UP" if str(side).upper() == "LONG" else "DOWN"
    if m == want:
        return f"Minor:{m}\u2705"
    if m == "FLAT":
        return "Minor:FLAT"
    return f"Sub:{m}\u26a0"




def smc_trend_from_klines(candles, tf_code: str = "4H") -> str:
    return smc_trend_side(candles, tf_code=tf_code, side="SHORT")




def trend_from_klines(candles, fast: int = 9, slow: int = 21) -> str:
    """Обёртка совместимости -> адаптированный LuxAlgo x SanchoDT по ТФ (4H если slow>=40, иначе 1H)."""
    return smc_trend_from_klines(candles, "4H" if slow >= 40 else "1H")




def get_context_4h1d(c1d, c4h, lo_m: float = 0.5, hi_m: float = 2.0, is_tradfi: bool = False):
    """Быстрый контекст по 1D+4H без запроса 1H (экономит ~400 HTTP-запросов Bitunix без единого пропуска)."""
    if (not c1d) or (not c4h) or len(c1d) < 7 or len(c4h) < 10:
        return None
    d1_bars = c1d[:-1] if len(c1d) >= 12 else c1d
    d1_up_smc = (smc_trend_side(d1_bars, "1D", "LONG") == "UP")
    d1_dn_smc = (smc_trend_side(d1_bars, "1D", "SHORT") == "DOWN")
    a1d = calc_clean_daily_atr5(c1d, lo_m, hi_m, is_tradfi=is_tradfi)
    day_bar = c1d[-1]
    is_cur_utc_day = (int(day_bar.get("t", 0)) // 86400000) == (int(time.time()) // 86400)
    today_tr = max(0.0, day_bar["h"] - day_bar["l"]) if is_cur_utc_day else 0.0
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
    return {"atrPct": atr_pct, "atr5d": a1d, "todayTr": today_tr, "atrTxt": atr_txt, "d1Up": d1_up_smc, "d1Dn": d1_dn_smc, "pos4": pos4}




def get_context(price: float, c1d, c4h, c1h, lo_m: float = 0.5, hi_m: float = 2.0, is_tradfi: bool = False):
    if (not c1d) or (not c4h) or (not c1h) or len(c1d) < 7 or len(c4h) < 10 or len(c1h) < 22:
        return None
    d1_bars = c1d[:-1] if len(c1d) >= 12 else c1d
    d1_up_smc = (smc_trend_side(d1_bars, "1D", "LONG") == "UP")
    d1_dn_smc = (smc_trend_side(d1_bars, "1D", "SHORT") == "DOWN")
    a1d = calc_clean_daily_atr5(c1d, lo_m, hi_m, is_tradfi=is_tradfi)
    day_bar = c1d[-1]
    is_cur_utc_day = (int(day_bar.get("t", 0)) // 86400000) == (int(time.time()) // 86400)
    today_tr = max(0.0, day_bar["h"] - day_bar["l"]) if is_cur_utc_day else 0.0
    if a1d <= 0:
        return None
    atr_pct = (today_tr / a1d) * 100.0
    atr_txt = f"{int(round(atr_pct))}% ({fmt_atr_num(today_tr)}/{fmt_atr_num(a1d)})"
    h1_smc = smc_trend_from_klines(c1h, "1H")
    a1h = calc_atr(c1h, 14)[-1]
    lb4 = c4h[-25:]
    hi4, lo4 = max(x["h"] for x in lb4), min(x["l"] for x in lb4)
    if hi4 <= lo4 or a1h <= 0:
        return None  # Мёртвый/плоский график — отсеиваем без подмены pos4=0.5!
    pos4 = (price - lo4) / (hi4 - lo4)
    b_slice = c1h[-7:-1]
    base1h = (max(x["h"] for x in b_slice) - min(x["l"] for x in b_slice)) <= (a1h * 1.65)
    return {"atrPct": atr_pct, "atr5d": a1d, "todayTr": today_tr, "atrTxt": atr_txt, "d1Up": d1_up_smc, "d1Dn": d1_dn_smc, "h1Up": h1_smc == "UP", "h1Dn": h1_smc == "DOWN", "pos4": pos4, "base1h": base1h}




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
    if price <= 0:
        return None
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
    if price <= 0:
        return None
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
    if price <= 0:
        return None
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
        if sw_hi is not None and (not sw_hi_cr) and c[i - 1] <= sw_hi and c[i] > sw_hi:
            sw_hi_cr = True; sw_bias = 1
        if sw_lo is not None and (not sw_lo_cr) and c[i - 1] >= sw_lo and c[i] < sw_lo:
            sw_lo_cr = True; sw_bias = -1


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
                if 0.8 <= sp <= 5.5:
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
                if 0.8 <= sp <= 5.5:
                    res["shortIntChoch"] = {"price": c[i], "lvl": in_lo, "stopP": stp, "stopPct": sp}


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
                        if 0.8 <= sp <= 5.5:
                            res["shortObRetest"] = {"price": c[i], "lvl": ob["lo"], "stopP": stp, "stopPct": sp}
                    continue
            new_obs.append(ob)
        int_obs = new_obs
    res["swBias"] = sw_bias
    return res




# ==================== v26.0 DUAL-FUNNEL MTF PRO (E1_LONG_BASE 1H + S2_4H_SWING FVG 1H) ====================

def _closed_d1_bars_v26(c1d: list) -> list:
    """Возвращает только закрытые D1 свечи (исключает незакрытый текущий UTC-день, Zero-Lookahead)."""
    if not c1d:
        return []
    today_utc_ms = int(time.time() // 86400) * 86400 * 1000
    if len(c1d) >= 2 and int(c1d[-1].get("t", 0)) >= today_utc_ms:
        return c1d[:-1]
    return c1d


def btc_d1_macro_state(c1d: list) -> dict:
    """Макро-режим BTC D1 по закрытым дневкам: EMA10 vs EMA21 + закрытие выше/ниже EMA21."""
    closed = _closed_d1_bars_v26(c1d)
    if len(closed) < 23:
        return {"d1_up": False, "d1_dn_2d": False, "dn_days": 0}
    closes = [b["c"] for b in closed]
    e10 = calc_ema(closes, 10)
    e21 = calc_ema(closes, 21)
    d1_up = bool(e10[-1] > e21[-1] and closes[-1] > e21[-1])
    dn_days = 0
    for i in range(len(closed) - 1, -1, -1):
        if e10[i] < e21[i] and closes[i] < e21[i]:
            dn_days += 1
        else:
            break
    return {"d1_up": d1_up, "d1_dn_2d": dn_days >= 2, "dn_days": dn_days}


def btc_1h_trend_ema(c1h: list) -> str:
    """Тренд BTC 1H по EMA20/EMA50 (UP / DOWN / FLAT)."""
    if not c1h or len(c1h) < 52:
        return "FLAT"
    closes = [b["c"] for b in c1h]
    e20 = calc_ema(closes, 20)[-1]
    e50 = calc_ema(closes, 50)[-1]
    c = closes[-1]
    if e20 > e50 and c > e50:
        return "UP"
    if e20 < e50 and c < e50:
        return "DOWN"
    return "FLAT"


def coin_d1_ema_up(c1d: list) -> bool:
    """Фильтр D1 UP монеты (закрытая дневка: EMA10 > EMA21 и close > EMA21)."""
    closed = _closed_d1_bars_v26(c1d)
    if len(closed) < 23:
        return False
    closes = [b["c"] for b in closed]
    e10 = calc_ema(closes, 10)[-1]
    e21 = calc_ema(closes, 21)[-1]
    return bool(e10 > e21 and closes[-1] > e21)


def luxalgo_4h_swing_bias(candles: list, swing_len: int = 25) -> int:
    """Точный LuxAlgo Swing Bias на 4H (swing_len=25): +1 BULLISH, -1 BEARISH, 0 NEUTRAL."""
    n = len(candles)
    if n < swing_len + 5:
        return 0
    leg = 0
    sw_hi, sw_lo = None, None
    sw_hi_x, sw_lo_x = False, False
    sw_bias = 0
    for i in range(swing_len, n):
        hi_win = max(candles[j]["h"] for j in range(i - swing_len + 1, i + 1))
        lo_win = min(candles[j]["l"] for j in range(i - swing_len + 1, i + 1))
        new_leg = leg
        if candles[i - swing_len]["h"] > hi_win:
            new_leg = 0
        elif candles[i - swing_len]["l"] < lo_win:
            new_leg = 1
        if new_leg != leg:
            leg = new_leg
            if leg == 0:
                sw_hi = candles[i - swing_len]["h"]
                sw_hi_x = False
            else:
                sw_lo = candles[i - swing_len]["l"]
                sw_lo_x = False
        c = candles[i]["c"]
        if sw_hi is not None and (not sw_hi_x) and c > sw_hi:
            sw_bias = 1
            sw_hi_x = True
        if sw_lo is not None and (not sw_lo_x) and c < sw_lo:
            sw_bias = -1
            sw_lo_x = True
    return sw_bias


def analyze_luxalgo_fvg_short_1h(candles: list, swing_len: int = 50):
    """
    Воронка SHORT v26.0 (S2_4H_SWING -> 1H LuxAlgo Bearish FVG Retest in Premium):
    - 1H LuxAlgo Swing(50) bias == -1
    - Цена в Premium-зоне: close >= (trail_top + trail_bot) / 2
    - Медвежья свеча закрытия (c < o) с ретестом немитигированного Bearish FVG (возраст 2..72 баров)
    - Стоп: top FVG + 0.1 * ATR14 (0.6%..3.8%), TP: RR 1:3.5, БЕЗ БУ, TTL 72ч
    """
    n = len(candles)
    if n < swing_len + 10:
        return None
    a14 = calc_atr(candles, 14)
    if not a14 or len(a14) < n:
        return None

    leg = 0
    sw_hi, sw_lo = None, None
    sw_hi_x, sw_lo_x = False, False
    sw_bias = 0
    trail_top, trail_bot = None, None
    bear_fvgs = []

    for i in range(n):
        h_i, l_i, c_i = candles[i]["h"], candles[i]["l"], candles[i]["c"]
        if i >= swing_len:
            hi_win = max(candles[j]["h"] for j in range(i - swing_len + 1, i + 1))
            lo_win = min(candles[j]["l"] for j in range(i - swing_len + 1, i + 1))
            new_leg = leg
            if candles[i - swing_len]["h"] > hi_win:
                new_leg = 0
            elif candles[i - swing_len]["l"] < lo_win:
                new_leg = 1
            if new_leg != leg:
                leg = new_leg
                if leg == 0:
                    sw_hi = candles[i - swing_len]["h"]
                    sw_hi_x = False
                    trail_top = sw_hi
                else:
                    sw_lo = candles[i - swing_len]["l"]
                    sw_lo_x = False
                    trail_bot = sw_lo
            if trail_top is not None and h_i > trail_top:
                trail_top = h_i
            if trail_bot is not None and l_i < trail_bot:
                trail_bot = l_i
            if sw_hi is not None and (not sw_hi_x) and c_i > sw_hi:
                sw_bias = 1
                sw_hi_x = True
            if sw_lo is not None and (not sw_lo_x) and c_i < sw_lo:
                sw_bias = -1
                sw_lo_x = True

        # Митигация активных FVG на всех барах ДО последнего (на последнем проверяем вход)
        if i < n - 1:
            bear_fvgs = [g for g in bear_fvgs if h_i <= g["top"] and (i - g["idx"]) <= 75]
            if i >= 2 and candles[i]["h"] < candles[i - 2]["l"]:
                top_g = candles[i - 2]["l"]
                bot_g = candles[i]["h"]
                if top_g > bot_g:
                    bear_fvgs.append({"idx": i, "top": top_g, "bot": bot_g})

    i = n - 1
    if sw_bias != -1:
        return None
    if trail_top is None or trail_bot is None or trail_top <= trail_bot:
        return None
    cur = candles[i]
    o_i, h_i, l_i, c_i = cur["o"], cur["h"], cur["l"], cur["c"]
    eq = (trail_top + trail_bot) / 2.0
    if c_i < eq:
        return None
    if c_i >= o_i:
        return None

    matched = None
    for g in reversed(bear_fvgs):
        age = i - g["idx"]
        if 2 <= age <= 72 and h_i >= g["bot"] and h_i <= g["top"]:
            matched = (g, age)
            break
    if not matched:
        return None
    g, age = matched
    atr_cur = a14[i] if a14[i] > 0 else (h_i - l_i)
    stop_p = g["top"] + 0.1 * atr_cur
    if stop_p <= c_i or c_i <= 0:
        return None
    stop_pct = (stop_p - c_i) / c_i * 100.0
    if not (0.6 <= stop_pct <= 3.8):
        return None
    tp_p = c_i - 3.5 * (stop_p - c_i)
    pd_pos = (c_i - trail_bot) / (trail_top - trail_bot) * 100.0
    return {
        "price": c_i,
        "lvl": g["top"],
        "stopP": stop_p,
        "tpP": tp_p,
        "stopPct": stop_pct,
        "fvgAge": age,
        "pdPos": pd_pos,
    }


def analyze_e1_long_base_1h(c1h: list, a1d: float, btc_ret24: float):
    """
    Воронка LONG v26.0 (E1_LONG_BASE 1H):
    - 6-барная база 1H <= 0.45 * ATR_D1
    - Пробой 24ч максимума (close > hi24 и prev_close <= hi24)
    - Объём >= 1.5x avg20 и >= $10,000, тело >= 55%, RS_24h vs BTC >= +1.0%
    - Стоп: b_lo - 0.1 * ATR14(1H), 0.6%..3.5%, (price - stopP) >= 0.08 * ATR_D1
    - TP: RR 1:3.0, БЕЗ БУ, TTL 96ч
    """
    if (not c1h) or len(c1h) < 30 or (a1d is None) or a1d <= 0:
        return None
    a1h_arr = calc_atr(c1h, 14)
    if not a1h_arr or len(a1h_arr) < len(c1h):
        return None
    cur = c1h[-1]
    prev = c1h[-2]
    o_i, h_i, l_i, c_i, v_i = cur["o"], cur["h"], cur["l"], cur["c"], float(cur.get("v") or 0.0)
    if c_i <= o_i or h_i <= l_i or c_i <= 0:
        return None

    base = c1h[-7:-1]
    b_hi = max(x["h"] for x in base)
    b_lo = min(x["l"] for x in base)
    base_atr = (b_hi - b_lo) / a1d
    if base_atr > 0.45:
        return None

    hi24 = max(x["h"] for x in c1h[-25:-1])
    if not (c_i > hi24 and prev["c"] <= hi24):
        return None

    avg20 = sum(float(x.get("v") or 0.0) for x in c1h[-21:-1]) / 20.0
    if avg20 <= 0 or v_i < 1.5 * avg20 or v_i < 10000.0:
        return None

    body_ratio = (c_i - o_i) / (h_i - l_i)
    if body_ratio < 0.55:
        return None

    c_24_ago = c1h[-25]["c"]
    if c_24_ago <= 0:
        return None
    coin_ret24 = (c_i - c_24_ago) / c_24_ago * 100.0
    rs24 = coin_ret24 - float(btc_ret24 or 0.0)
    if rs24 < 1.0:
        return None

    a1h = a1h_arr[-1] if a1h_arr[-1] > 0 else (h_i - l_i)
    stop_p = b_lo - 0.1 * a1h
    if stop_p >= c_i or stop_p <= 0:
        return None
    stop_pct = (c_i - stop_p) / c_i * 100.0
    if not (0.6 <= stop_pct <= 3.5):
        return None
    if (c_i - stop_p) < 0.08 * a1d:
        return None
    tp_p = c_i + 3.0 * (c_i - stop_p)
    return {
        "price": c_i,
        "lvl": hi24,
        "stopP": stop_p,
        "tpP": tp_p,
        "stopPct": stop_pct,
        "volRatio": v_i / avg20,
        "rs24": rs24,
        "baseAtr": base_atr,
    }


def analyze_btc_fvg_1h_short(c1h: list, swing_len: int = 50, stop_lo: float = 0.5, stop_hi: float = 3.0, max_age: int = 24, pd_thresh: float = 0.5):
    """
    0B. BTC PRO 1H Bearish FVG Retest SHORT (v26.1, 180d +13.3R, PF 2.67, 30d +4.2R):
    - Медвежий FVG (gap >= 0.08%, возраст 1..24ч), ретест на последнем закрытом 1H баре
    - Закрытие в Premium (>= 50% диапазона 50 баров), медвежья свеча (c < o)
    - Стоп: max(fvg_hi, bar_h) * 1.0005 (0.5–3.0%), TP: RR 1:3.5, БУ +1.5R, TTL 72ч
    """
    n = len(c1h or [])
    if n < swing_len + 10:
        return None
    fvgs = []
    for i in range(2, n - 1):
        if c1h[i]["h"] < c1h[i - 2]["l"]:
            gap = (c1h[i - 2]["l"] - c1h[i]["h"]) / c1h[i]["c"] * 100.0 if c1h[i]["c"] > 0 else 0.0
            if gap >= 0.08:
                fvgs.append({"lo": c1h[i]["h"], "hi": c1h[i - 2]["l"], "i": i})
    cur_i = n - 1
    fvgs = [g for g in fvgs if 1 <= (cur_i - g["i"]) <= max_age]
    if not fvgs:
        return None
    bar = c1h[cur_i]
    if bar["c"] >= bar["o"] or bar["c"] <= 0:
        return None
    win = c1h[cur_i - swing_len + 1 : cur_i + 1]
    w_hi = max(x["h"] for x in win)
    w_lo = min(x["l"] for x in win)
    if w_hi <= w_lo:
        return None
    pd_pos = (bar["c"] - w_lo) / (w_hi - w_lo)
    if pd_pos < pd_thresh:
        return None
    for g in reversed(fvgs):
        if bar["h"] >= g["lo"] and bar["c"] < g["hi"]:
            ep = bar["c"]
            sp = max(g["hi"], bar["h"]) * 1.0005
            spct = (sp - ep) / ep * 100.0
            if stop_lo <= spct <= stop_hi:
                return {
                    "price": ep, "lvl": g["hi"], "stopP": sp,
                    "tpP": ep - 3.5 * (sp - ep), "stopPct": spct,
                    "fvgAge": cur_i - g["i"], "pdPos": pd_pos * 100.0
                }
    return None


def analyze_btc_fvg_4h_long(c4h: list, swing_len: int = 20, stop_lo: float = 0.5, stop_hi: float = 4.0, max_age: int = 18, pd_max: float = 0.55):
    """
    0C. BTC PRO 4H Bullish FVG Retest LONG (v26.1, 180d +7.1R, PF 2.60, 0 сделок в медвежке OOS):
    - Бычий FVG (возраст 1..18 баров 4H), ретест на последнем закрытом 4H баре
    - Закрытие в Discount (<= 55% диапазона 20 баров), бычья свеча (c > o)
    - Стоп: min(fvg_lo, bar_l) * 0.999 (0.5–4.0%), TP: RR 1:3.0, БЕЗ БУ, TTL 144ч
    """
    n = len(c4h or [])
    if n < swing_len + 10:
        return None
    fvgs = []
    for i in range(2, n - 1):
        if c4h[i]["l"] > c4h[i - 2]["h"]:
            fvgs.append({"lo": c4h[i - 2]["h"], "hi": c4h[i]["l"], "i": i})
    cur_i = n - 1
    fvgs = [g for g in fvgs if 1 <= (cur_i - g["i"]) <= max_age]
    if not fvgs:
        return None
    bar = c4h[cur_i]
    if bar["c"] <= bar["o"] or bar["c"] <= 0:
        return None
    win = c4h[cur_i - swing_len + 1 : cur_i + 1]
    w_hi = max(x["h"] for x in win)
    w_lo = min(x["l"] for x in win)
    if w_hi <= w_lo:
        return None
    pd_pos = (bar["c"] - w_lo) / (w_hi - w_lo)
    if pd_pos > pd_max:
        return None
    for g in reversed(fvgs):
        if bar["l"] <= g["hi"] and bar["c"] > g["lo"]:
            ep = bar["c"]
            sp = min(g["lo"], bar["l"]) * 0.999
            spct = (ep - sp) / ep * 100.0
            if stop_lo <= spct <= stop_hi:
                return {
                    "price": ep, "lvl": g["lo"], "stopP": sp,
                    "tpP": ep + 3.0 * (ep - sp), "stopPct": spct,
                    "fvgAge": cur_i - g["i"], "pdPos": pd_pos * 100.0
                }
    return None


def analyze_bear_snapback_1h(c1h: list, drop_bars: int = 24, drop_pct: float = -8.0, ema_dev_max: float = -1.5, close_pos_min: float = 0.65, lower_wick_min: float = 0.20, vol_mult: float = 1.8, stop_lo: float = 0.8, stop_hi: float = 4.5):
    """
    1B. КРИПТО LONG v26.2 — Oversold Snapback 1H (работает строго при BTC D1_DN):
    - 24ч падение до prev <= -8.0%, закрытие ниже EMA20 <= -1.5%
    - Бычья разворотная свеча (c > o): закрытие >= 65% диапазона, нижняя тень >= 20%
    - Объём >= 1.8x avg20 и >= $10,000
    - Стоп: min(bar_l, prev_l) - 0.1*ATR14(1H) (0.8–4.5%), TP: RR 1:2.5, БЕЗ БУ, TTL 48ч
    """
    if (not c1h) or len(c1h) < max(drop_bars + 5, 30):
        return None
    a1h_arr = calc_atr(c1h, 14)
    if not a1h_arr or len(a1h_arr) < len(c1h):
        return None
    ema20 = calc_ema([x["c"] for x in c1h], 20)
    if not ema20 or ema20[-1] <= 0:
        return None
    bar, prev = c1h[-1], c1h[-2]
    o_i, h_i, l_i, c_i, v_i = bar["o"], bar["h"], bar["l"], bar["c"], float(bar.get("v") or 0.0)
    if c_i <= o_i or h_i <= l_i or c_i <= 0:
        return None
    c_drop_ago = c1h[-1 - drop_bars]["c"]
    if c_drop_ago <= 0:
        return None
    ret24 = (prev["c"] - c_drop_ago) / c_drop_ago * 100.0
    if ret24 > drop_pct:
        return None
    dev_ema = (c_i - ema20[-1]) / ema20[-1] * 100.0
    if dev_ema > ema_dev_max:
        return None
    rng = h_i - l_i
    close_pos = (c_i - l_i) / rng
    lower_wick = (min(o_i, c_i) - l_i) / rng
    if close_pos < close_pos_min or lower_wick < lower_wick_min:
        return None
    avg20 = sum(float(x.get("v") or 0.0) for x in c1h[-21:-1]) / 20.0
    if avg20 <= 0 or v_i < vol_mult * avg20 or v_i < 10000.0:
        return None
    a1h = a1h_arr[-1] if a1h_arr[-1] > 0 else rng
    lvl = min(l_i, prev["l"])
    stop_p = lvl - 0.1 * a1h
    if stop_p >= c_i or stop_p <= 0:
        return None
    stop_pct = (c_i - stop_p) / c_i * 100.0
    if not (stop_lo <= stop_pct <= stop_hi):
        return None
    tp_p = c_i + 2.5 * (c_i - stop_p)
    return {
        "price": c_i, "lvl": lvl, "stopP": stop_p, "tpP": tp_p, "stopPct": stop_pct,
        "ret24": ret24, "devEma": dev_ema, "volRatio": v_i / avg20, "lowerWick": lower_wick * 100.0,
    }


def analyze_bear_sweep_4h(c4h: list, lb: int = 24, wick_min: float = 0.40, vol_mult: float = 1.5, drop24_max: float = -4.0, stop_lo: float = 0.6, stop_hi: float = 4.0):
    """
    1C. КРИПТО LONG v26.2 — 4H Liquidity Sweep (работает строго при BTC D1_DN, 0 доп. HTTP-запросов):
    - Снятие 24-барного лоу 4H (l < lvl, c > lvl, c >= o)
    - Нижняя тень >= 40% диапазона, 24ч падение <= -4.0%, объём >= 1.5x avg20 и >= $10,000
    - Стоп: bar_l - 0.1*ATR14(4H) (0.6–4.0%), TP: RR 1:2.5, БУ +1.2R, TTL 96ч
    """
    if (not c4h) or len(c4h) < max(lb + 5, 30):
        return None
    a4h_arr = calc_atr(c4h, 14)
    if not a4h_arr or len(a4h_arr) < len(c4h):
        return None
    bar = c4h[-1]
    o_i, h_i, l_i, c_i, v_i = bar["o"], bar["h"], bar["l"], bar["c"], float(bar.get("v") or 0.0)
    if c_i < o_i or h_i <= l_i or c_i <= 0:
        return None
    lvl = min(x["l"] for x in c4h[-lb - 1:-1])
    if not (l_i < lvl and c_i > lvl):
        return None
    rng = h_i - l_i
    lower_wick = (min(o_i, c_i) - l_i) / rng
    if lower_wick < wick_min:
        return None
    c_24_ago = c4h[-7]["c"]
    if c_24_ago <= 0:
        return None
    ret24 = (c_i - c_24_ago) / c_24_ago * 100.0
    if ret24 > drop24_max:
        return None
    avg20 = sum(float(x.get("v") or 0.0) for x in c4h[-21:-1]) / 20.0
    if avg20 <= 0 or v_i < vol_mult * avg20 or v_i < 10000.0:
        return None
    a4h = a4h_arr[-1] if a4h_arr[-1] > 0 else rng
    stop_p = l_i - 0.1 * a4h
    if stop_p >= c_i or stop_p <= 0:
        return None
    stop_pct = (c_i - stop_p) / c_i * 100.0
    if not (stop_lo <= stop_pct <= stop_hi):
        return None
    tp_p = c_i + 2.5 * (c_i - stop_p)
    return {
        "price": c_i, "lvl": lvl, "stopP": stop_p, "tpP": tp_p, "stopPct": stop_pct,
        "ret24": ret24, "volRatio": v_i / avg20, "lowerWick": lower_wick * 100.0,
    }


def fmt_vol_mb(v: float) -> str:
    """Форматирует объём в USD строго без кучи нулей: $1.25B / $45.2M / $420K."""
    try:
        x = float(v or 0.0)
    except Exception:
        return "$0"
    if x <= 0:
        return "$0"
    if x >= 1_000_000_000:
        return f"${x / 1_000_000_000:.2f}B"
    if x >= 100_000_000:
        return f"${x / 1_000_000:.0f}M"
    if x >= 1_000_000:
        return f"${x / 1_000_000:.1f}M"
    if x >= 1_000:
        return f"${x / 1_000:.0f}K"
    return f"${x:.0f}"




def _add_ex_vol(ext_tot: dict, by_ex: dict, sym: str, ex_name: str, v_usd: float):
    if v_usd <= 0 or not sym:
        return
    ext_tot[sym] = ext_tot.get(sym, 0.0) + v_usd
    d = by_ex.setdefault(sym, {})
    d[ex_name] = d.get(ex_name, 0.0) + v_usd




def load_coinalyze_markets():
    """1 запрос /v1/future-markets на старте: точная карта символов Binance (A) и Bybit (6) без угадывания!"""
    global _CZ_MARKETS
    _CZ_MARKETS = {}
    if (not COINALYZE_API_KEY) or _CZ_DISABLED:
        return 0, 0
    j = _cz_get("future-markets", {}, timeout=12)
    if not isinstance(j, list):
        return 0, 0
    cnt_bin = cnt_byb = 0
    for m in j:
        try:
            if not m.get("is_perpetual"):
                continue
            if str(m.get("quote_asset") or "").upper() != "USDT":
                continue
            ex_code = str(m.get("exchange") or "").upper()
            if ex_code not in ("A", "6"):
                continue
            base = str(m.get("base_asset") or "").upper()
            cz_sym = str(m.get("symbol") or "")
            if not base or not cz_sym:
                continue
            std_sym = base + "USDT"
            tag = "Bin" if ex_code == "A" else "Byb"
            _CZ_MARKETS.setdefault(std_sym, {})[tag] = cz_sym
            if tag == "Bin":
                cnt_bin += 1
            else:
                cnt_byb += 1
        except Exception:
            continue
    print(f"Coinalyze future-markets loaded: Binance={cnt_bin}, Bybit={cnt_byb}")
    return cnt_bin, cnt_byb




def fetch_ext_24h_volumes():
    """Параллельный 24ч объём в USD по 6 крупным биржам: OKX + Gate + Bitget + MEXC + KuCoin + Hyperliquid."""
    global _LIVE_EX_OK
    ext, by_ex = {}, {}


    def _f_okx():
        j = get_json("https://www.okx.com/api/v5/market/tickers?instType=SWAP", 10)
        rows = []
        if j and isinstance(j.get("data"), list) and len(j["data"]) > 50:
            for x in j["data"]:
                inst = str(x.get("instId") or "")
                if inst.endswith("-USDT-SWAP"):
                    try:
                        rows.append((inst.replace("-USDT-SWAP", "USDT"), float(x.get("volCcy24h") or 0) * float(x.get("last") or 0)))
                    except Exception:
                        pass
        return "OKX", rows


    def _f_gate():
        j = get_json("https://api.gateio.ws/api/v4/futures/usdt/tickers", 10)
        rows = []
        if isinstance(j, list) and len(j) > 50:
            for x in j:
                con = str(x.get("contract") or "")
                if con.endswith("_USDT"):
                    try:
                        rows.append((con.replace("_USDT", "USDT"), float(x.get("volume_24h_quote") or x.get("volume_24h_settle") or 0)))
                    except Exception:
                        pass
        return "Gate", rows


    def _f_bg():
        j = get_json("https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES", 10)
        rows = []
        if j and isinstance(j.get("data"), list) and len(j["data"]) > 20:
            for x in j["data"]:
                sym = str(x.get("symbol") or "").upper()
                if sym.endswith("USDT"):
                    try:
                        rows.append((sym, float(x.get("usdtVolume") or x.get("quoteVolume") or 0)))
                    except Exception:
                        pass
        return "Bitget", rows


    def _f_mexc():
        j = get_json("https://contract.mexc.com/api/v1/contract/ticker", 10)
        rows = []
        if j and isinstance(j.get("data"), list) and len(j["data"]) > 20:
            for x in j["data"]:
                con = str(x.get("symbol") or "")
                if con.endswith("_USDT"):
                    try:
                        rows.append((con.replace("_USDT", "USDT"), float(x.get("amount24") or 0)))
                    except Exception:
                        pass
        return "MEXC", rows


    def _f_kc():
        j = get_json("https://api-futures.kucoin.com/api/v1/contracts/active", 10)
        rows = []
        if j and isinstance(j.get("data"), list) and len(j["data"]) > 20:
            for x in j["data"]:
                s_raw = str(x.get("symbol") or "").upper()
                if s_raw.endswith("USDTM"):
                    base = s_raw[:-5]
                    if base == "XBT":
                        base = "BTC"
                    try:
                        rows.append((base + "USDT", float(x.get("turnoverOf24h") or 0)))
                    except Exception:
                        pass
        return "KuCoin", rows


    def _f_hl():
        rows = []
        try:
            r = get_session().post("https://api.hyperliquid.xyz/info", json={"type": "metaAndAssetCtxs"}, timeout=10)
            if r.status_code == 200:
                j = r.json()
                if isinstance(j, list) and len(j) >= 2 and isinstance(j[0], dict) and isinstance(j[1], list):
                    for u, c_obj in zip(j[0].get("universe") or [], j[1]):
                        nm = str(u.get("name") or "")
                        if not nm or ":" in nm:
                            continue
                        sym = ("1000" + nm[1:] + "USDT") if (nm.startswith("k") and len(nm) > 1 and nm[1:].isupper()) else (nm.upper() + "USDT")
                        try:
                            rows.append((sym, float(c_obj.get("dayNtlVlm") or 0)))
                        except Exception:
                            pass
        except Exception:
            pass
        return "Hyperliquid", rows


    ok_names = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(fn) for fn in (_f_okx, _f_gate, _f_bg, _f_mexc, _f_kc, _f_hl)]
        for f in as_completed(futs):
            try:
                nm, rows = f.result()
                if rows:
                    ok_names.append(nm)
                    for sym, v_usd in rows:
                        _add_ex_vol(ext, by_ex, sym, nm, v_usd)
            except Exception:
                pass


    _LIVE_EX_OK = sorted(ok_names)
    print(f"Ext 24h volumes loaded from {len(ok_names)}/6 exchanges: {ok_names}")
    return ext, by_ex, ("OKX" in ok_names and "Gate" in ok_names)




def _parse_bitget_candles(j, iv_sec: int = 3600):
    if not j or not isinstance(j.get("data"), list):
        return []
    out = []
    now_sec = int(time.time())
    for r in j["data"]:
        try:
            t_ms = int(r[0])
            if (t_ms // 1000) + iv_sec > now_sec:
                continue
            v_q = float(r[6]) if len(r) > 6 and float(r[6]) > 0 else (float(r[5]) * float(r[4]))
            out.append({"t": t_ms, "o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4]), "v": v_q})
        except Exception:
            pass
    out.sort(key=lambda x: x["t"])
    return out




def _cz_get(endpoint: str, params: dict, timeout: int = 8):
    """Потокобезопасный клиент Coinalyze API v1 (лимит 40 req/min, защита от 429/401)."""
    global _CZ_LAST_TS, _CZ_DISABLED
    if (not COINALYZE_API_KEY) or _CZ_DISABLED:
        return None
    p = dict(params)
    p["api_key"] = COINALYZE_API_KEY
    url = f"https://api.coinalyze.net/v1/{endpoint}"
    for attempt in range(2):
        with _CZ_LOCK:
            now = time.monotonic()
            wait = 1.65 - (now - _CZ_LAST_TS)
            if wait > 0:
                time.sleep(wait)
            _CZ_LAST_TS = time.monotonic()
        try:
            r = get_session().get(url, params=p, timeout=timeout)
            if r.status_code == 200:
                return r.json()
            if r.status_code == 401:
                _CZ_DISABLED = True
                print("Coinalyze API key rejected (401) — fallback to OKX+Gate+Bitget")
                return None
            if r.status_code == 429:
                ra = float(r.headers.get("Retry-After") or 3.0)
                time.sleep(min(ra, 6.0))
                if attempt == 0:
                    continue
                return None
            return None
        except Exception:
            return None
    return None




def _analyze_coinalyze_taker_cvd(hist: list):
    """Реальный Taker Buy/Sell CVD по полю bv (buy volume) и v (total volume) Coinalyze."""
    if not hist or len(hist) < 10:
        return "FLAT"
    cum = 0.0
    series = []
    for x in hist:
        try:
            v = float(x.get("v") or 0.0)
            bv = float(x.get("bv") or 0.0)
            if v <= 0:
                series.append(cum)
                continue
            delta = (2.0 * bv - v) if bv > 0 else 0.0
            cum += delta
            series.append(cum)
        except Exception:
            continue
    if len(series) < 8:
        return "FLAT"
    e_f = calc_ema(series, 5)
    e_s = calc_ema(series, 13)
    if e_f[-1] > e_s[-1]:
        return "UP"
    if e_f[-1] < e_s[-1]:
        return "DOWN"
    return "FLAT"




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




def _calc_adaptive_oi_wave(vals: list):
    """Измеряет реальную волну набора OI от локального минимума за последние <=18 баров (72ч на 4H) + 24ч (6 баров) + 12ч (3 бара) + 1 бар."""
    clean = [float(x) for x in vals if x is not None and float(x) > 0]
    if len(clean) < 4:
        return None
    cur = clean[-1]
    prev1 = clean[-2]
    v3 = clean[-4]
    v6 = clean[-7] if len(clean) >= 7 else clean[0]
    win = clean[-19:] if len(clean) >= 19 else clean
    min_v = min(win)
    min_idx = win.index(min_v)
    acc_bars = (len(win) - 1) - min_idx
    acc_pct = ((cur - min_v) / min_v * 100.0) if min_v > 0 else 0.0
    chg3 = ((cur - v3) / v3 * 100.0) if v3 > 0 else 0.0
    chg6 = ((cur - v6) / v6 * 100.0) if v6 > 0 else 0.0
    chg1 = ((cur - prev1) / prev1 * 100.0) if prev1 > 0 else 0.0
    return {"chg3": chg3, "chg6": chg6, "chg1": chg1, "accPct": acc_pct, "accBars": acc_bars}




def fetch_agg_oi_cvd(sym: str, tf_label: str, min_oi_chg: float = 0.25, fallback_p_up: bool = None, bitunix_cvd: str = "FLAT"):
    """Мультибиржевой OI + реальный Taker CVD + проверка объёма: Coinalyze (Binance+Bybit) + OKX + Gate + Bitget."""
    if _EXT_VOL_KNOWN and (sym not in _EXT_VOL_KNOWN) and (not COINALYZE_API_KEY):
        return None
    ckey = (sym, tf_label)
    with _OI_CACHE_LOCK:
        if ckey in _OI_CACHE:
            return _OI_CACHE[ckey]
    base = sym[:-4]
    okx_inst, gate_con = f"{base}-USDT-SWAP", f"{base}_USDT"
    okx_per = "15m" if tf_label == "15M" else ("4H" if tf_label == "4H" else "1H")
    gate_iv = "15m" if tf_label == "15M" else ("4h" if tf_label == "4H" else "1h")
    bg_iv = "15m" if tf_label == "15M" else ("4H" if tf_label == "4H" else "1H")
    iv_sec = 900 if tf_label == "15M" else (14400 if tf_label == "4H" else 3600)


    oi_chgs, oi1_chgs, oi24_chgs, acc_pcts, acc_bars_l, srcs = [], [], [], [], [], []
    p_votes, cvd_votes, ext_vrs = [], [], []
    if bitunix_cvd in ("UP", "DOWN"):
        cvd_votes.append(1 if bitunix_cvd == "UP" else -1)


    # 1. Coinalyze (Binance .A + Bybit .6): мировой OI + НАСТОЯЩИЙ Taker Buy/Sell CVD + Объём!
    if COINALYZE_API_KEY and (not _CZ_DISABLED):
        cz_iv = "15min" if tf_label == "15M" else ("4hour" if tf_label == "4H" else "1hour")
        now_s = int(time.time())
        t_from_oi = now_s - iv_sec * 22
        t_from_cvd = now_s - iv_sec * 24
        m_cz = _CZ_MARKETS.get(sym) or {}
        cz_list = [m_cz[k] for k in ("Bin", "Byb") if k in m_cz]
        if not cz_list and not _CZ_MARKETS:
            cz_list = [f"{base}USDT_PERP.A", f"{base}USDT.6"]
        if cz_list:
            cz_syms = ",".join(cz_list)
            j_cz_oi = _cz_get("open-interest-history", {"symbols": cz_syms, "interval": cz_iv, "from": t_from_oi, "to": now_s, "convert_to_usd": "false"})
            if isinstance(j_cz_oi, list):
                for entry in j_cz_oi:
                    hist = entry.get("history") or []
                    closed_h = [x for x in hist if int(x.get("t") or 0) + iv_sec <= now_s]
                    w_cz = _calc_adaptive_oi_wave([x.get("c") for x in closed_h])
                    if w_cz:
                        oi_chgs.append(w_cz["chg3"])
                        oi1_chgs.append(w_cz["chg1"])
                        oi24_chgs.append(w_cz["chg6"])
                        acc_pcts.append(w_cz["accPct"])
                        acc_bars_l.append(w_cz["accBars"])
                        tag_ex = "Bin" if str(entry.get("symbol", "")).endswith(".A") else "Byb"
                        srcs.append(tag_ex)
            j_cz_ohlcv = _cz_get("ohlcv-history", {"symbols": cz_syms, "interval": cz_iv, "from": t_from_cvd, "to": now_s})
            if isinstance(j_cz_ohlcv, list):
                for entry in j_cz_ohlcv:
                    hist = entry.get("history") or []
                    closed_h = [x for x in hist if int(x.get("t") or 0) + iv_sec <= now_s]
                    if len(closed_h) >= 4:
                        p_votes.append(1 if float(closed_h[-1].get("c") or 0) >= float(closed_h[-4].get("c") or 0) else -1)
                    if len(closed_h) >= 12:
                        t_cvd = _analyze_coinalyze_taker_cvd(closed_h)
                        if t_cvd in ("UP", "DOWN"):
                            cvd_votes.append(2 if t_cvd == "UP" else -2)
                        kc_cz = [{"v": float(x.get("v") or 0.0)} for x in closed_h]
                        vr_cz = _calc_vol_ratio(kc_cz)
                        if vr_cz is not None:
                            ext_vrs.append(vr_cz)
                        bars_24h = 6 if tf_label == "4H" else (24 if tf_label == "1H" else 96)
                        if len(closed_h) >= min(bars_24h, 6):
                            v24_cz = sum(float(x.get("v") or 0.0) * float(x.get("c") or 0.0) for x in closed_h[-bars_24h:])
                            if v24_cz > 0:
                                ex_nm = "Binance" if str(entry.get("symbol", "")).endswith(".A") else "Bybit"
                                with _OI_CACHE_LOCK:
                                    _CZ_VOL24.setdefault(sym, {})[ex_nm] = v24_cz


    # 2. OKX + Gate.io + Bitget (параллельно с коротким таймаутом/ретраем, без блокировки бюджета скана)
    with ThreadPoolExecutor(max_workers=5) as _ex_oi:
        _f_okx_oi = _ex_oi.submit(get_json, f"https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId={okx_inst}&period={okx_per}&limit=20", 5, 2)
        _f_gate_oi = _ex_oi.submit(get_json, f"https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract={gate_con}&interval={gate_iv}&limit=20", 5, 2)
        _f_okx_c = _ex_oi.submit(get_json, f"https://www.okx.com/api/v5/market/candles?instId={okx_inst}&bar={okx_per}&limit=20", 5, 2)
        _f_gate_c = _ex_oi.submit(get_json, f"https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract={gate_con}&interval={gate_iv}&limit=20", 5, 2)
        _f_bg_c = _ex_oi.submit(get_json, f"https://api.bitget.com/api/v2/mix/market/candles?symbol={sym}&productType=USDT-FUTURES&granularity={bg_iv}&limit=20", 5, 2)
        j_okx_oi = _f_okx_oi.result()
        j_gate_oi = _f_gate_oi.result()
        j_okx_c = _f_okx_c.result()
        j_gate_c = _f_gate_c.result()
        j_bg_c = _f_bg_c.result()


    if j_okx_oi and isinstance(j_okx_oi.get("data"), list) and len(j_okx_oi["data"]) >= 4:
        arr = list(reversed(j_okx_oi["data"]))
        w_okx = _calc_adaptive_oi_wave([r[1] for r in arr if len(r) > 1])
        if w_okx:
            oi_chgs.append(w_okx["chg3"])
            oi1_chgs.append(w_okx["chg1"])
            oi24_chgs.append(w_okx["chg6"])
            acc_pcts.append(w_okx["accPct"])
            acc_bars_l.append(w_okx["accBars"])
            srcs.append("OKX")
    if isinstance(j_gate_oi, list) and len(j_gate_oi) >= 4:
        w_gt = _calc_adaptive_oi_wave([x.get("open_interest") for x in j_gate_oi])
        if w_gt:
            oi_chgs.append(w_gt["chg3"])
            oi1_chgs.append(w_gt["chg1"])
            oi24_chgs.append(w_gt["chg6"])
            acc_pcts.append(w_gt["accPct"])
            acc_bars_l.append(w_gt["accBars"])
            srcs.append("Gate")


    if not oi_chgs:
        with _OI_CACHE_LOCK:
            _OI_CACHE[ckey] = None
        return None


    k_okx = _parse_okx_candles(j_okx_c)
    k_gate = _parse_gate_candles(j_gate_c, iv_sec)
    k_bg = _parse_bitget_candles(j_bg_c, iv_sec)


    for kc in (k_okx, k_gate, k_bg):
        if len(kc) >= 4:
            p_votes.append(1 if kc[-1]["c"] >= kc[-4]["c"] else -1)
        if len(kc) >= 15:
            cd = analyze_cvd(kc)["dir"]
            if cd in ("UP", "DOWN"):
                cvd_votes.append(1 if cd == "UP" else -1)
        vr = _calc_vol_ratio(kc)
        if vr is not None:
            ext_vrs.append(vr)


    if p_votes:
        p_up = sum(p_votes) >= 0
    elif fallback_p_up is not None:
        p_up = bool(fallback_p_up)
    else:
        return None


    agg_cvd = "UP" if sum(cvd_votes) > 0 else ("DOWN" if sum(cvd_votes) < 0 else "FLAT")
    ext_vol_r = round(sum(ext_vrs) / len(ext_vrs), 2) if ext_vrs else None
    vol_cnt = len(ext_vrs)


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
    oi24_chg = round(sum(oi24_chgs) / len(oi24_chgs), 2) if oi24_chgs else oi_chg
    acc_pct = round(sum(acc_pcts) / len(acc_pcts), 2) if acc_pcts else max(0.0, oi_chg)
    acc_bars = int(round(sum(acc_bars_l) / len(acc_bars_l))) if acc_bars_l else 3
    acc_h = acc_bars * (4 if tf_label == "4H" else (1 if tf_label == "1H" else 0.25))
    res_oi = {
        "oiChg": oi_chg, "oi1Chg": oi1_chg, "oi24Chg": oi24_chg,
        "accPct": acc_pct, "accBars": acc_bars, "accHours": int(round(acc_h)),
        "regime": regime, "src": "+".join(srcs),
        "aggCvd": agg_cvd, "extVolR": ext_vol_r, "volCnt": vol_cnt
    }
    with _OI_CACHE_LOCK:
        _OI_CACHE[ckey] = res_oi
    return res_oi




def main():
    t0 = time.time()
    cfg, pending_eval = load_sheet_config()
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
    show_b = bool(cfg.get("showGradeB", False))
    enable_tf_long = bool(cfg.get("enableTradfiLong", False))
    enable_st_long = bool(cfg.get("enableStocksLong", False))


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


    cz_bin_n, cz_byb_n = load_coinalyze_markets()
    ext_vol24, ext_by_ex, ext_both_ok = fetch_ext_24h_volumes()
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
    btc_4h = fetch_klines("BTCUSDT", "4h", 200)
    btc_1h = fetch_klines("BTCUSDT", "1h", 100)
    btc_15 = fetch_klines("BTCUSDT", "15m", 55) if btc_15m else []
    spy_1d = fetch_klines("SPYUSDT", "1d", 35)
    spy_1h = fetch_klines("SPYUSDT", "1h", 60) or fetch_klines("QQQUSDT", "1h", 60)
    spy_4h = fetch_klines("SPYUSDT", "4h", 60) or fetch_klines("QQQUSDT", "4h", 60)
    qqq_1h = fetch_klines("QQQUSDT", "1h", 60)
    qqq_4h = fetch_klines("QQQUSDT", "4h", 60)


    btc1h = smc_trend_side(btc_1h, "1H", "SHORT")
    btc4h = smc_trend_side(btc_4h, "4H", "SHORT")
    btc4h_long = smc_trend_side(btc_4h, "4H", "LONG")
    btc_macro = btc_d1_macro_state(btc_1d)
    btc_1h_ema = btc_1h_trend_ema(btc_1h)
    btc_ret24 = ((btc_1h[-1]["c"] - btc_1h[-25]["c"]) / btc_1h[-25]["c"] * 100.0) if (len(btc_1h) >= 25 and btc_1h[-25]["c"] > 0) else 0.0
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
    atr_cap_v23 = min(max_atr, 75.0)
    atr_cap_btc_v261 = min(max_atr, 85.0)
    atr_cap_crypto_v244 = min(max_atr, 90.0)
    max_stop_c4h = max_stop  # v25.3: уважаем B7 (стопы >4.5% дали -12.0R / PF 0.57 на живых сигналах)
    if (not is_toxic) and btc_1d and btc_4h and btc_1h and 0 <= btc_ctx["atrPct"] <= atr_cap_btc_v261:
        btc_oi_use = btc_agg_4h or btc_agg
        oi_reg = btc_oi_use["regime"] if btc_oi_use else "NONE"
        oi_tag = f"({btc_oi_use['src']} {btc_oi_use['oiChg']:+.2f}%)" if btc_oi_use else ""
        # 0A (v26.1): BTC 4H Свинг-пробой SHORT (180d: N=10, WR 60%, +9.4R, PF 16.93, DD 0.5R | RR 1:2.0, БУ +1.2R, TTL 96ч)
        if len(btc_4h) >= 40:
            brk = analyze_swing_break_4h("SHORT", btc_4h, 0.0, 2.0)
            if brk and not brk["mChop"] and btc_ctx["d1Dn"] and oi_reg != "LONG_LIQ":
                if btc_min_stop <= brk["stopPct"] <= max_stop:
                    be_b = round_price(brk["price"] - 1.2 * (brk["stopP"] - brk["price"]))
                    pl = [f"\U0001f6e1 [Риск 1.0R] \U0001f3c6 [0A_BTC_SW4H] Вход: Рынок | БУ +1.2R: {be_b} | TP 1:2.0 | TTL 96ч", "1D↓", minor_structure_tag(btc_4h, "SHORT"), f"Fib4H:{int(btc_ctx['pos4']*100)}%", f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{brk['stopPct']:.1f}%"] + ([btc_v1h_tag] if btc_v1h_tag else [])
                    if btc_oi_use and btc_oi_use.get("extVolR") is not None:
                        pl.insert(1, f"Объём:{btc_oi_use['extVolR']:.2f}x ({btc_oi_use.get('volCnt', 0)}б) | CVD:{btc_oi_use.get('aggCvd', 'FLAT')}")
                    if oi_reg == "NEW_SHORTS":
                        pl.insert(1, f"\U0001f525 BTC OI: NEW_SHORTS {oi_tag}")
                    live["BTC"].append({
                        "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": "4H", "mode": "\U0001f534 SHORT · ПРОБОЙ",
                        "status": "ВХОД: Рынок (0A 4H Свинг SHORT)", "rank": 1, "oiBoost": True,
                        "price": round_price(brk["price"]), "lvl": round_price(brk["lvl"]), "stopP": round_price(brk["stopP"]), "tpP": round_price(brk["tpP"]), "stopPct": round(brk["stopPct"], 2),
                        "distPct": 0.0, "pluses": ", ".join(pl), "minuses": "Чисто"
                    })

        # 0B (v26.1): BTC 1H FVG SHORT MTF (180d: N=19, WR 37%, +13.3R, PF 2.67, 30d +4.2R | RR 1:3.5, БУ +1.5R, TTL 72ч)
        if btc_macro["d1_dn_2d"] and (luxalgo_4h_swing_bias(btc_4h, swing_len=25) == -1) and len(btc_1h) >= 60:
            fvg_b = analyze_btc_fvg_1h_short(btc_1h, swing_len=50, stop_lo=0.5, stop_hi=3.0)
            if fvg_b:
                be_15 = round_price(fvg_b["price"] - 1.5 * (fvg_b["stopP"] - fvg_b["price"]))
                pl_b = [
                    f"\U0001f6e1 [Риск 1.0R] \U0001f3c6 [0B_BTC_FVG1H] D1 DN({btc_macro['dn_days']}d) + 4H Swing(25)↓ + 1H FVG Premium {fvg_b['pdPos']:.0f}% (age {fvg_b['fvgAge']}ч)",
                    f"БУ +1.5R: {be_15} | TP 1:3.5 | TTL 72ч",
                    f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{fvg_b['stopPct']:.1f}%"
                ] + ([btc_v1h_tag] if btc_v1h_tag else [])
                live["BTC"].append({
                    "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": "1H", "mode": "\U0001f534 SHORT · FVG",
                    "status": "ВХОД: Рынок (0B BTC 1H FVG SHORT)", "rank": 1, "oiBoost": True,
                    "price": round_price(fvg_b["price"]), "lvl": round_price(fvg_b["lvl"]), "stopP": round_price(fvg_b["stopP"]), "tpP": round_price(fvg_b["tpP"]), "stopPct": round(fvg_b["stopPct"], 2),
                    "distPct": 0.0, "pluses": ", ".join(pl_b), "minuses": "Чисто"
                })

        # 0C (v26.1): BTC 4H FVG LONG MTF (180d: N=9, WR 44%, +7.1R, PF 2.60, OOS медвежка 0 сделок | Риск 0.5R, RR 1:3.0, БЕЗ БУ, TTL 144ч)
        if btc_macro["d1_up"] and len(btc_4h) >= 35:
            fvg_l = analyze_btc_fvg_4h_long(btc_4h, swing_len=20, stop_lo=0.5, stop_hi=4.0)
            if fvg_l:
                pl_l = [
                    f"\u26a0\ufe0f [Риск 0.5R] \U0001f3c6 [0C_BTC_FVG4H] D1 UP + 4H FVG Discount {fvg_l['pdPos']:.0f}% (age {fvg_l['fvgAge']}б)",
                    "БЕЗ БУ | TP 1:3.0 | TTL 144ч",
                    f"ATR:{btc_ctx['atrTxt']}", f"Стоп:{fvg_l['stopPct']:.1f}%"
                ] + ([btc_v1h_tag] if btc_v1h_tag else [])
                live["BTC"].append({
                    "sym": "BTCUSDT", "qv": round(btc_qv), "vol1h": btc_v1h_val, "tf": "4H", "mode": "\U0001f7e2 LONG · FVG",
                    "status": "ВХОД: Рынок (0C BTC 4H FVG LONG)", "rank": 1, "oiBoost": True,
                    "price": round_price(fvg_l["price"]), "lvl": round_price(fvg_l["lvl"]), "stopP": round_price(fvg_l["stopP"]), "tpP": round_price(fvg_l["tpP"]), "stopPct": round(fvg_l["stopPct"], 2),
                    "distPct": 0.0, "pluses": ", ".join(pl_l), "minuses": "Чисто"
                })
    MAX_SCAN_SEC = 250.0


    def scan_crypto_one(p):
        if is_toxic:
            return "toxic", None, None
        if (time.time() - t0) >= MAX_SCAN_SEC:
            return "budget", None, None
        sym, qv = p["sym"], p["qv"]
        if sym == "BTCUSDT":
            return "ok", None, None  # BTCUSDT анализируется исключительно в 0. BTC PRO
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


        cl_sig, cs_sig = None, None
        c1h, c15 = None, None
        ctx = ctx4

        # v26.2 ADAPTIVE DUAL-REGIME: ленивые ворота (1H качаем ТОЛЬКО при открытых макро-воротах!)
        btc_d1_dn = bool(btc_macro["dn_days"] >= 1)
        long_gate = bool(btc_macro["d1_up"] and (btc_1h_ema != "DOWN") and coin_d1_ema_up(c1d) and (ctx4["atrPct"] <= 70.0))
        short_gate = bool(btc_macro["d1_dn_2d"] and (luxalgo_4h_swing_bias(c4h_full, swing_len=25) == -1))
        bear_long_1h_gate = False
        if btc_d1_dn and len(c4h_full) >= 10:
            _c4_cur = c4h_full[-1]["c"]
            _c4_prev = c4h_full[-2]["c"]
            _c4_ref6 = c4h_full[-7]["c"]
            _c4_ref7 = c4h_full[-8]["c"]
            _drop4_a = ((_c4_cur - _c4_ref6) / _c4_ref6 * 100.0) if _c4_ref6 > 0 else 0.0
            _drop4_b = ((_c4_prev - _c4_ref7) / _c4_ref7 * 100.0) if _c4_ref7 > 0 else 0.0
            if min(_drop4_a, _drop4_b) <= -5.5:
                bear_long_1h_gate = True

        # 1C. КРИПТО LONG (BTC D1_DN) — 4H Liquidity Sweep (0 доп. HTTP-запросов, RR 1:2.5, БУ +1.2R, TTL 96ч)
        sw4_bear = analyze_bear_sweep_4h(c4h_full) if btc_d1_dn else None

        if long_gate or short_gate or bear_long_1h_gate:
            c1h = fetch_klines(sym, "1h", 140)
            if not c1h:
                return "api_drop", None, None
        else:
            _bump_stat("saved_1h")
            if sw4_bear is None:
                return "ok", None, None

        # 1A. ВОРОНКА КРИПТО LONG (BTC D1_UP) — E1_LONG_BASE 1H (RR 1:3.0, БЕЗ БУ, TTL 96ч, Риск 0.5R)
        if long_gate and c1h and len(c1h) >= 30:
            a1d_val = float(ctx4.get("atr1d") or 0.0)
            if a1d_val <= 0.0:
                _a1d_arr = calc_atr(_closed_d1_bars_v26(c1d), 14)
                a1d_val = _a1d_arr[-1] if _a1d_arr else 0.0
            e1 = analyze_e1_long_base_1h(c1h, a1d_val, btc_ret24)
            if e1:
                cl_sig = {
                    "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ПРОБОЙ (E1)",
                    "status": "ВХОД: Рынок (1A 1H База E1)",
                    "rank": 1, "oiBoost": True, "warnBg": False,
                    "price": round_price(e1["price"]), "lvl": round_price(e1["lvl"]),
                    "stopP": round_price(e1["stopP"]), "tpP": round_price(e1["tpP"]),
                    "stopPct": round(e1["stopPct"], 2), "distPct": 0.0,
                    "pluses": f"⚠️ [Риск 0.5R] 🏆 [1A_E1_LONG_BASE 1H] База {e1['baseAtr']:.2f}*ATR_D1 | Пробой 24ч | Vol {e1['volRatio']:.1f}x | RS {e1['rs24']:+.1f}% | БЕЗ БУ | TP 1:3.0 | TTL 96ч | ATR:{ctx['atrTxt']}, Стоп:{e1['stopPct']:.1f}%",
                    "minuses": "Чисто"
                }

        # 1B. ВОРОНКА КРИПТО LONG (BTC D1_DN) — Oversold Snapback 1H (RR 1:2.5, БЕЗ БУ, TTL 48ч, Риск 0.5R)
        if (cl_sig is None) and bear_long_1h_gate and c1h and len(c1h) >= 30:
            sb1 = analyze_bear_snapback_1h(c1h)
            if sb1:
                cl_sig = {
                    "sym": sym, "qv": round(qv), "tf": "1H", "mode": "ЛП / ОТБОЙ (1B)",
                    "status": "ВХОД: Рынок (1B Snapback 1H)",
                    "rank": 1, "oiBoost": True, "warnBg": False,
                    "price": round_price(sb1["price"]), "lvl": round_price(sb1["lvl"]),
                    "stopP": round_price(sb1["stopP"]), "tpP": round_price(sb1["tpP"]),
                    "stopPct": round(sb1["stopPct"], 2), "distPct": 0.0,
                    "pluses": f"⚠️ [Риск 0.5R] 🏆 [1B_BEAR_SNAP_1H] BTC D1 DN({btc_macro['dn_days']}d) | Падение 24ч {sb1['ret24']:.1f}% | EMA20 {sb1['devEma']:.1f}% | Тень {sb1['lowerWick']:.0f}% | Vol {sb1['volRatio']:.1f}x | БЕЗ БУ | TP 1:2.5 | TTL 48ч | ATR:{ctx['atrTxt']}, Стоп:{sb1['stopPct']:.1f}%",
                    "minuses": "Контртренд BTC D1 DN (макс 0.5R)"
                }

        # 1C. ВОРОНКА КРИПТО LONG (BTC D1_DN) — 4H Liquidity Sweep (RR 1:2.5, БУ +1.2R, TTL 96ч, Риск 0.5R)
        if (cl_sig is None) and (sw4_bear is not None):
            be_1c = round_price(sw4_bear["price"] + 1.2 * (sw4_bear["price"] - sw4_bear["stopP"]))
            cl_sig = {
                "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ЛП / ОТБОЙ (1C)",
                "status": "ВХОД: Рынок (1C 4H Sweep)",
                "rank": 1, "oiBoost": True, "warnBg": False,
                "price": round_price(sw4_bear["price"]), "lvl": round_price(sw4_bear["lvl"]),
                "stopP": round_price(sw4_bear["stopP"]), "tpP": round_price(sw4_bear["tpP"]),
                "stopPct": round(sw4_bear["stopPct"], 2), "distPct": 0.0,
                "pluses": f"⚠️ [Риск 0.5R] 🏆 [1C_BEAR_SWEEP_4H] BTC D1 DN({btc_macro['dn_days']}d) | Снятие 24б лоу | Падение 24ч {sw4_bear['ret24']:.1f}% | Тень {sw4_bear['lowerWick']:.0f}% | Vol {sw4_bear['volRatio']:.1f}x | БУ +1.2R: {be_1c} | TP 1:2.5 | TTL 96ч | ATR:{ctx['atrTxt']}, Стоп:{sw4_bear['stopPct']:.1f}%",
                "minuses": "Контртренд BTC D1 DN (макс 0.5R)"
            }

        # 2. ВОРОНКА КРИПТО SHORT — S2_4H_SWING (D1+4H+1H FVG, RR 1:3.5, БЕЗ БУ, TTL 72ч, Риск 1.0R)
        if short_gate and len(c1h) >= 60:
            fvg_s = analyze_luxalgo_fvg_short_1h(c1h, swing_len=50)
            if fvg_s:
                cs_sig = {
                    "sym": sym, "qv": round(qv), "tf": "1H", "mode": "SHORT · FVG",
                    "status": "ВХОД: Рынок (1H FVG S2_4H)",
                    "rank": 1, "oiBoost": True, "warnBg": False,
                    "price": round_price(fvg_s["price"]), "lvl": round_price(fvg_s["lvl"]),
                    "stopP": round_price(fvg_s["stopP"]), "tpP": round_price(fvg_s["tpP"]),
                    "stopPct": round(fvg_s["stopPct"], 2), "distPct": 0.0,
                    "pluses": f"🛡 [Риск 1.0R] 🏆 [S2_4H_SWING -> 1H FVG] BTC D1 DN({btc_macro['dn_days']}d) + 4H Swing(25)↓ + 1H FVG(50) Premium {fvg_s['pdPos']:.0f}% (age {fvg_s['fvgAge']}ч) | БЕЗ БУ | TP 1:3.5 | TTL 72ч | ATR:{ctx['atrTxt']}, Стоп:{fvg_s['stopPct']:.1f}%",
                    "minuses": "Чисто"
                }

        # v22.5 PRO: правила 2C (4H ЛП, -10.5R, DD 26.5R), 2A (15M) и 2B (1H ЛП, -4.4R) отключены по Zero-Lookahead аудиту.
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


    if not (veto_tf_wknd and is_weekend):
        # === ВОРОНКИ №3 и №4: TRADFI ETF / СЫРЬЁ / МЕТАЛЛЫ (44 инструмента) ===
        def scan_tradfi_one(p):
            if (time.time() - t0) >= MAX_SCAN_SEC:
                return "budget", None, None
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
            cvd4_tf = analyze_cvd(c4h) if len(c4h) >= 20 else {"dir": "FLAT", "haDir": "FLAT"}


            # 3. TRADFI ETF LONG (v22.5 PRO): на паузе по умолчанию (тумблер B30 в Настройках); при вкл. -> 4H ЛП + 1D↑ + HA_CVD↑ + ATR<=100% (PF 1.49, OOS 2.10)
            if enable_tf_long and len(c4h) >= 40 and ctx["d1Up"] and ctx["atrPct"] <= max_atr and cvd4_tf["haDir"] == "UP":
                lp4 = analyze_lp("LONG", c4h, rr_mult)
                if lp4 and not lp4["mChop"] and min_stop <= lp4["stopPct"] <= max_stop:
                    be_p = round_price(lp4["price"] + 1.2 * (lp4["price"] - lp4["stopP"]))
                    tl_s = {
                        "sym": sym, "qv": round(qv), "tf": "4H", "mode": "ЛП / ОТБОЙ",
                        "status": "ВХОД: Рынок (ETF 4H ЛП)", "rank": 1, "oiBoost": True,
                        "price": round_price(lp4["price"]), "lvl": round_price(lp4["lvl"]),
                        "stopP": round_price(lp4["stopP"]), "tpP": round_price(lp4["tpP"]),
                        "stopPct": round(lp4["stopPct"], 2), "distPct": lp4["distPct"],
                        "pluses": f"\U0001f3c6 [TRADFI ETF LONG] 1D↑, HA_CVD↑ | БУ +1.2R: {be_p} | ATR:{ctx['atrTxt']}, Стоп:{lp4['stopPct']:.1f}%",
                        "minuses": "Чисто"
                    }


            # 4A. TRADFI ETF SHORT (v22.5 PRO): 1H Свинг-пробой в Азию (00-07 UTC) + ATR<=80% (WR 55.7%, PF 2.53, +61.2R, PF40 2.07!)
            if is_asia_tf and ctx["atrPct"] <= atr_cap_v23:
                pa1 = analyze_swing_break_4h("SHORT", c1h, 0.0, rr_mult)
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


            # 4C отключён по Zero-Leakage аудиту v23.0 (на 15m/1h PF 0.43, WR 16.7%, -2.4R)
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


            cvd1_st = analyze_cvd(c1h) if len(c1h) >= 20 else {"dir": "FLAT", "haDir": "FLAT"}
            if is_as:
                # --- АЗИАТСКИЕ АКЦИИ (KRX/HKEX/TSE, 00–08 UTC) ---
                # 5-ASIA LONG (v22.5 PRO): на паузе по умолчанию (тумблер B31); при вкл. -> 15M Пробой без pos12 (5-US отключена!)
                if enable_st_long and ctx["atrPct"] <= atr_cap_v23:
                    c15 = fetch_klines(sym, "15m", 55)
                    if c15 and len(c15) >= 45 and analyze_cvd(c15)["haDir"] == "UP":
                        pa15 = analyze_swing_break_4h("LONG", c15, 0.0, rr_mult)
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
                                "minuses": "Макс. 1-2 акции в день (высокая корреляция)"
                            }
                # 6-ASIA SHORT: НА ПАУЗЕ по вердикту Руководителя v23.0 (малая выборка / слабый OOS)
            else:
                pass
                # --- АМЕРИКАНСКИЕ АКЦИИ (NYSE/NASDAQ, СТРОГО 09:00–16:00 NY авто-DST) ---
                # v22.5 PRO: убыточные 5-US (-8.8R, DD 50.3R) и 6B-US (PF40 0.90) отключены!
                # 6C-US SHORT: НА ПАУЗЕ по вердикту Руководителя v23.0 (при CAP=2: WR 12.5%, SL% 81.2%, PF 0.24, -11.8R!)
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


    # v25.3: Умный фильтр ликвидности перенесён ПОСЛЕ расчёта суммарного 24ч объёма по 9 биржам (volAll24)


    # Универсальная подсветка перегретого ATR (>80%) во ВСЕХ 7 воронках (чтобы загоралось в таблице!)
    for k_all in ("BTC", "CL", "CS", "TL", "TS", "SL", "SS"):
        for s in live[k_all]:
            pl_s = str(s.get("pluses") or "")
            m_atr = None
            idx_a = pl_s.find("ATR:")
            if idx_a >= 0:
                pct_part = pl_s[idx_a + 4:].split("%")[0].strip()
                try:
                    m_atr = float(pct_part)
                except Exception:
                    m_atr = None
            if m_atr is not None and m_atr > 80.0:
                s["atrHot"] = True
                cur_m = str(s.get("minuses") or "Чисто")
                if "ПЕРЕГРЕТ" not in cur_m.upper():
                    hot_tag = "\U0001f525 ATR ПЕРЕГРЕТ (>80%)"
                    s["minuses"] = hot_tag if cur_m == "Чисто" else (hot_tag + ", " + cur_m)
                else:
                    s["minuses"] = cur_m.replace("Перегрет ATR (>80%)", "\U0001f525 ATR ПЕРЕГРЕТ (>80%)")


    # Обогащаем каждый сигнал суммарным 24ч объёмом по ВСЕМ крупным биржам и разбивкой по биржам в M/B
    for k_all in ("BTC", "CL", "CS", "TL", "TS", "SL", "SS"):
        for s in live[k_all]:
            sym_s = str(s.get("sym") or "")
            ex_map = {}
            qv_bu = float(s.get("qv") or 0.0)
            if qv_bu > 0:
                ex_map["Bitunix"] = qv_bu
            if k_all in ("BTC", "CL", "CS"):
                for ex_n, ex_v in (ext_by_ex.get(sym_s) or {}).items():
                    if ex_v > 0:
                        ex_map[ex_n] = ex_v
                for ex_n, ex_v in (_CZ_VOL24.get(sym_s) or {}).items():
                    if ex_v > 0:
                        ex_map[ex_n] = ex_v
            tot_all = sum(ex_map.values())
            s["volAll24"] = round(tot_all)
            if ex_map:
                ranked_ex = sorted(ex_map.items(), key=lambda kv: kv[1], reverse=True)
                s["exVols"] = " · ".join(f"{en} {fmt_vol_mb(ev)}" for en, ev in ranked_ex)
            else:
                s["exVols"] = "—"
            # v25.3: Явно передаём grade ("🔥 A+" / "⭐ B") и риск из сканера в Apps Script
            s["grade"] = "\U0001f525 A+" if (not s.get("warnBg")) else "⭐ B"


    # v25.3: Умный фильтр ликвидности (Bitunix 1ч >= min_vol_1h ИЛИ 9-биржевой 24ч >= $5M для крипты)
    if min_vol_1h > 0:
        for k_f in ("CL", "CS"):
            live[k_f] = [s for s in live[k_f] if float(s.get("vol1h") or 0) >= min_vol_1h or float(s.get("volAll24") or 0) >= 5_000_000.0]
        for k_f in ("TL", "TS", "SL", "SS"):
            live[k_f] = [s for s in live[k_f] if float(s.get("vol1h") or 0) >= min_vol_1h]


    # v23.0 ZERO-LEAK CAP: ограничиваем коррелированные пачки до ТОП-2 лучших лидеров на воронку за скан!
    for k_side in ("CL", "CS"):
        live[k_side].sort(key=lambda s: (1 if s.get("oiBoost") else 0, s.get("qv", 0) + ext_vol24.get(s.get("sym", ""), 0.0)), reverse=True)
        live[k_side] = live[k_side][:3]
        for idx, s in enumerate(live[k_side], start=1):
            if not s["pluses"].startswith("\U0001f3c6 [ЛИДЕР-"):
                s["pluses"] = f"\U0001f3c6 [ЛИДЕР-{idx}] " + s["pluses"]
    for k_tf in ("TL", "TS", "SL", "SS"):
        live[k_tf].sort(key=lambda s: float(s.get("vol1h") or 0), reverse=True)
        live[k_tf] = live[k_tf][:2]
        for idx, s in enumerate(live[k_tf], start=1):
            if not s["pluses"].startswith("\U0001f3c6 [ЛИДЕР-"):
                s["pluses"] = f"\U0001f3c6 [ЛИДЕР-{idx}] " + s["pluses"]


    # v25.2 RISK BADGE: явная маркировка рекомендуемого риска по OOS-аудиту комиссии
    _RISK_BADGE_V243 = {
        "BTC": "\U0001f6e1 [Риск 1.0R]",
        "CS":  "\U0001f6e1 [Риск 1.0R]",
        "TS":  "\U0001f6e1 [Риск 1.0R]",
        "CL":  "\u26a0\ufe0f [Риск 0.5R]",
        "SL":  "\u26a0\ufe0f [Риск 0.5R]",
        "TL":  "\u23f8 [Тест 0.5R]",
        "SS":  "\u23f8 [Тест 0.5R]",
    }
    for _kf, _rb in _RISK_BADGE_V243.items():
        for _s in live[_kf]:
            _pl = str(_s.get("pluses") or "")
            if "[Риск " not in _pl and "[Тест " not in _pl:
                _s["pluses"] = f"{_rb} " + _pl


    checked_c_real = c_stat["ok"]
    is_us_dst = bool(now_ny.dst() and now_ny.dst().total_seconds() > 0)
    us_cash_lbl = "16–23 МСК" if is_us_dst else "17–00 МСК"
    tf_disp = "пауза (выходной)" if (veto_tf_wknd and is_weekend) else f"{checked_t}/{len(tradfis)}"
    st_disp = f"{checked_s}/{len(stocks)} ({'Азия' if is_asia_cash_now else 'США'})" if (is_us_cash_now or is_asia_cash_now) else f"пауза (03–11/{us_cash_lbl})"
    cz_live = bool(COINALYZE_API_KEY and (not _CZ_DISABLED) and (cz_bin_n + cz_byb_n > 0))
    ex_tags = list(_LIVE_EX_OK) + (["Bin"] if cz_bin_n > 0 else []) + (["Byb"] if cz_byb_n > 0 else []) + ["Bitunix"]
    cz_lbl = f"CZ:ON({cz_bin_n}Bin/{cz_byb_n}Byb)" if cz_live else ("CZ:ERR" if _CZ_DISABLED else "CZ:OFF")
    diag_s = f"v26.2(BTC-PRO+AdaptiveLONG:1A/1B/1C+SHORT-MTF) · {cz_lbl} · Биржи({len(ex_tags)}/9): {'+'.join(ex_tags)} · Крипта: {checked_c_real}/{len(cryptos)} · ETF: {tf_disp} · Акции: {st_disp} · 429:{NET_STATS['http_429']}"
    btc_oi_s = f" | AGG OI({btc_agg['src']}): {btc_agg['oiChg']:+.2f}% [{btc_agg['regime']}]" if btc_agg else ""
    btc_d1_lbl = "UP" if btc_macro["d1_up"] else (f"DN({btc_macro['dn_days']}d)" if btc_macro["dn_days"] > 0 else "FLAT")
    btc_brief = f"BTC(SMC) 1H: {btc1h} | 4H: {btc4h} | D1_EMA: {btc_d1_lbl} | 1H_EMA: {btc_1h_ema} | 1D ATR(5D чист.): {btc_ctx.get('atrTxt', str(int(btc_ctx['atrPct'])) + '%')}{btc_oi_s} | Сессия: {sess_name}"
    spy_brief = f"SPY(SMC) 1H: {spy1h} | 4H: {spy4h} | Nasdaq (QQQ) 1H/4H: {qqq1h}/{qqq4h} | SPY 1D ATR: {spy_ctx.get('atrTxt', 'Н/Д')} | Сессия: {sess_name}"
    eval_results = evaluate_pending_signals(pending_eval, rr_target=rr_mult) if pending_eval else {}
    # v25.2: Живое обновление фактического ATR (без потолка 100% — если 200%, то 200%) и 9-биржевых объёмов у активных сигналов
    live_updates = {}
    if pending_eval:
        _qv_all = {p["sym"]: float(p.get("qv") or 0.0) for p in (cryptos_all + tradfis_all + stocks_all)}
        _open_pairs = []
        _uniq_syms = []
        for _pe in pending_eval:
            _ek = str(_pe.get("evalKey") or "")
            _sym = str(_pe.get("sym") or "")
            if (not _ek) or (not _sym):
                continue
            _ev_s = str(eval_results.get(_ek) or "")
            if _ev_s.startswith(("\u2705", "\U0001f7e1", "\u274c")):
                continue  # Завершённые сигналы не перезаписываем
            _open_pairs.append((_ek, _sym))
            if _sym not in _uniq_syms:
                _uniq_syms.append(_sym)


        def _fetch_lu_one(_sym):
            if (time.time() - t0) >= (MAX_SCAN_SEC + 90.0):
                return _sym, {"atrPct": 0, "volAll24": 0, "exVols": ""}
            if (not is_tradfi(_sym)) and (_sym not in _CZ_VOL24):
                try:
                    fetch_agg_oi_cvd(_sym, "4H", min_oi_chg)
                except Exception:
                    pass
            _ex_lu = {}
            if _qv_all.get(_sym, 0.0) > 0:
                _ex_lu["Bitunix"] = _qv_all[_sym]
            if not is_tradfi(_sym):
                for _en, _ev in (ext_by_ex.get(_sym) or {}).items():
                    if _ev > 0: _ex_lu[_en] = _ev
                for _en, _ev in (_CZ_VOL24.get(_sym) or {}).items():
                    if _ev > 0: _ex_lu[_en] = _ev
            _tot_lu = round(sum(_ex_lu.values())) if _ex_lu else 0
            _ex_txt_lu = " · ".join(f"{en} {fmt_vol_mb(ev)}" for en, ev in sorted(_ex_lu.items(), key=lambda kv: kv[1], reverse=True)) if _ex_lu else ""
            return _sym, {"atrPct": 0, "volAll24": _tot_lu, "exVols": _ex_txt_lu}  # v25.3: не затираем ATR входа, убраны лишние 1d запросы!


        _seen_lu = {}
        if _uniq_syms:
            with ThreadPoolExecutor(max_workers=4) as _ex_lu_pool:
                for _fut in as_completed([_ex_lu_pool.submit(_fetch_lu_one, _s) for _s in _uniq_syms[:25]]):
                    try:
                        _sm, _lu_d = _fut.result()
                        _seen_lu[_sm] = _lu_d
                    except Exception:
                        pass
        for _ek, _sym in _open_pairs:
            _d = _seen_lu.get(_sym)
            if _d and _d["volAll24"] > 0:
                live_updates[_ek] = _d
    payload = {
        "secret": WEBHOOK_SECRET,
        "evalResults": eval_results,
        "liveUpdates": live_updates,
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