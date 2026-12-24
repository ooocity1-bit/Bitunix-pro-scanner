/**
 * BITUNIX 4H LUXALGO STRUCTURE + POI SCANNER v19.0 (ЧИСТАЯ СТРУКТУРА · 0 СИГНАЛОВ · ANTI-CHOP)
 *
 * Что делает v19.0:
 * 1. НИКАКИХ торговых сигналов — только чистая структура 4H по LuxAlgo (5 чередующихся свингов).
 * 2. 🟢 4H LONG (Зона POI): строго повышающиеся максимумы и минимумы (HH/HL) + цена пришла в зону POI (OTE/Fib, 4H OB или 4H FVG).
 * 3. 🔴 4H SHORT (Зона POI): строго понижающиеся максимумы и минимумы (LH/LL) + цена пришла в зону POI (OTE/Fib, 4H OB или 4H FVG).
 * 4. Строгий Anti-Chop: исключает запилы (каждый свинг >= 1.2*ATR14, импульс >= 1.5*ATR14, чистота Efficiency >= 0.25, уровень HL/LH не пробит).
 * 5. В таблице остаются ТОЛЬКО 5 нужных вкладок: 4H LONG (POI), 4H SHORT (POI), ПРОВЕРКА ВХОДА, РЫНОК LIVE (7 бирж), НАСТРОЙКИ.
 * 6. 100% бесплатно и автономно в Google Apps Script (авто-скан каждые 30 мин, ~62% бесплатной квоты).
 */

const VERSION_V19 = 'v19.0';

const TAB_LONG_POI_V19 = '🟢 4H LONG (Зона POI)';
const TAB_SHORT_POI_V19 = '🔴 4H SHORT (Зона POI)';
const TAB_MANUAL_V19 = '🎯 ПРОВЕРКА ВХОДА';
const TAB_LIVE_V19 = '📡 РЫНОК LIVE (ВСЕ ПАРЫ)';
const TAB_SETTINGS_V19 = '⚙️ НАСТРОЙКИ';

const KEEP_TABS_V19 = [
  TAB_LONG_POI_V19,
  TAB_SHORT_POI_V19,
  TAB_MANUAL_V19,
  TAB_LIVE_V19,
  TAB_SETTINGS_V19
];

const POI_COLS_V19 = 11;
const LIVE_COLS_V19 = 11;
const MANUAL_COLS_V19 = 12;
const MANUAL_FIRST_ROW_V19 = 5;
const MANUAL_MAX_ROWS_V19 = 30;
const MANUAL_LAST_ROW_V19 = MANUAL_FIRST_ROW_V19 + MANUAL_MAX_ROWS_V19 - 1;

const TRADFI_SET_V19 = {
  XAU: 1, XAG: 1, SPY: 1, QQQ: 1, IWM: 1, DIA: 1, TLT: 1, GLD: 1, SLV: 1,
  USOIL: 1, UKOIL: 1, NATGAS: 1, COPPER: 1, NVDA: 1, TSLA: 1, AAPL: 1, AMZN: 1,
  MSFT: 1, META: 1, GOOGL: 1, GOOG: 1, NFLX: 1, AMD: 1, COIN: 1, MSTR: 1,
  PLTR: 1, HOOD: 1, CRCL: 1, INTC: 1, QCOM: 1, ASML: 1, SNOW: 1, CIEN: 1,
  UVXY: 1, OPENAI: 1, ANTHROPIC: 1, SPACEX: 1, SOXL: 1, SNDK: 1, CRWV: 1,
  TTWO: 1, BABA: 1, TSM: 1, AVGO: 1, ORCL: 1, JPM: 1, V: 1, MA: 1, DIS: 1,
  PYPL: 1, UBER: 1, ABNB: 1, SQ: 1, SHOP: 1, ARM: 1, SKHY: 1, MU: 1, SMCI: 1
};


// ===================== МЕНЮ И БЕЗОПАСНЫЕ ВЕБХУКИ =====================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🧭 Структура 4H LuxAlgo ' + VERSION_V19)
    .addItem('🚀 Запустить v19.0 (очистить лишнее + скан 4H POI + авто 30 мин)', 'setupAndRunV190')
    .addItem('🔄 Сканировать 4H структуру (POI) сейчас', 'scan4hPoiMenuV190')
    .addSeparator()
    .addItem('🎯 Проверить МОИ ВХОДЫ сейчас', 'checkManualEntriesMenuV190')
    .addItem('🗑 Очистить список входов', 'clearManualEntriesMenuV190')
    .addSeparator()
    .addItem('📡 Обновить РЫНОК LIVE (все пары + 7 бирж)', 'refreshLiveMarketMenuV190')
    .addItem('⏹ Остановить авто-скан (30 мин)', 'stopAllTriggersV190')
    .addToUi();
}

function doGet() {
  return ContentService.createTextOutput('Bitunix 4H LuxAlgo Structure + POI ' + VERSION_V19 + ' (OK)').setMimeType(ContentService.MimeType.TEXT);
}

// Защита: если остался старый GitHub Actions cron, он НЕ сможет пересоздать удалённые старые вкладки
function doPost() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, mode: 'v19_4h_poi_only' })).setMimeType(ContentService.MimeType.JSON);
}


// ===================== УТИЛИТЫ ФОРМАТИРОВАНИЯ И КЭША =====================
function fmtVolV19_(v) {
  const n = Number(v);
  if (!n || isNaN(n) || n <= 0) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e8) return '$' + (n / 1e6).toFixed(0) + 'M';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + Math.round(n);
}

function fmtPriceV19_(p) {
  const n = Number(p);
  if (!isFinite(n) || n <= 0) return '—';
  if (n >= 1000) return n.toFixed(1);
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(3);
  if (n >= 0.01) return n.toFixed(5);
  return n.toFixed(7);
}

function normBaseV19_(sym) {
  let s = String(sym || '').toUpperCase().trim();
  if (s.endsWith('STOCKUSDT')) s = s.slice(0, -9);
  else if (s.endsWith('STOCKUSDC')) s = s.slice(0, -9);
  else if (s.endsWith('USDTM')) s = s.slice(0, -5);
  else if (s.endsWith('-USDT-SWAP')) s = s.slice(0, -10);
  else if (s.endsWith('_USDT')) s = s.slice(0, -5);
  else if (s.endsWith('USDT')) s = s.slice(0, -4);
  else if (s.endsWith('USDC')) s = s.slice(0, -4);
  else if (s.endsWith('USD') && s.length > 3) s = s.slice(0, -3);
  if (s === 'XBT') return 'BTC';
  return s;
}

function stripMultBaseV19_(base) {
  const s = String(base || '').toUpperCase();
  if (s.indexOf('1000000') === 0 && s.length > 7) return s.slice(7);
  if (s.indexOf('10000') === 0 && s.length > 5) return s.slice(5);
  if (s.indexOf('1000') === 0 && s.length > 4) return s.slice(4);
  if (s.indexOf('1M') === 0 && s.length > 3 && s !== '1MBABYDOGE') return s.slice(2);
  if (s.charAt(0) === 'K' && (s === 'KPEPE' || s === 'KSHIB' || s === 'KBONK' || s === 'KFLOKI' || s === 'KLUNC' || s === 'KNEIRO')) return s.slice(1);
  return s;
}

function isTradfiV19_(sym) {
  const u = String(sym || '').toUpperCase();
  if (u.indexOf('STOCKUSDT') >= 0) return true;
  return Boolean(TRADFI_SET_V19[normBaseV19_(u)]);
}

function normalizeSymV19_(raw) {
  let s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '').replace(/[-/_]/g, '');
  if (!s) return '';
  if (s === 'XBT' || s === 'XBTUSDT') return 'BTCUSDT';
  if (s.endsWith('USDT') || s.endsWith('USDC') || (s.endsWith('USD') && s.length > 3)) return s;
  return s + 'USDT';
}

function cachePutChunkedV19_(prefix, obj, ttlSec) {
  try {
    const cache = CacheService.getScriptCache();
    const raw = JSON.stringify(obj);
    const chunkSize = 80000;
    const chunks = [];
    for (let i = 0; i < raw.length; i += chunkSize) chunks.push(raw.slice(i, i + chunkSize));
    const map = {};
    map[prefix + 'N'] = String(chunks.length);
    for (let i = 0; i < chunks.length; i++) map[prefix + i] = chunks[i];
    cache.putAll(map, ttlSec || 300);
  } catch (e) {}
}

function cacheGetChunkedV19_(prefix) {
  try {
    const cache = CacheService.getScriptCache();
    const n = Number(cache.get(prefix + 'N') || 0);
    if (!n || n <= 0) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(prefix + i);
    const got = cache.getAll(keys);
    let raw = '';
    for (let i = 0; i < n; i++) {
      if (got[prefix + i] == null) return null;
      raw += got[prefix + i];
    }
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}


// ===================== НАСТРОЙКИ (⚙️ НАСТРОЙКИ) =====================
function ensureSettingsTabV19_(ss, forceReset) {
  let sh = ss.getSheetByName(TAB_SETTINGS_V19);
  const needInit = (!sh) || forceReset || (String(sh.getRange('A1').getValue() || '').indexOf(VERSION_V19) < 0);
  if (!sh) sh = ss.insertSheet(TAB_SETTINGS_V19);

  if (needInit) {
    sh.clear();
    const rows = [
      ['⚙️ НАСТРОЙКИ СКАНЕРА 4H LUXALGO STRUCTURE + POI (' + VERSION_V19 + ')', '', ''],
      ['Меняй параметры в жёлтой колонке B — следующий скан сразу применит новые правила.', '', ''],
      ['Параметр', 'Значение', 'Пояснение'],
      ['1. Длина свинга LuxAlgo (4H)', 5, 'Стандарт LuxAlgo = 5 (минимум 3, максимум 12). Определяет точки свингов H / L на 4H.'],
      ['2. Мин. объём 24ч (7 бирж, $)', 500000, 'Отсекает неликвидные пары (<$500K/24ч). Поставь 0, чтобы видеть все пары.'],
      ['3. Мин. чистота структуры (Anti-Chop)', 0.25, 'Коэффициент направленности 5 свингов (0.20–0.45). Чем выше — тем жёстче фильтр от запилов.'],
      ['4. Зона POI Fib — мин. откат (%)', 38, 'Начало зоны интереса (откат от последнего импульса: 38% = Fib 0.382).'],
      ['5. Зона POI Fib — макс. откат (%)', 88, 'Граница зоны интереса перед инвалидацией HL/LH (88% = Fib 0.886).'],
      ['6. Кол-во пар для авто-скана (топ по объёму)', 250, 'Сколько самых ликвидных OPEN USDT-пар Bitunix сканировать каждые 30 мин (макс. 350 для бесплатной квоты).'],
      ['7. Уведомления на почту при появлении в POI', 'НЕТ', 'ДА = слать письмо, когда новая пара с чистой 4H структурой заходит в зону POI.'],
      ['8. Email для уведомлений (пусто = твоя почта)', '', 'Оставь пустым для отправки на твой Gmail или укажи другой адрес.']
    ];
    sh.getRange(1, 1, rows.length, 3).setValues(rows)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, 3).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, 3).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, 3).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 1, 8, 1).setBackground('#F8FAFC').setFontWeight('bold');
    sh.getRange(4, 2, 8, 1).setBackground('#FEF08A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 3, 8, 1).setBackground('#FFFFFF').setFontColor('#475569').setFontSize(9.5);

    sh.getRange('B5').setNumberFormat('$#,##0');
    sh.getRange('B6').setNumberFormat('0.00');
    sh.getRange('B7:B8').setNumberFormat('0"%"');
    sh.getRange('B9').setNumberFormat('#,##0');

    const ynRule = SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(false).build();
    sh.getRange('B10').setDataValidation(ynRule);

    sh.setColumnWidth(1, 340);
    sh.setColumnWidth(2, 160);
    sh.setColumnWidth(3, 520);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 28);
    sh.setRowHeights(4, 8, 28);
    sh.setFrozenRows(3);
    try {
      const maxC = sh.getMaxColumns();
      if (maxC > 3) sh.deleteColumns(4, maxC - 3);
      const maxR = sh.getMaxRows();
      if (maxR > rows.length) sh.deleteRows(rows.length + 1, maxR - rows.length);
    } catch (e) {}
  }
  return sh;
}

function readSettingsV19_(ss) {
  const sh = ensureSettingsTabV19_(ss, false);
  const v = sh.getRange('B4:B11').getValues().map(r => r[0]);
  const num = (x, d) => (x !== '' && x !== null && !isNaN(Number(x))) ? Number(x) : d;
  const yes = x => {
    const s = String(x || '').trim().toUpperCase();
    return s === 'ДА' || s === 'YES' || s === 'TRUE' || s === '1';
  };
  const fibMin = Math.max(20, Math.min(70, num(v[3], 38)));
  const fibMax = Math.max(fibMin + 10, Math.min(95, num(v[4], 88)));
  return {
    swingLen: Math.max(3, Math.min(12, Math.round(num(v[0], 5)))),
    minVol24: Math.max(0, num(v[1], 500000)),
    minEff: Math.max(0.15, Math.min(0.60, num(v[2], 0.25))),
    poiFibMin: fibMin,
    poiFibMax: fibMax,
    maxScanPairs: Math.max(30, Math.min(350, Math.round(num(v[5], 250)))),
    emailEnabled: yes(v[6]),
    emailTo: String(v[7] || '').trim()
  };
}


// ===================== ЗАГРУЗКА BITUNIX + 6 ВНЕШНИХ БИРЖ =====================
function fetchExternalVolsV19_(forceRefresh) {
  const CACHE_KEY = 'EXT_VOL7_V19_';
  if (!forceRefresh) {
    const cached = cacheGetChunkedV19_(CACHE_KEY);
    if (cached && cached.map) return cached;
  }

  const reqs = [
    { url: 'https://www.okx.com/api/v5/market/tickers?instType=SWAP', method: 'get', muteHttpExceptions: true },
    { url: 'https://api.gateio.ws/api/v4/futures/usdt/tickers', method: 'get', muteHttpExceptions: true },
    { url: 'https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES', method: 'get', muteHttpExceptions: true },
    { url: 'https://contract.mexc.com/api/v1/contract/ticker', method: 'get', muteHttpExceptions: true },
    { url: 'https://api-futures.kucoin.com/api/v1/contracts/active', method: 'get', muteHttpExceptions: true },
    { url: 'https://api.hyperliquid.xyz/info', method: 'post', contentType: 'application/json', payload: JSON.stringify({ type: 'metaAndAssetCtxs' }), muteHttpExceptions: true }
  ];

  let resps = [];
  try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { return { map: {}, okCount: 0 }; }

  const map = {};
  let okCount = 0;
  const addEx = (rawBase, exKey, volUsd) => {
    const v = Number(volUsd) || 0;
    if (v <= 0) return;
    const b = stripMultBaseV19_(rawBase);
    if (!b) return;
    if (!map[b]) map[b] = {};
    map[b][exKey] = (map[b][exKey] || 0) + Math.round(v);
  };

  try {
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const j = JSON.parse(resps[0].getContentText());
      (j.data || []).forEach(t => {
        const id = String(t.instId || '');
        if (!id.endsWith('-USDT-SWAP')) return;
        addEx(normBaseV19_(id), 'okx', Number(t.volCcy24h || 0) * Number(t.last || 0));
      });
      okCount++;
    }
  } catch (e) {}

  try {
    if (resps[1] && resps[1].getResponseCode() === 200) {
      const arr = JSON.parse(resps[1].getContentText());
      if (Array.isArray(arr)) {
        arr.forEach(t => {
          const c = String(t.contract || '');
          if (!c.endsWith('_USDT')) return;
          addEx(normBaseV19_(c), 'gate', Number(t.volume_24h_settle || t.volume_24h_quote || 0));
        });
        okCount++;
      }
    }
  } catch (e) {}

  try {
    if (resps[2] && resps[2].getResponseCode() === 200) {
      const j = JSON.parse(resps[2].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDT')) return;
        addEx(normBaseV19_(sym), 'bg', Number(t.quoteVolume || t.usdtVolume || 0));
      });
      okCount++;
    }
  } catch (e) {}

  try {
    if (resps[3] && resps[3].getResponseCode() === 200) {
      const j = JSON.parse(resps[3].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('_USDT')) return;
        addEx(normBaseV19_(sym), 'mexc', Number(t.amount24 || 0));
      });
      okCount++;
    }
  } catch (e) {}

  try {
    if (resps[4] && resps[4].getResponseCode() === 200) {
      const j = JSON.parse(resps[4].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDTM')) return;
        addEx(normBaseV19_(sym), 'kc', Number(t.turnoverOf24h || 0));
      });
      okCount++;
    }
  } catch (e) {}

  try {
    if (resps[5] && resps[5].getResponseCode() === 200) {
      const j = JSON.parse(resps[5].getContentText());
      if (Array.isArray(j) && j.length >= 2 && j[0] && Array.isArray(j[0].universe) && Array.isArray(j[1])) {
        const uni = j[0].universe, ctx = j[1];
        for (let i = 0; i < Math.min(uni.length, ctx.length); i++) {
          addEx(String(uni[i].name || '').toUpperCase(), 'hl', Number(ctx[i].dayNtlVlm || 0));
        }
        okCount++;
      }
    }
  } catch (e) {}

  const result = { map: map, okCount: okCount };
  if (okCount > 0) cachePutChunkedV19_(CACHE_KEY, result, 300);
  return result;
}

function fetchBitunixTickersV19_() {
  const resps = UrlFetchApp.fetchAll([
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/trading_pairs', method: 'get', muteHttpExceptions: true },
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers', method: 'get', muteHttpExceptions: true }
  ]);
  if (!resps[1] || resps[1].getResponseCode() !== 200) {
    throw new Error('Bitunix tickers HTTP ' + (resps[1] ? resps[1].getResponseCode() : 'ERR'));
  }

  let openSet = null;
  if (resps[0] && resps[0].getResponseCode() === 200) {
    try {
      const pj = JSON.parse(resps[0].getContentText());
      const parr = Array.isArray(pj.data) ? pj.data : [];
      if (parr.length >= 400) {
        openSet = {};
        parr.forEach(p => {
          const st = String(p.symbolStatus || p.status || '').toUpperCase();
          const sym = String(p.symbol || '').toUpperCase();
          if (sym && st === 'OPEN') openSet[sym] = true;
        });
      }
    } catch (pe) { openSet = null; }
  }

  const j = JSON.parse(resps[1].getContentText());
  const arr = Array.isArray(j.data) ? j.data : [];
  const out = [];
  arr.forEach(t => {
    const sym = String(t.symbol || '').toUpperCase();
    if (!sym) return;
    if (openSet && !openSet[sym]) return;
    const isUsdt = sym.endsWith('USDT');
    const isUsdc = sym.endsWith('USDC');
    const isUsd = (!isUsdt && !isUsdc && sym.endsWith('USD'));
    if (!isUsdt && !isUsdc && !isUsd) return;
    const last = Number(t.lastPrice || t.last || t.markPrice || 0);
    if (!(last > 0)) return;
    const open = Number(t.open || 0);
    const high = Number(t.high || 0);
    const low = Number(t.low || 0);
    const chgPct = open > 0 ? ((last - open) / open) * 100 : 0;
    const qv = isUsd
      ? (Number(t.baseVol || 0) || (Number(t.quoteVol || 0) * last))
      : (Number(t.quoteVol || 0) || (Number(t.baseVol || 0) * last));
    let mkt = isTradfiV19_(sym) ? 'TradFi' : 'Крипто';
    if (mkt === 'Крипто' && isUsdc) mkt = 'USDC-M';
    else if (mkt === 'Крипто' && isUsd) mkt = 'Coin-M';
    out.push({ sym: sym, mkt: mkt, isUsdt: isUsdt, last: last, chgPct: chgPct, high: high, low: low, qv: Math.round(qv) });
  });
  return out;
}


// ===================== ЯДРО v19.0: 4H LUXALGO (5 СВИНГОВ) + ANTI-CHOP + POI =====================
function parse4hClosedBarsV19_(jsonText) {
  const j = JSON.parse(jsonText);
  const arr = Array.isArray(j.data) ? j.data : [];
  const bars = arr.map(k => {
    const o = Number(k.open || 0);
    const c = Number(k.close || 0);
    const h = Math.max(Number(k.high || 0), o, c);
    const l = Math.min(Number(k.low || 0), o, c);
    return { ts: Number(k.time || 0), o: o, h: h, l: l, c: c };
  }).filter(b => b.ts > 0 && b.c > 0).sort((a, b) => a.ts - b.ts);

  // Отбрасываем текущую незакрытую 4H свечу (без перерисовки)
  const cur4hOpen = Math.floor(Date.now() / (240 * 60000)) * (240 * 60000);
  while (bars.length && bars[bars.length - 1].ts >= cur4hOpen) bars.pop();
  return bars;
}

function calcAtr14V19_(bars) {
  if (!bars || bars.length < 2) return 0;
  const n = Math.min(14, bars.length - 1);
  let sum = 0;
  for (let i = bars.length - n; i < bars.length; i++) {
    const b = bars[i], pc = bars[i - 1].c;
    sum += Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
  }
  return sum / n;
}

/**
 * Точный алгоритм LuxAlgo Swing Structure (leg(size)) на закрытых 4H свечах:
 * - Извлекает строго чередующиеся свинги H / L.
 * - Берёт последние 5 свингов и проверяет строгий рост (LONG) или строгое падение (SHORT).
 * - Применяет строгий Anti-Chop (каждое плечо >= 1.2*ATR14, импульс >= 1.5*ATR14, чистота Efficiency >= minEff, HL/LH не сломан).
 * - Проверяет, пришла ли live-цена в 4H зону интереса (POI): OTE/Fib (38-88%), 4H Order Block (OB) или 4H FVG (Imbalance).
 */
function analyze4hLuxAlgoV19_(bars, livePrice, cfg) {
  const size = cfg.swingLen || 5;
  if (!bars || bars.length < size * 4 + 15 || !(livePrice > 0)) {
    return { status: 'NO_DATA', reason: 'Мало 4H свечей' };
  }

  const atr = calcAtr14V19_(bars);
  if (!(atr > 0)) return { status: 'NO_DATA', reason: 'Нулевой ATR' };

  // 1. Извлекаем свинги по LuxAlgo leg(size)
  let leg = 0;
  const rawSwings = [];
  for (let i = size; i < bars.length; i++) {
    let maxH = -Infinity, minL = Infinity;
    for (let j = i - size + 1; j <= i; j++) {
      if (bars[j].h > maxH) maxH = bars[j].h;
      if (bars[j].l < minL) minL = bars[j].l;
    }
    const prevLeg = leg;
    if (bars[i - size].h > maxH) leg = 0;
    else if (bars[i - size].l < minL) leg = 1;

    if (leg !== prevLeg) {
      const idx = i - size;
      if (leg === 0) rawSwings.push({ t: 'H', i: idx, p: bars[idx].h });
      else rawSwings.push({ t: 'L', i: idx, p: bars[idx].l });
    }
  }

  // Строгое чередование H / L (если два подряд одного типа — берём экстремум)
  const swings = [];
  for (let k = 0; k < rawSwings.length; k++) {
    const s = rawSwings[k];
    if (!swings.length) {
      swings.push(s);
    } else if (swings[swings.length - 1].t === s.t) {
      if (s.t === 'H' && s.p > swings[swings.length - 1].p) swings[swings.length - 1] = s;
      if (s.t === 'L' && s.p < swings[swings.length - 1].p) swings[swings.length - 1] = s;
    } else {
      swings.push(s);
    }
  }

  if (swings.length < 5) {
    return { status: 'NO_STRUCT', reason: 'Найдено меньше 5 свингов (' + swings.length + ')' };
  }

  // 2. Берём последние 5 чередующихся свингов
  const sw = swings.slice(-5);
  const highs = sw.filter(x => x.t === 'H');
  const lows = sw.filter(x => x.t === 'L');

  let isLongStruct = true;
  for (let i = 1; i < highs.length; i++) { if (!(highs[i].p > highs[i - 1].p)) isLongStruct = false; }
  for (let i = 1; i < lows.length; i++) { if (!(lows[i].p > lows[i - 1].p)) isLongStruct = false; }

  let isShortStruct = true;
  for (let i = 1; i < highs.length; i++) { if (!(highs[i].p < highs[i - 1].p)) isShortStruct = false; }
  for (let i = 1; i < lows.length; i++) { if (!(lows[i].p < lows[i - 1].p)) isShortStruct = false; }

  const chainStr = sw.map(x => x.t + ':' + fmtPriceV19_(x.p)).join(' → ');

  if (!isLongStruct && !isShortStruct) {
    return { status: 'CHOP', reason: 'Разнонаправленные свинги (запил)', chain: chainStr, eff: 0 };
  }

  const dir = isLongStruct ? 'LONG' : 'SHORT';

  // 3. Строгий Anti-Chop фильтр
  let totalPath = 0;
  for (let k = 1; k < sw.length; k++) {
    const legSz = Math.abs(sw[k].p - sw[k - 1].p);
    if (legSz < 1.2 * atr) {
      return { status: 'CHOP', dir: dir, reason: 'Мелкий свинг < 1.2×ATR (шум/запил)', chain: chainStr, eff: 0 };
    }
    totalPath += legSz;
  }
  const netMove = Math.abs(sw[4].p - sw[0].p);
  const eff = totalPath > 0 ? (netMove / totalPath) : 0;
  if (eff < (cfg.minEff || 0.25)) {
    return { status: 'CHOP', dir: dir, reason: 'Низкая чистота тренда (Eff ' + eff.toFixed(2) + ' < ' + cfg.minEff + ')', chain: chainStr, eff: eff };
  }

  // 4. Определяем последний импульс и уровень инвалидации (HL для LONG / LH для SHORT)
  let impLow, impHigh, impStartIdx, impEndIdx, invLvl;
  if (dir === 'LONG') {
    if (sw[4].t === 'H') {
      impLow = sw[3].p; impHigh = sw[4].p; impStartIdx = sw[3].i; impEndIdx = sw[4].i; invLvl = sw[3].p;
    } else {
      impLow = sw[2].p; impHigh = sw[3].p; impStartIdx = sw[2].i; impEndIdx = sw[3].i; invLvl = sw[2].p;
    }
  } else {
    if (sw[4].t === 'L') {
      impHigh = sw[3].p; impLow = sw[4].p; impStartIdx = sw[3].i; impEndIdx = sw[4].i; invLvl = sw[3].p;
    } else {
      impHigh = sw[2].p; impLow = sw[3].p; impStartIdx = sw[2].i; impEndIdx = sw[3].i; invLvl = sw[2].p;
    }
  }

  const impRange = impHigh - impLow;
  if (impRange < 1.5 * atr) {
    return { status: 'CHOP', dir: dir, reason: 'Слабый импульс < 1.5×ATR', chain: chainStr, eff: eff };
  }

  // Проверка слома структуры (инвалидации) на закрытых 4H свечах и на live-цене
  for (let k = impEndIdx + 1; k < bars.length; k++) {
    if (dir === 'LONG' && bars[k].c < invLvl) {
      return { status: 'BROKEN', dir: dir, reason: 'Слом HL (' + fmtPriceV19_(invLvl) + ') на закрытии 4H', chain: chainStr, eff: eff };
    }
    if (dir === 'SHORT' && bars[k].c > invLvl) {
      return { status: 'BROKEN', dir: dir, reason: 'Слом LH (' + fmtPriceV19_(invLvl) + ') на закрытии 4H', chain: chainStr, eff: eff };
    }
  }
  if ((dir === 'LONG' && livePrice <= invLvl) || (dir === 'SHORT' && livePrice >= invLvl)) {
    return { status: 'BROKEN', dir: dir, reason: 'Цена пробила уровень инвалидации ' + fmtPriceV19_(invLvl), chain: chainStr, eff: eff };
  }

  // 5. Проверка попадания цены в 4H Зону Интереса (POI): OTE/Fib, 4H OB, 4H FVG
  const retracePct = (dir === 'LONG')
    ? ((impHigh - livePrice) / impRange) * 100
    : ((livePrice - impLow) / impRange) * 100;

  const poiTags = [];
  const inPriceBounds = (livePrice > impLow && livePrice < impHigh);

  if (inPriceBounds) {
    if (retracePct >= (cfg.poiFibMin || 38) && retracePct <= (cfg.poiFibMax || 88)) {
      poiTags.push('OTE/Fib ' + Math.round(retracePct) + '%');
    }

    const obStart = Math.max(0, impStartIdx - 3);
    const obEnd = Math.min(bars.length - 1, impStartIdx + 2);
    let obBar = null;
    for (let k = obEnd; k >= obStart; k--) {
      if (dir === 'LONG' && bars[k].c < bars[k].o) { obBar = bars[k]; break; }
      if (dir === 'SHORT' && bars[k].c > bars[k].o) { obBar = bars[k]; break; }
    }
    if (obBar) {
      const tol = 0.15 * atr;
      if (livePrice >= obBar.l - tol && livePrice <= obBar.h + tol) {
        poiTags.push('4H OB');
      }
    }

    let hitFvg = false;
    for (let k = Math.max(2, impStartIdx + 2); k <= Math.min(bars.length - 1, impEndIdx); k++) {
      const tol = 0.10 * atr;
      if (dir === 'LONG' && bars[k].l > bars[k - 2].h) {
        if (livePrice >= bars[k - 2].h - tol && livePrice <= bars[k].l + tol) { hitFvg = true; break; }
      }
      if (dir === 'SHORT' && bars[k].h < bars[k - 2].l) {
        if (livePrice >= bars[k].h - tol && livePrice <= bars[k - 2].l + tol) { hitFvg = true; break; }
      }
    }
    if (hitFvg) poiTags.push('4H FVG');
  }

  const distInvPct = Math.abs((livePrice - invLvl) / livePrice) * 100;
  const impBoundsStr = (dir === 'LONG')
    ? (fmtPriceV19_(impLow) + ' → ' + fmtPriceV19_(impHigh))
    : (fmtPriceV19_(impHigh) + ' → ' + fmtPriceV19_(impLow));

  return {
    status: poiTags.length ? 'IN_POI' : 'STRUCT_WAIT_POI',
    dir: dir,
    inPoi: poiTags.length > 0,
    poiLabel: poiTags.length ? poiTags.join(' + ') : ('Вне POI (откат ' + Math.round(retracePct) + '%)'),
    poiCount: poiTags.length,
    retracePct: Math.round(retracePct),
    impLow: impLow,
    impHigh: impHigh,
    impBoundsStr: impBoundsStr,
    invLvl: invLvl,
    distInvPct: Number(distInvPct.toFixed(2)),
    eff: Number(eff.toFixed(2)),
    chain: chainStr,
    reason: poiTags.length ? ('В зоне POI: ' + poiTags.join(' + ')) : ('Чистая 4H структура, ждём откат в POI (' + (cfg.poiFibMin || 38) + '–' + (cfg.poiFibMax || 88) + '%)')
  };
}


// ===================== СКАНЕР 4H СТРУКТУРЫ + POI (ВОРОНКИ LONG / SHORT) =====================
function ensurePoiTabV19_(ss, tabName, isLong) {
  let sh = ss.getSheetByName(tabName);
  const needInit = (!sh) || (String(sh.getRange('D3').getValue() || '').indexOf('Зона POI') < 0);
  if (!sh) sh = ss.insertSheet(tabName);

  if (needInit) {
    if (sh.getFilter()) sh.getFilter().remove();
    sh.clear();
    const title = isLong
      ? '🟢 4H LONG (ЗОНА POI) — ТОЛЬКО ЧИСТАЯ СТРУКТУРА LUXALGO (5 СВИНГОВ HH/HL) + ANTI-CHOP'
      : '🔴 4H SHORT (ЗОНА POI) — ТОЛЬКО ЧИСТАЯ СТРУКТУРА LUXALGO (5 СВИНГОВ LH/LL) + ANTI-CHOP';
    const invCol = isLong ? 'Инвалидация (HL)' : 'Инвалидация (LH)';
    const impCol = isLong ? 'Импульс (HL → HH)' : 'Импульс (LH → LL)';
    const hdr = [
      [title, '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка...', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Рынок', 'Цена LIVE', 'Зона POI (4H)', 'Откат (%)', impCol, invCol, 'Чистота (Anti-Chop)', '5 свингов 4H (LuxAlgo)', 'Объём 24ч (7 бирж)', 'График Bitunix']
    ];
    sh.getRange(1, 1, 3, POI_COLS_V19).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, POI_COLS_V19).merge()
      .setBackground(isLong ? '#064E3B' : '#7F1D1D')
      .setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, POI_COLS_V19).merge()
      .setBackground(isLong ? '#ECFDF5' : '#FEF2F2')
      .setFontColor('#0F172A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, POI_COLS_V19)
      .setBackground(isLong ? '#15803D' : '#B91C1C')
      .setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const widths = [125, 74, 102, 185, 86, 158, 138, 112, 310, 126, 125];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 32);
    sh.setRowHeight(2, 28);
    sh.setRowHeight(3, 30);
    sh.setFrozenRows(3);
    try {
      const maxC = sh.getMaxColumns();
      if (maxC > POI_COLS_V19) sh.deleteColumns(POI_COLS_V19 + 1, maxC - POI_COLS_V19);
    } catch (e) {}
  }
  return sh;
}

function renderPoiTabV19_(ss, tabName, isLong, items, metaText) {
  const sh = ensurePoiTabV19_(ss, tabName, isLong);
  if (sh.getFilter()) sh.getFilter().remove();
  sh.getRange('A2').setValue(metaText);

  const prevLast = sh.getLastRow();
  if (prevLast >= 4) {
    sh.getRange(4, 1, prevLast - 3, POI_COLS_V19).breakApart().clear();
  }

  if (!items.length) {
    sh.getRange(4, 1, 1, POI_COLS_V19).merge()
      .setValue('Сейчас нет инструментов с чистой 4H структурой (5 свингов без запила), находящихся в зоне POI.')
      .setFontFamily('Arial').setFontSize(10).setFontStyle('italic').setFontColor('#64748B')
      .setHorizontalAlignment('center').setBackground('#F8FAFC');
    sh.setRowHeight(4, 34);
    try { const mr = sh.getMaxRows(); if (mr > 6) sh.deleteRows(7, mr - 6); } catch (e) {}
    return;
  }

  const rows = items.map(x => [
    x.sym,
    x.mkt,
    x.price,
    x.poiLabel,
    x.retracePct,
    x.impBoundsStr,
    fmtPriceV19_(x.invLvl) + ' (' + x.distInvPct + '%)',
    x.eff,
    x.chain,
    fmtVolV19_(x.totalVol24),
    ''
  ]);

  const needRows = rows.length + 3;
  if (sh.getMaxRows() < needRows) sh.insertRowsAfter(sh.getMaxRows(), needRows - sh.getMaxRows());
  const rng = sh.getRange(4, 1, rows.length, POI_COLS_V19);
  rng.setValues(rows)
    .setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

  const bgs = [], fcs = [], links = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const baseBg = (i % 2 === 1) ? '#F8FAFC' : '#FFFFFF';
    const rb = new Array(POI_COLS_V19).fill(baseBg);
    const rf = new Array(POI_COLS_V19).fill('#0F172A');
    rb[3] = (it.poiCount >= 2) ? (isLong ? '#BBF7D0' : '#FECACA') : (isLong ? '#DCFCE7' : '#FEE2E2');
    rf[3] = isLong ? '#14532D' : '#7F1D1D';
    rb[6] = '#FEF3C7'; rf[6] = '#92400E';
    rb[7] = (it.eff >= 0.35) ? '#E0F2FE' : '#F1F5F9';
    rf[7] = (it.eff >= 0.35) ? '#0369A1' : '#334155';
    rf[10] = '#1D4ED8';
    bgs.push(rb);
    fcs.push(rf);
    links.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + it.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + it.sym).build()]);
  }

  rng.setBackgrounds(bgs).setFontColors(fcs);
  sh.getRange(4, 1, rows.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
  sh.getRange(4, 2, rows.length, 1).setHorizontalAlignment('center');
  sh.getRange(4, 3, rows.length, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
  sh.getRange(4, 4, rows.length, 1).setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 5, rows.length, 1).setNumberFormat('0"%"').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 6, rows.length, 2).setHorizontalAlignment('center');
  sh.getRange(4, 8, rows.length, 1).setNumberFormat('0.00').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 9, rows.length, 1).setFontSize(8.5).setHorizontalAlignment('left');
  sh.getRange(4, 10, rows.length, 1).setFontWeight('bold').setHorizontalAlignment('right');
  sh.getRange(4, 11, rows.length, 1).setHorizontalAlignment('center').setRichTextValues(links);
  sh.setRowHeights(4, rows.length, 34);

  try { sh.getRange(3, 1, rows.length + 1, POI_COLS_V19).createFilter(); } catch (fe) {}
  try {
    const mr = sh.getMaxRows();
    if (mr > needRows + 5) sh.deleteRows(needRows + 6, mr - (needRows + 5));
  } catch (de) {}
}

function run4hPoiScanV19_(ss, forceStyleLive, forceExt) {
  const t0 = Date.now();
  const cfg = readSettingsV19_(ss);
  const tickers = fetchBitunixTickersV19_();
  const ext = fetchExternalVolsV19_(Boolean(forceExt));
  const extMap = ext.map || {};

  const liveInfo = writeLiveMarketSheetV19_(ss, tickers, ext, Boolean(forceStyleLive));

  const candidates = [];
  tickers.forEach(t => {
    if (!t.isUsdt) return;
    const base = stripMultBaseV19_(normBaseV19_(t.sym));
    let extSum = 0;
    if (t.mkt === 'Крипто' && extMap[base]) {
      Object.keys(extMap[base]).forEach(k => { extSum += Number(extMap[base][k] || 0); });
    }
    const totalVol24 = t.qv + extSum;
    if (totalVol24 < cfg.minVol24 && t.sym !== 'BTCUSDT' && t.sym !== 'SPYUSDT') return;
    candidates.push({ sym: t.sym, mkt: t.mkt, price: t.last, qv: t.qv, totalVol24: totalVol24 });
  });

  candidates.sort((a, b) => b.totalVol24 - a.totalVol24);
  const scanList = candidates.slice(0, cfg.maxScanPairs);

  if (!scanList.some(x => x.sym === 'BTCUSDT')) {
    const btcT = tickers.find(t => t.sym === 'BTCUSDT');
    if (btcT) scanList.unshift({ sym: 'BTCUSDT', mkt: 'Крипто', price: btcT.last, qv: btcT.qv, totalVol24: btcT.qv });
  }

  const longPoi = [];
  const shortPoi = [];
  let btcCtxText = 'BTC 4H: —';
  let scannedOk = 0;

  const batchSize = 25;
  for (let i = 0; i < scanList.length; i += batchSize) {
    const chunk = scanList.slice(i, i + batchSize);
    const reqs = chunk.map(c => ({
      url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(c.sym) + '&interval=4h&limit=120',
      method: 'get',
      muteHttpExceptions: true
    }));

    let resps = [];
    try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { continue; }

    for (let j = 0; j < resps.length; j++) {
      const r = resps[j];
      if (!r || r.getResponseCode() !== 200) continue;
      const item = chunk[j];
      try {
        const bars = parse4hClosedBarsV19_(r.getContentText());
        const res = analyze4hLuxAlgoV19_(bars, item.price, cfg);
        scannedOk++;

        if (item.sym === 'BTCUSDT') {
          if (res.status === 'IN_POI') btcCtxText = 'BTC 4H: ' + res.dir + ' (' + res.poiLabel + ', Eff ' + res.eff + ')';
          else if (res.status === 'STRUCT_WAIT_POI') btcCtxText = 'BTC 4H: ' + res.dir + ' (вне POI, откат ' + res.retracePct + '%)';
          else btcCtxText = 'BTC 4H: Запил / Нет 5 свингов';
        }

        if (res.status === 'IN_POI' && item.totalVol24 >= cfg.minVol24) {
          const rowObj = Object.assign({ sym: item.sym, mkt: item.mkt, price: item.price, totalVol24: item.totalVol24 }, res);
          if (res.dir === 'LONG') longPoi.push(rowObj);
          else if (res.dir === 'SHORT') shortPoi.push(rowObj);
        }
      } catch (pe) {}
    }
    if (i + batchSize < scanList.length) Utilities.sleep(80);
  }

  const sorter = (a, b) => (b.poiCount - a.poiCount) || (b.eff - a.eff) || (b.totalVol24 - a.totalVol24);
  longPoi.sort(sorter);
  shortPoi.sort(sorter);

  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const metaCommon = ' | ' + btcCtxText + ' | Проверено 4H: ' + scannedOk + '/' + scanList.length +
    ' (Lux=' + cfg.swingLen + ', Anti-Chop≥' + cfg.minEff + ', Fib ' + cfg.poiFibMin + '–' + cfg.poiFibMax + '%) | ' + nowStr + ' (' + sec + 'с)';

  renderPoiTabV19_(ss, TAB_LONG_POI_V19, true, longPoi, 'Найдено LONG в POI: ' + longPoi.length + metaCommon);
  renderPoiTabV19_(ss, TAB_SHORT_POI_V19, false, shortPoi, 'Найдено SHORT в POI: ' + shortPoi.length + metaCommon);

  if (cfg.emailEnabled && (longPoi.length || shortPoi.length)) {
    notifyNewPoiEmailV19_(ss, cfg, longPoi, shortPoi, nowStr, btcCtxText);
  }

  return { longCount: longPoi.length, shortCount: shortPoi.length, scanned: scannedOk, liveCount: liveInfo.count, sec: sec };
}

function notifyNewPoiEmailV19_(ss, cfg, longPoi, shortPoi, nowStr, btcCtxText) {
  try {
    const props = PropertiesService.getScriptProperties();
    const today = nowStr.slice(0, 10);
    const propKey = 'POI_SENT_V19_' + today;
    let sent = {};
    try { sent = JSON.parse(props.getProperty(propKey) || '{}'); } catch (e) {}

    const fresh = [];
    longPoi.concat(shortPoi).forEach(x => {
      const k = x.dir + '|' + x.sym + '|' + fmtPriceV19_(x.invLvl);
      if (!sent[k]) {
        fresh.push(x);
        sent[k] = nowStr;
      }
    });
    if (!fresh.length) return;

    props.setProperty(propKey, JSON.stringify(sent));
    Object.keys(props.getProperties()).forEach(pk => {
      if (pk.indexOf('POI_SENT_V19_') === 0 && pk !== propKey) props.deleteProperty(pk);
    });

    const recipient = cfg.emailTo || Session.getEffectiveUser().getEmail() || ss.getOwner().getEmail();
    if (!recipient || MailApp.getRemainingDailyQuota() <= 0) return;

    const subj = '🧭 4H POI (' + fresh.length + '): ' + fresh.slice(0, 4).map(x => (x.dir === 'LONG' ? '🟢' : '🔴') + x.sym).join(', ');
    const lines = fresh.map(x =>
      (x.dir === 'LONG' ? '🟢 LONG ' : '🔴 SHORT ') + x.sym + ' | Цена: ' + x.price +
      ' | POI: ' + x.poiLabel + ' | Инвалидация: ' + fmtPriceV19_(x.invLvl) + ' (' + x.distInvPct + '%)' +
      ' | Чистота: ' + x.eff + ' | Объём 24ч: ' + fmtVolV19_(x.totalVol24) +
      ' | https://www.bitunix.com/contract-trade/' + x.sym
    );
    MailApp.sendEmail({
      to: recipient,
      subject: subj,
      body: 'Новые инструменты в зоне POI 4H (' + nowStr + ')\n' + btcCtxText + '\n\n' + lines.join('\n') + '\n\nТаблица: ' + ss.getUrl()
    });
  } catch (e) {
    Logger.log('notifyNewPoiEmailV19_ err: ' + e);
  }
}


// ===================== ВКЛАДКА «🎯 ПРОВЕРКА ВХОДА» (РУЧНАЯ ПРОВЕРКА 4H LUXALGO + POI) =====================
function ensureManualTabV19_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_MANUAL_V19);
  const isNew = !sh;
  const needInit = isNew || forceStyle || (String(sh.getRange('C4').getValue() || '').indexOf('ВЕРДИКТ') < 0);
  if (!sh) sh = ss.insertSheet(TAB_MANUAL_V19);

  if (needInit) {
    const maxC = Math.max(sh.getMaxColumns(), MANUAL_COLS_V19);
    sh.getRange(1, 1, 4, Math.min(maxC, MANUAL_COLS_V19)).breakApart();
    const hdr = [
      ['🎯 РУЧНАЯ ПРОВЕРКА ИНСТРУМЕНТА (' + VERSION_V19 + ') — 4H СТРУКТУРА LUXALGO (5 СВИНГОВ) + ЗОНА POI + ANTI-CHOP', '', '', '', '', '', '', '', '', '', '', ''],
      ['Вбей тикер (A) и выбери LONG / SHORT (B) — таблица за ~1.5 сек проверит чистую 4H структуру, запил, зону POI и контекст BTC.', '', '', '', '', '', '', '', '', '', '', ''],
      ['Жёлтые ячейки (A–B) = ввод вручную | ✅ В ЗОНЕ POI · ⏳ СТРУКТУРА ЕСТЬ, ЖДИ POI · ❌ ЗАПИЛ / ПРОТИВ СТРУКТУРЫ', '', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Направление', 'ВЕРДИКТ (4H POI)', 'Цена LIVE', 'Зона POI (4H)', 'Откат (%)', 'Инвалидация (HL/LH)', 'Чистота (Anti-Chop)', 'Контекст BTC 4H', '5 свингов 4H (LuxAlgo)', 'Объём 24ч (7 бирж)', 'График Bitunix']
    ];
    sh.getRange(1, 1, 4, MANUAL_COLS_V19).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, MANUAL_COLS_V19).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, MANUAL_COLS_V19).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, MANUAL_COLS_V19).merge().setBackground('#F8FAFC').setFontColor('#475569').setFontStyle('italic').setFontSize(9);
    sh.getRange(4, 1, 1, 2).setBackground('#B45309').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 3, 1, MANUAL_COLS_V19 - 2).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    if (sh.getMaxRows() < MANUAL_LAST_ROW_V19) {
      sh.insertRowsAfter(sh.getMaxRows(), MANUAL_LAST_ROW_V19 - sh.getMaxRows());
    }
    const grid = sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, MANUAL_COLS_V19);
    grid.setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, 2).setBackground('#FEF9C3').setFontWeight('bold');
    sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, 1).setHorizontalAlignment('left');
    sh.getRange(MANUAL_FIRST_ROW_V19, 2, MANUAL_MAX_ROWS_V19, 2).setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V19, 3, MANUAL_MAX_ROWS_V19, 1).setFontWeight('bold');
    sh.getRange(MANUAL_FIRST_ROW_V19, 4, MANUAL_MAX_ROWS_V19, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(MANUAL_FIRST_ROW_V19, 5, MANUAL_MAX_ROWS_V19, 5).setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V19, 10, MANUAL_MAX_ROWS_V19, 1).setFontSize(8.5).setHorizontalAlignment('left');
    sh.getRange(MANUAL_FIRST_ROW_V19, 11, MANUAL_MAX_ROWS_V19, 1).setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(MANUAL_FIRST_ROW_V19, 12, MANUAL_MAX_ROWS_V19, 1).setHorizontalAlignment('center');

    const dirRule = SpreadsheetApp.newDataValidation().requireValueInList(['LONG', 'SHORT'], true).setAllowInvalid(false).build();
    sh.getRange(MANUAL_FIRST_ROW_V19, 2, MANUAL_MAX_ROWS_V19, 1).setDataValidation(dirRule);

    const liveSh = ss.getSheetByName(TAB_LIVE_V19);
    if (liveSh) {
      const symRule = SpreadsheetApp.newDataValidation().requireValueInRange(liveSh.getRange('A4:A1000'), true).setAllowInvalid(true).build();
      sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, 1).setDataValidation(symRule);
    }

    const widths = [122, 96, 195, 98, 175, 82, 138, 105, 165, 300, 120, 122];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 22);
    sh.setRowHeight(4, 30);
    sh.setRowHeights(MANUAL_FIRST_ROW_V19, MANUAL_MAX_ROWS_V19, 38);
    sh.setFrozenRows(4);

    try {
      const maxC2 = sh.getMaxColumns();
      if (maxC2 > MANUAL_COLS_V19) sh.deleteColumns(MANUAL_COLS_V19 + 1, maxC2 - MANUAL_COLS_V19);
      const maxR2 = sh.getMaxRows();
      if (maxR2 > MANUAL_LAST_ROW_V19) sh.deleteRows(MANUAL_LAST_ROW_V19 + 1, maxR2 - MANUAL_LAST_ROW_V19);
    } catch (ce) {}
  }
  return sh;
}

function evaluateSingleManualV19_(sym, dir, cfg, extMap, btcCtxCache) {
  const btcSym = 'BTCUSDT';
  const reqs = [
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + encodeURIComponent(sym), method: 'get', muteHttpExceptions: true },
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=4h&limit=120', method: 'get', muteHttpExceptions: true }
  ];
  const needBtc = !btcCtxCache.text;
  if (needBtc) {
    reqs.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + encodeURIComponent(btcSym), method: 'get', muteHttpExceptions: true });
    reqs.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(btcSym) + '&interval=4h&limit=120', method: 'get', muteHttpExceptions: true });
  }
  const resps = UrlFetchApp.fetchAll(reqs);

  if (needBtc) {
    try {
      let btcP = 0;
      if (resps[2] && resps[2].getResponseCode() === 200) {
        const tj = JSON.parse(resps[2].getContentText());
        if (Array.isArray(tj.data) && tj.data[0]) btcP = Number(tj.data[0].lastPrice || tj.data[0].last || 0);
      }
      if (resps[3] && resps[3].getResponseCode() === 200 && btcP > 0) {
        const bBars = parse4hClosedBarsV19_(resps[3].getContentText());
        const bRes = analyze4hLuxAlgoV19_(bBars, btcP, cfg);
        if (bRes.status === 'IN_POI') btcCtxCache.text = 'BTC 4H: ' + bRes.dir + ' (' + bRes.poiLabel + ')';
        else if (bRes.status === 'STRUCT_WAIT_POI') btcCtxCache.text = 'BTC 4H: ' + bRes.dir + ' (откат ' + bRes.retracePct + '%)';
        else btcCtxCache.text = 'BTC 4H: Запил / Нет 5 свингов';
      } else {
        btcCtxCache.text = 'BTC 4H: —';
      }
    } catch (be) { btcCtxCache.text = 'BTC 4H: —'; }
  }

  let livePrice = 0, bv24 = 0;
  try {
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const tj = JSON.parse(resps[0].getContentText());
      const arr = Array.isArray(tj.data) ? tj.data : [];
      const t0 = arr.find(x => String(x.symbol || '').toUpperCase() === sym) || arr[0];
      if (t0) {
        livePrice = Number(t0.lastPrice || t0.last || t0.markPrice || 0);
        const isUsd = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));
        bv24 = isUsd ? (Number(t0.baseVol || 0) || Number(t0.quoteVol || 0) * livePrice) : (Number(t0.quoteVol || 0) || Number(t0.baseVol || 0) * livePrice);
      }
    }
  } catch (e) {}

  let bars = [];
  try {
    if (resps[1] && resps[1].getResponseCode() === 200) bars = parse4hClosedBarsV19_(resps[1].getContentText());
  } catch (e) {}

  if (!(livePrice > 0) || !bars.length) {
    return {
      verdict: '❌ НЕТ НА BITUNIX', vBg: '#F1F5F9', vFc: '#475569',
      price: 0, poiLabel: '—', retrace: '—', inv: '—', eff: '—',
      btc: btcCtxCache.text, chain: 'Проверь тикер (например, LINKUSDT)', vol: '—'
    };
  }

  const base = stripMultBaseV19_(normBaseV19_(sym));
  let extSum = 0;
  if (!isTradfiV19_(sym) && sym.endsWith('USDT') && extMap && extMap[base]) {
    Object.keys(extMap[base]).forEach(k => { extSum += Number(extMap[base][k] || 0); });
  }
  const totalVol24 = Math.round(bv24 + extSum);

  const a = analyze4hLuxAlgoV19_(bars, livePrice, cfg);
  let verdict, vBg, vFc;
  if (a.status === 'IN_POI' && a.dir === dir) {
    verdict = '✅ В ЗОНЕ POI (ЧИСТАЯ 4H)';
    vBg = '#DCFCE7'; vFc = '#166534';
  } else if (a.status === 'STRUCT_WAIT_POI' && a.dir === dir) {
    verdict = '⏳ СТРУКТУРА ЕСТЬ, ЖДИ POI';
    vBg = '#FEF3C7'; vFc = '#92400E';
  } else if ((a.status === 'IN_POI' || a.status === 'STRUCT_WAIT_POI') && a.dir !== dir) {
    verdict = '❌ ПРОТИВ 4H (СТРУКТУРА ' + a.dir + ')';
    vBg = '#FEE2E2'; vFc = '#991B1B';
  } else if (a.status === 'BROKEN') {
    verdict = '❌ СЛОМ СТРУКТУРЫ';
    vBg = '#FEE2E2'; vFc = '#991B1B';
  } else {
    verdict = '❌ ЗАПИЛ / НЕТ 5 СВИНГОВ';
    vBg = '#FEE2E2'; vFc = '#991B1B';
  }

  return {
    verdict: verdict, vBg: vBg, vFc: vFc,
    price: livePrice,
    poiLabel: a.poiLabel || a.reason || '—',
    retrace: (a.retracePct != null) ? (a.retracePct + '%') : '—',
    inv: (a.invLvl != null) ? (fmtPriceV19_(a.invLvl) + ' (' + a.distInvPct + '%)') : '—',
    eff: (a.eff != null && a.eff > 0) ? a.eff.toFixed(2) : '—',
    btc: btcCtxCache.text,
    chain: a.chain || a.reason || '—',
    vol: fmtVolV19_(totalVol24)
  };
}

function writeManualRowV19_(sh, row, sym, res) {
  const vals = [[res.verdict, res.price, res.poiLabel, res.retrace, res.inv, res.eff, res.btc, res.chain, res.vol, '']];
  const rng = sh.getRange(row, 3, 1, 10);
  rng.setValues(vals);
  const bgs = [[res.vBg, '#FFFFFF', '#F8FAFC', '#FFFFFF', '#FEF3C7', '#F8FAFC', '#EFF6FF', '#FFFFFF', '#F8FAFC', '#FFFFFF']];
  const fcs = [[res.vFc, '#0F172A', '#0F172A', '#0F172A', '#92400E', '#0F172A', '#1E3A8A', '#334155', '#0369A1', '#1D4ED8']];
  rng.setBackgrounds(bgs).setFontColors(fcs);
  const link = SpreadsheetApp.newRichTextValue().setText('Bitunix ' + sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + sym).build();
  sh.getRange(row, 12).setRichTextValue(link);
}

function handleManualEditV19_(sh, row) {
  const ss = sh.getParent();
  const vals = sh.getRange(row, 1, 1, 2).getValues()[0];
  const rawSym = String(vals[0] || '').trim();
  const rawDir = String(vals[1] || '').trim().toUpperCase();

  if (!rawSym) {
    sh.getRange(row, 3, 1, 10).clearContent().setBackground('#FFFFFF');
    return;
  }
  const sym = normalizeSymV19_(rawSym);
  if (sym && sym !== rawSym) sh.getRange(row, 1).setValue(sym);
  if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
    sh.getRange(row, 3).setValue('⬅ Выбери LONG/SHORT').setBackground('#FEF3C7').setFontColor('#92400E');
    return;
  }

  sh.getRange(row, 3).setValue('⏳ Проверяю 4H...').setBackground('#E0F2FE').setFontColor('#0369A1');
  SpreadsheetApp.flush();

  const cfg = readSettingsV19_(ss);
  const ext = fetchExternalVolsV19_(false);
  const btcCache = {};
  const res = evaluateSingleManualV19_(sym, rawDir, cfg, ext.map || {}, btcCache);
  writeManualRowV19_(sh, row, sym, res);
}


// ===================== ВКЛАДКА «📡 РЫНОК LIVE (ВСЕ ПАРЫ)» =====================
function ensureLiveTabV19_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_LIVE_V19);
  const needInit = (!sh) || forceStyle || (String(sh.getRange('G3').getValue() || '').indexOf('Реал. объём') < 0);
  if (!sh) sh = ss.insertSheet(TAB_LIVE_V19);

  if (needInit) {
    if (sh.getFilter()) sh.getFilter().remove();
    sh.getRange(1, 1, 3, Math.min(sh.getMaxColumns(), LIVE_COLS_V19)).breakApart();
    const hdr = [
      ['📡 РЫНОК BITUNIX LIVE — ВСЕ OPEN ПАРЫ + РЕАЛЬНЫЙ ОБЪЁМ 24Ч (7 БИРЖ: Bitunix, OKX, Gate, Bitget, MEXC, KuCoin, Hyperliquid)', '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка...', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Рынок', 'Цена (Live)', 'Изм. 24ч (%)', 'Макс 24ч', 'Мин 24ч', 'Реал. объём 24ч (7 бирж, $)', 'Объём 24ч Bitunix ($)', 'Доля Bitunix (%)', 'Биржи (Реальный объём 24ч)', 'График Bitunix']
    ];
    sh.getRange(1, 1, 3, LIVE_COLS_V19).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(1, 1, 1, LIVE_COLS_V19).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, LIVE_COLS_V19).merge().setBackground('#DCFCE7').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, LIVE_COLS_V19).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const widths = [132, 76, 108, 92, 104, 104, 152, 140, 100, 340, 250];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 30);
    sh.setFrozenRows(3);
    try {
      const maxC = sh.getMaxColumns();
      if (maxC > LIVE_COLS_V19) sh.deleteColumns(LIVE_COLS_V19 + 1, maxC - LIVE_COLS_V19);
    } catch (e) {}
  }
  return { sh: sh, didInit: needInit };
}

function writeLiveMarketSheetV19_(ss, tickers, ext, forceStyle) {
  const extMap = (ext && ext.map) ? ext.map : {};
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
  const exLabels = [['okx', 'OKX'], ['bg', 'Bitget'], ['gate', 'Gate'], ['hl', 'HL'], ['mexc', 'MEXC'], ['kc', 'KuCoin']];

  let totalRealAll = 0, totalBitunix = 0;
  const rowsObj = tickers.map(t => {
    const base = stripMultBaseV19_(normBaseV19_(t.sym));
    const em = (t.isUsdt && t.mkt === 'Крипто' && extMap[base]) ? extMap[base] : {};
    const parts = [];
    let extSum = 0;
    exLabels.forEach(p => {
      const v = Number(em[p[0]] || 0);
      if (v > 0) { extSum += v; parts.push({ name: p[1], v: v }); }
    });
    if (t.qv > 0) parts.push({ name: 'Bitunix', v: t.qv });
    parts.sort((a, b) => b.v - a.v);
    const totalReal = t.qv + extSum;
    const sharePct = totalReal > 0 ? (t.qv / totalReal) * 100 : 0;
    totalRealAll += totalReal;
    totalBitunix += t.qv;
    return {
      totalReal: totalReal,
      row: [
        t.sym, t.mkt, t.last, Number(t.chgPct.toFixed(2)), t.high, t.low,
        totalReal, t.qv, Number(sharePct.toFixed(1)),
        parts.length ? parts.map(p => p.name + ' ' + fmtVolV19_(p.v)).join(' · ') : '—',
        'https://www.bitunix.com/contract-trade/' + t.sym
      ]
    };
  });

  rowsObj.sort((a, b) => b.totalReal - a.totalReal);
  const vals = rowsObj.map(x => x.row);

  const initInfo = ensureLiveTabV19_(ss, Boolean(forceStyle));
  const sh = initInfo.sh;
  sh.getRange('A2').setValue(
    'Активно (OPEN): ' + vals.length + ' | Объём 24ч (7 бирж): ' + fmtVolV19_(totalRealAll) +
    ' | Bitunix: ' + fmtVolV19_(totalBitunix) + ' | Биржи: ' + (ext ? ext.okCount : 0) + '/6 | Обновлено: ' + nowStr
  );

  if (vals.length) {
    const needRows = vals.length + 3;
    if (sh.getMaxRows() < needRows) sh.insertRowsAfter(sh.getMaxRows(), needRows - sh.getMaxRows());
    sh.getRange(4, 1, vals.length, LIVE_COLS_V19).setValues(vals);
    const prevLast = sh.getLastRow();
    if (prevLast > needRows) sh.getRange(needRows + 1, 1, prevLast - needRows, LIVE_COLS_V19).clearContent();
    try { const mr = sh.getMaxRows(); if (mr > needRows) sh.deleteRows(needRows + 1, mr - needRows); } catch (de) {}

    if (initInfo.didInit || forceStyle) {
      sh.getRange(4, 1, vals.length, LIVE_COLS_V19).setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle');
      sh.getRange(4, 1, vals.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
      sh.getRange(4, 2, vals.length, 1).setHorizontalAlignment('center');
      sh.getRange(4, 3, vals.length, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 4, vals.length, 1).setNumberFormat('+0.00"%";-0.00"%";0.00"%"').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 5, vals.length, 2).setNumberFormat('General').setHorizontalAlignment('right');
      sh.getRange(4, 7, vals.length, 2).setNumberFormat('$#,##0').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 9, vals.length, 1).setNumberFormat('0.0"%"').setHorizontalAlignment('center');
      sh.getRange(4, 10, vals.length, 2).setFontSize(8.5).setHorizontalAlignment('left');
      try { if (!sh.getFilter()) sh.getRange(3, 1, vals.length + 1, LIVE_COLS_V19).createFilter(); } catch (fe) {}
    }
  }
  return { count: vals.length };
}


// ===================== УПРАВЛЕНИЕ ВКЛАДКАМИ, ТРИГГЕРАМИ И КОМАНДАМИ МЕНЮ =====================
function cleanupAndOrderTabsV19_(ss) {
  ensurePoiTabV19_(ss, TAB_LONG_POI_V19, true);
  ensurePoiTabV19_(ss, TAB_SHORT_POI_V19, false);
  ensureManualTabV19_(ss, false);
  ensureLiveTabV19_(ss, false);
  ensureSettingsTabV19_(ss, false);

  let removed = 0;
  ss.getSheets().forEach(sh => {
    if (KEEP_TABS_V19.indexOf(sh.getName()) < 0 && ss.getSheets().length > 1) {
      try { ss.deleteSheet(sh); removed++; } catch (e) {}
    }
  });

  let pos = 1;
  KEEP_TABS_V19.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh) {
      try {
        if (sh.getIndex() !== pos) {
          ss.setActiveSheet(sh);
          ss.moveActiveSheet(pos);
        }
      } catch (e) {}
      pos++;
    }
  });
  return removed;
}

function setupAndRunV190() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.toast('Очищаю лишние вкладки, настраиваю v19.0 и запускаю скан 4H POI...', '🚀 Запуск v19.0', 10);

  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger('tickScan4hPoi30mV190').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('onEditV190').forSpreadsheet(ss).onEdit().create();

  const removed = cleanupAndOrderTabsV19_(ss);
  const res = run4hPoiScanV19_(ss, true, true);

  ensureManualTabV19_(ss, true);
  cleanupAndOrderTabsV19_(ss);

  const longSh = ss.getSheetByName(TAB_LONG_POI_V19);
  if (longSh) ss.setActiveSheet(longSh);

  ss.toast(
    'Готово за ' + res.sec + 'с! Удалено лишних вкладок: ' + removed +
    ' | 🟢 LONG POI: ' + res.longCount + ' · 🔴 SHORT POI: ' + res.shortCount +
    ' | Авто-скан каждые 30 мин ВКЛ.',
    '✅ Структура 4H ' + VERSION_V19,
    10
  );
}

function scan4hPoiMenuV190() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.toast('Сканирую 4H структуру LuxAlgo (5 свингов) + зоны POI...', '🔄 Скан 4H POI', 8);
  const res = run4hPoiScanV19_(ss, false, true);
  ss.toast('Готово за ' + res.sec + 'с! 🟢 LONG POI: ' + res.longCount + ' · 🔴 SHORT POI: ' + res.shortCount + ' (проверено ' + res.scanned + ' пар).', '✅ Скан 4H завершён', 8);
}

function refreshLiveMarketMenuV190() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.toast('Обновляю все OPEN пары Bitunix + объём 7 бирж...', '📡 РЫНОК LIVE', 6);
  const tickers = fetchBitunixTickersV19_();
  const ext = fetchExternalVolsV19_(true);
  const res = writeLiveMarketSheetV19_(ss, tickers, ext, true);
  ss.toast('Обновлено ' + res.count + ' OPEN пар (внешних бирж: ' + ext.okCount + '/6).', '✅ РЫНОК LIVE готов', 6);
}

function checkManualEntriesMenuV190() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureManualTabV19_(ss, false);
  ss.setActiveSheet(sh);
  const cfg = readSettingsV19_(ss);
  const ext = fetchExternalVolsV19_(false);
  const btcCache = {};
  const inputs = sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, 2).getValues();
  let checked = 0;
  for (let i = 0; i < inputs.length; i++) {
    const rowNum = MANUAL_FIRST_ROW_V19 + i;
    const rawSym = String(inputs[i][0] || '').trim();
    const rawDir = String(inputs[i][1] || '').trim().toUpperCase();
    if (!rawSym) {
      sh.getRange(rowNum, 3, 1, 10).clearContent().setBackground('#FFFFFF');
      continue;
    }
    const sym = normalizeSymV19_(rawSym);
    if (sym !== rawSym) sh.getRange(rowNum, 1).setValue(sym);
    if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
      sh.getRange(rowNum, 3).setValue('⬅ Выбери LONG/SHORT').setBackground('#FEF3C7').setFontColor('#92400E');
      continue;
    }
    const res = evaluateSingleManualV19_(sym, rawDir, cfg, ext.map || {}, btcCache);
    writeManualRowV19_(sh, rowNum, sym, res);
    checked++;
  }
  ss.toast('Проверено инструментов: ' + checked + '.', '✅ ПРОВЕРКА ВХОДА', 5);
}

function clearManualEntriesMenuV190() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureManualTabV19_(ss, false);
  sh.getRange(MANUAL_FIRST_ROW_V19, 1, MANUAL_MAX_ROWS_V19, 2).clearContent().setBackground('#FEF9C3');
  sh.getRange(MANUAL_FIRST_ROW_V19, 3, MANUAL_MAX_ROWS_V19, 10).clearContent().setBackground('#FFFFFF');
  ss.toast('Список очищен.', '🗑 Готово', 4);
}

function stopAllTriggersV190() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(t => { ScriptApp.deleteTrigger(t); n++; });
  SpreadsheetApp.getUi().alert('Все авто-триггеры остановлены (удалено: ' + n + ').');
}

function tickScan4hPoi30mV190() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    run4hPoiScanV19_(ss, false, false);
  } catch (e) {
    Logger.log('tickScan4hPoi30mV190 err: ' + e);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function onEditV190(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) return;
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet();
    if (sh.getName() !== TAB_MANUAL_V19) return;
    const row = e.range.getRow();
    const col = e.range.getColumn();
    if (row >= MANUAL_FIRST_ROW_V19 && row <= MANUAL_LAST_ROW_V19 && (col === 1 || col === 2)) {
      handleManualEditV19_(sh, row);
    }
  } catch (err) {
    Logger.log('onEditV190 err: ' + err);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}
