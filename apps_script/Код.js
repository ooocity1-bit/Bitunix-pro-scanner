/**
 * BITUNIX 4H LUXALGO STRUCTURE + POI SCANNER v19.9
 * (ВСЕ ~800+ OPEN ПАР BITUNIX · ЛИСТИНГ/ДЕЛИСТИНГ · КЭШ 4H СВЕЧЕЙ · UNION C5 + ZL2C · ВОРОНКА BTC + 4H LONG/SHORT POI · 0 СИГНАЛОВ)
 *
 * Что оставлено в таблице (7 рабочих вкладок, всё лишнее удаляется автоматически):
 * 1. ₿ BTC 4H (Структура + POI)  — отдельная воронка по BTCUSDT (5 свингов 4H LuxAlgo, точные цены зон OTE/OB/FVG, инвалидация, Anti-Chop).
 * 2. 🟢 4H LONG (Зона POI)       — чистая 4H структура HH/HL (5 свингов / BOS→Пик без запила) + свежий приход в зону POI (50–88% Discount + OB/FVG).
 * 3. 🔴 4H SHORT (Зона POI)      — чистая 4H структура LH/LL (5 свингов / BOS→Пик без запила) + свежий приход в зону POI (50–88% Premium + OB/FVG).
 * 4. 📜 ИСТОРИЯ POI              — единая безлимитная история попаданий в 4H POI с 3-уровневой группировкой (Месяц → Неделя → День).
 * 5. 🎯 ПРОВЕРКА ВХОДА           — ручная проверка любой пары по тем же правилам 4H LuxAlgo + POI + проверка делистинга + контекст BTC.
 * 6. 📡 РЫНОК LIVE (ВСЕ ПАРЫ)    — ВСЕ ~800+ OPEN-пар Bitunix + трекер листинга/делистинга + реальный объём 24ч по 7 биржам.
 * 7. ⚙️ НАСТРОЙКИ                — 9 проверенных параметров с валидацией (0 = проверять ВСЕ OPEN пары без лимита 250).
 *
 * 100% бесплатно и автономно в Google Apps Script (авто-скан каждые 30 мин, кэш закрытых 4H свечей = ~26% квоты для всех ~800+ пар).
 */

const VERSION_V19 = 'v19.9';

const ZL_CONFIG_V199 = {
  enabled: true,
  bosMode: '2CLOSE',
  bosConfirmBars: 2,
  bosAtrMult: 0.5
};

const TAB_BTC_V19 = '₿ BTC 4H (Структура + POI)';
const TAB_LONG_POI_V19 = '🟢 4H LONG (Зона POI)';
const TAB_SHORT_POI_V19 = '🔴 4H SHORT (Зона POI)';
const TAB_HISTORY_V19 = '📜 ИСТОРИЯ POI';
const TAB_MANUAL_V19 = '🎯 ПРОВЕРКА ВХОДА';
const TAB_LIVE_V19 = '📡 РЫНОК LIVE (ВСЕ ПАРЫ)';
const TAB_SETTINGS_V19 = '⚙️ НАСТРОЙКИ';

const KEEP_TABS_V19 = [
  TAB_BTC_V19,
  TAB_LONG_POI_V19,
  TAB_SHORT_POI_V19,
  TAB_HISTORY_V19,
  TAB_MANUAL_V19,
  TAB_LIVE_V19,
  TAB_SETTINGS_V19
];

const POI_COLS_V19 = 12;
const HISTORY_COLS_V19 = 12;
const LIVE_COLS_V19 = 11;
const MANUAL_COLS_V19 = 7;
const MANUAL_CARD_ROWS_V19 = 20;

const TRADFI_SET_V19 = {
  XAU: 1, XAG: 1, SPY: 1, QQQ: 1, IWM: 1, TLT: 1, GLD: 1, SLV: 1,
  USOIL: 1, UKOIL: 1, NATGAS: 1, COPPER: 1, NVDA: 1, TSLA: 1, AAPL: 1, AMZN: 1,
  MSFT: 1, META: 1, GOOGL: 1, GOOG: 1, NFLX: 1, AMD: 1, COIN: 1, MSTR: 1,
  PLTR: 1, HOOD: 1, CRCL: 1, INTC: 1, QCOM: 1, ASML: 1, SNOW: 1, CIEN: 1,
  UVXY: 1, OPENAI: 1, ANTHROPIC: 1, SPACEX: 1, SOXL: 1, SNDK: 1, CRWV: 1,
  TTWO: 1, BABA: 1, TSM: 1, AVGO: 1, ORCL: 1, JPM: 1, V: 1, MA: 1, DIS: 1,
  PYPL: 1, UBER: 1, ABNB: 1, SQ: 1, SHOP: 1, ARM: 1, SKHY: 1, MU: 1, SMCI: 1,
  RBLX: 1, IBIT: 1, TQQQ: 1, SQQQ: 1, SOXX: 1, KO: 1, JNJ: 1, NIO: 1, CCJ: 1,
  ETN: 1, KLAC: 1, TSMC: 1, FOXCONN: 1, GAMESTOP: 1, MEDIATEK: 1, ASE: 1,
  KUAISHOU: 1, KODEX200: 1, IVV: 1, JD: 1, FTNT: 1
};


// ===================== МЕНЮ И БЕЗОПАСНЫЕ ВЕБХУКИ =====================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🧭 Структура 4H LuxAlgo ' + VERSION_V19)
    .addItem('📊 Открыть боковую панель (TradingView: Лонг / Шорт / Посмотреть)', 'openWatchlistSidebarV195')
    .addSeparator()
    .addItem('🚀 Запустить ' + VERSION_V19 + ' (все ~800+ пар + листинг/делистинг + BTC + авто 30 мин)', 'setupAndRunV195')
    .addItem('🔄 Сканировать ВСЕ пары + 4H структуру (POI) сейчас', 'scan4hPoiMenuV195')
    .addSeparator()
    .addItem('🎯 Проверить выбранный инструмент сейчас', 'checkManualEntriesMenuV195')
    .addItem('🗑 Очистить проверку инструмента', 'clearManualEntriesMenuV195')
    .addSeparator()
    .addItem('📜 История POI: свернуть всё (по месяцам)', 'collapseHistoryMonthsV195')
    .addItem('📜 История POI: развернуть всё', 'expandHistoryAllV195')
    .addSeparator()
    .addItem('📡 Обновить РЫНОК LIVE (все OPEN пары + листинг/делистинг)', 'refreshLiveMarketMenuV195')
    .addItem('✉️ Тест письма на почту (проверка Gmail)', 'testEmailNotificationMenuV195')
    .addItem('⚙️ Сбросить НАСТРОЙКИ по умолчанию', 'resetSettingsMenuV195')
    .addItem('⏹ Остановить авто-скан (30 мин)', 'stopAllTriggersV195')
    .addToUi();
}

function doGet() {
  return ContentService.createTextOutput('Bitunix 4H LuxAlgo Structure + POI + BTC ' + VERSION_V19 + ' (OK)').setMimeType(ContentService.MimeType.TEXT);
}

// Защита: если остался старый GitHub Actions cron, он НЕ сможет пересоздать удалённые старые вкладки
function doPost() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, mode: 'v19_4h_poi_btc_only' })).setMimeType(ContentService.MimeType.JSON);
}


// ===================== УТИЛИТЫ ФОРМАТИРОВАНИЯ И КЭША =====================
function fmtVolV19_(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return '—';
  if (n >= 999500000) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 99950000) return '$' + (n / 1e6).toFixed(0) + 'M';
  if (n >= 999500) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 999.5) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + Math.round(n);
}

function fmtPriceV19_(p) {
  const n = Number(p);
  if (!isFinite(n) || n <= 0) return '—';
  if (n >= 1000) return n.toFixed(1);
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(3);
  if (n >= 0.01) return n.toFixed(5);
  if (n >= 1e-4) return n.toFixed(7);
  const dec = Math.min(12, Math.max(8, Math.ceil(-Math.log10(n)) + 3));
  return n.toFixed(dec);
}

function isUsdtFuturesSymV19_(sym) {
  const s = String(sym || '').toUpperCase().trim();
  return s.length > 4 && /^[A-Z0-9]+USDT$/.test(s);
}

function normBaseV19_(sym) {
  let s = String(sym || '').toUpperCase().trim();
  if (s.endsWith('USDTM')) s = s.slice(0, -5);
  else if (s.endsWith('-USDT-SWAP')) s = s.slice(0, -10);
  else if (s.endsWith('_USDT')) s = s.slice(0, -5);
  else if (s.endsWith('USDT')) s = s.slice(0, -4);
  if (s === 'XBT') return 'BTC';
  return s;
}

function stripMultBaseV19_(base) {
  const s = String(base || '').trim().toUpperCase();
  if (s.indexOf('1000000') === 0 && s.length > 7) return s.slice(7);
  if (s.indexOf('100000') === 0 && s.length > 6) return s.slice(6);
  if (s.indexOf('10000') === 0 && s.length > 5) return s.slice(5);
  if (s.indexOf('1000') === 0 && s.length > 4) return s.slice(4);
  if (s.indexOf('1M') === 0 && s.length > 3) return s.slice(2);
  if (s.charAt(0) === 'K' && (s === 'KPEPE' || s === 'KSHIB' || s === 'KBONK' || s === 'KFLOKI' || s === 'KLUNC' || s === 'KNEIRO' || s === 'KDOGS')) return s.slice(1);
  return s;
}

function isTradfiV19_(sym, tradfiApiSet) {
  const u = String(sym || '').toUpperCase().trim();
  if (u.indexOf('STOCK') >= 0) return true;
  if (tradfiApiSet && tradfiApiSet[u]) return true;
  return Boolean(TRADFI_SET_V19[normBaseV19_(u)]);
}

function firstPosNumV19_(a, b, c) {
  const arr = [a, b, c];
  for (let i = 0; i < arr.length; i++) {
    const n = Number(arr[i]);
    if (isFinite(n) && n > 0) return n;
  }
  return 0;
}

function getMultFactorV19_(base) {
  const s = String(base || '').toUpperCase().trim();
  if (s.indexOf('1000000') === 0 && s.length > 7) return 1e6;
  if (s.indexOf('100000') === 0 && s.length > 6) return 1e5;
  if (s.indexOf('10000') === 0 && s.length > 5) return 1e4;
  if (s.indexOf('1000') === 0 && s.length > 4) return 1e3;
  if (s.indexOf('1M') === 0 && s.length > 3) return 1e6;
  if (s.charAt(0) === 'K' && (s === 'KPEPE' || s === 'KSHIB' || s === 'KBONK' || s === 'KFLOKI' || s === 'KLUNC' || s === 'KNEIRO' || s === 'KDOGS')) return 1e3;
  return 1;
}

function isPriceCompatibleV19_(pBitunix, pExt, mBitunix, mExt) {
  const a = Number(pBitunix), b = Number(pExt);
  if (!(isFinite(a) && a > 0) || !(isFinite(b) && b > 0)) return false;
  if (mBitunix !== undefined || mExt !== undefined) {
    const ma = (isFinite(Number(mBitunix)) && Number(mBitunix) > 0) ? Number(mBitunix) : 1;
    const mb = (isFinite(Number(mExt)) && Number(mExt) > 0) ? Number(mExt) : 1;
    const ua = a / ma;
    const ub = b / mb;
    const r = ub / ua;
    return r >= 0.70 && r <= 1.43;
  }
  const ratio = b / a;
  const mults = [1, 1e3, 1e4, 1e5, 1e6, 1e-3, 1e-4, 1e-5, 1e-6];
  for (let i = 0; i < mults.length; i++) {
    const r = ratio / mults[i];
    if (r >= 0.70 && r <= 1.43) return true;
  }
  return false;
}

function calcExtVolMapV19_(sym, mkt, livePrice, extMap) {
  const out = { sum: 0, byEx: {} };
  if (!isUsdtFuturesSymV19_(sym) || mkt !== 'Крипто' || !extMap) return out;
  const rawBase = normBaseV19_(sym);
  const mBitunix = getMultFactorV19_(rawBase);
  const base = stripMultBaseV19_(rawBase);
  const entry = extMap[base];
  if (!entry) return out;
  Object.keys(entry).forEach(k => {
    const rawItem = entry[k];
    const items = Array.isArray(rawItem) ? rawItem : [rawItem];
    let exSum = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const v = (item && typeof item === 'object') ? Number(item.v || 0) : Number(item || 0);
      const p = (item && typeof item === 'object') ? Number(item.p || 0) : 0;
      const mExt = (item && typeof item === 'object' && Number(item.m) > 0) ? Number(item.m) : 1;
      if (isFinite(v) && v > 0 && isPriceCompatibleV19_(livePrice, p, mBitunix, mExt)) {
        exSum += v;
      }
    }
    if (exSum > 0) {
      out.byEx[k] = exSum;
      out.sum += exSum;
    }
  });
  return out;
}

function normalizeSymV19_(raw, openSet) {
  let s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  s = s.replace(/^[^:]+:/, '');
  s = s.replace(/\.P$/i, '').replace(/[-_/](SWAP|PERP)$/i, '');
  s = s.replace(/[^A-Z0-9]/g, '');
  if (!s) return '';
  if (/(USDT|USDC)PERP$/.test(s)) {
    s = s.slice(0, -4);
  } else if (s.length > 4 && s.endsWith('PERP') && openSet && !openSet[s + 'USDT'] && openSet[s.slice(0, -4) + 'USDT']) {
    s = s.slice(0, -4);
  }
  if (s.endsWith('USDTM')) s = s.slice(0, -1);
  if (s === 'XBT' || s === 'XBTUSDT') return 'BTCUSDT';
  if (s.endsWith('USDT') || s.endsWith('USDC')) return s;
  if (s.endsWith('USD') && s.length > 3) {
    if ((openSet && openSet[s + 'USDT']) || s === 'FDUSD' || s === 'PYUSD' || s === 'RLUSD' || s === 'USDE' || s === 'TUSD') {
      return s + 'USDT';
    }
    return s;
  }
  return s + 'USDT';
}

function cachePutChunkedV19_(prefix, obj, ttlSec) {
  try {
    const cache = CacheService.getScriptCache();
    const raw = JSON.stringify(obj);
    if (typeof raw !== 'string') return;
    const ttl = Math.max(1, Math.min(21600, Math.floor(Number(ttlSec) || 300)));
    const chunkSize = 30000;
    const chunks = [];
    for (let i = 0; i < raw.length; ) {
      let end = Math.min(raw.length, i + chunkSize);
      const lastCode = raw.charCodeAt(end - 1);
      if (end < raw.length && lastCode >= 0xD800 && lastCode <= 0xDBFF) end--;
      chunks.push(raw.slice(i, end));
      i = end;
    }
    let prevN = 0;
    try {
      const prevMeta = cache.get(prefix + 'N');
      if (prevMeta) {
        const parsedPrev = Number(String(prevMeta).split(':')[0] || 0);
        if (Number.isInteger(parsedPrev) && parsedPrev > 0) prevN = parsedPrev;
      }
    } catch (re) {}
    const map = {};
    map[prefix + 'N'] = chunks.length + ':' + raw.length;
    for (let i = 0; i < chunks.length; i++) map[prefix + i] = chunks[i];
    cache.putAll(map, ttl);
    if (prevN > chunks.length && typeof cache.removeAll === 'function') {
      try {
        const staleKeys = [];
        for (let k = chunks.length; k < prevN; k++) staleKeys.push(prefix + k);
        if (staleKeys.length) cache.removeAll(staleKeys);
      } catch (re) {}
    }
  } catch (e) {
    try { Logger.log('cachePutChunkedV19_ err (' + prefix + '): ' + e); } catch (le) {}
  }
}

function cacheGetChunkedV19_(prefix) {
  try {
    const cache = CacheService.getScriptCache();
    const meta = cache.get(prefix + 'N');
    if (!meta) return null;
    const metaParts = String(meta).split(':');
    const n = Number(metaParts[0] || 0);
    const expectedLen = (metaParts.length >= 2 && metaParts[1] !== '') ? Number(metaParts[1]) : null;
    if (!Number.isInteger(n) || n <= 0 || n > 100) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(prefix + i);
    const got = cache.getAll(keys);
    let raw = '';
    for (let i = 0; i < n; i++) {
      if (got[prefix + i] == null) return null;
      raw += got[prefix + i];
    }
    if (expectedLen !== null && (!Number.isInteger(expectedLen) || expectedLen < 0 || raw.length !== expectedLen)) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function safeClearSheetV19_(sh, minRows, minCols) {
  try { if (sh.getFilter()) sh.getFilter().remove(); } catch (e) {}
  try { sh.getRange(1, 1, Math.max(1, sh.getMaxRows()), Math.max(1, sh.getMaxColumns())).breakApart(); } catch (e) {}
  sh.clear();
  try {
    sh.getRange(1, 1, Math.max(1, sh.getMaxRows()), Math.max(1, sh.getMaxColumns())).clearDataValidations();
  } catch (e) {}
  try { sh.clearConditionalFormatRules(); } catch (e) {}
  if (minCols && sh.getMaxColumns() < minCols) {
    sh.insertColumnsAfter(sh.getMaxColumns(), minCols - sh.getMaxColumns());
  }
  if (minRows && sh.getMaxRows() < minRows) {
    sh.insertRowsAfter(sh.getMaxRows(), minRows - sh.getMaxRows());
  }
}


// ===================== НАСТРОЙКИ (⚙️ НАСТРОЙКИ) =====================
function ensureSettingsTabV19_(ss, forceReset) {
  let sh = ss.getSheetByName(TAB_SETTINGS_V19);
  const oldHeader = sh ? String(sh.getRange('A1').getValue() || '') : '';
  const needInit = (!sh) || forceReset || (oldHeader.indexOf(VERSION_V19) < 0);
  if (!sh) sh = ss.insertSheet(TAB_SETTINGS_V19);

  if (needInit) {
    // Сохраняем пользовательские значения при обновлении версии (если не запрошен сброс)
    let savedVals = null;
    const isLegacyPre195 = /v19\.[0-4]\b/.test(oldHeader);
    const isLegacyPre196 = /v19\.[0-5]\b/.test(oldHeader);
    if (!forceReset && sh.getLastRow() >= 11) {
      try {
        const a4 = String(sh.getRange('A4').getValue() || '');
        if (a4.indexOf('Длина свинга LuxAlgo') >= 0) {
          const nSaved = sh.getLastRow() >= 12 ? 9 : 8;
          savedVals = sh.getRange(4, 2, nSaved, 1).getValues().map(r => r[0]);
        }
      } catch (e) {}
    }

    safeClearSheetV19_(sh, 12, 3);
    const rows = [
      ['⚙️ НАСТРОЙКИ СКАНЕРА 4H LUXALGO STRUCTURE + POI + BTC (' + VERSION_V19 + ')', '', ''],
      ['Меняй числа/переключатели в жёлтой колонке B — следующий скан сразу применит новые правила.', '', ''],
      ['Параметр', 'Значение', 'Пояснение и допустимый диапазон'],
      ['1. Длина свинга LuxAlgo (4H)', 5, 'Симметричный пивот LuxAlgo = 5 свечей слева и справа (от 3 до 12) на закрытых 4H свечах (оптимум бэктеста BTC 2022–2026).'],
      ['2. Мин. объём 24ч (7 бирж, $)', 0, 'Суммарный объём по 7 биржам. 0 = отключено (проверяются ВСЕ OPEN *USDT пары Bitunix).'],
      ['3. Мин. чистота структуры (Anti-Chop)', 0.35, 'Направленность 5 свингов (0.20–0.65). Стандарт 0.35 жёстко отсеивает запилы, клинья и боковики.'],
      ['4. Зона POI Fib — мин. откат (%)', 50, 'Начало зоны интереса Premium/Discount (от 38% до 70%). Стандарт: 50% (равновесие) или 62% (OTE).'],
      ['5. Зона POI Fib — макс. откат (%)', 88, 'Граница зоны интереса перед инвалидацией HL/LH (от 60% до 95%). Стандарт: 88% (Fib 0.886).'],
      ['6. Кол-во пар для авто-скана (0 = ВСЕ OPEN)', 0, '0 = проверять ВСЕ OPEN USDT-фьючерсы Bitunix (без лимита, включая новые листинги) с кэшем 4H свечей. Можно задать ручной лимит 50–10000.'],
      ['7. Уведомления на почту (POI + Листинг/Делистинг)', 'ДА', 'ДА = слать письмо при появлении новой пары на листах 4H LONG/SHORT POI, а также при листинге или делистинге на Bitunix.'],
      ['8. Email для уведомлений (пусто = твоя почта)', '', 'Оставь пустым для отправки на твой Gmail или укажи другой адрес.'],
      ['9. Мин. объём 24ч на самом Bitunix ($)', 0, '0 = отключено (сканировать ВСЕ OPEN *USDT пары Bitunix). При желании укажи порог, например 1000000 ($1M).']
    ];

    if (savedVals && savedVals.length >= 8) {
      for (let i = 0; i < Math.min(savedVals.length, 9); i++) {
        if (savedVals[i] !== '' && savedVals[i] !== null && savedVals[i] !== undefined) {
          // Авто-апгрейд старых дефолтов при миграции со старых версий
          if (isLegacyPre195) {
            if (i === 2 && Number(savedVals[i]) === 0.25) continue;
            if (i === 3 && Number(savedVals[i]) === 38) continue;
            if (i === 5 && Number(savedVals[i]) === 250) continue;
          }
          if (isLegacyPre196 && i === 6 && String(savedVals[i]).trim().toUpperCase() === 'НЕТ') continue;
          rows[i + 3][1] = savedVals[i];
        }
      }
    }

    sh.getRange(1, 1, rows.length, 3).setValues(rows)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, 3).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, 3).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, 3).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 1, 9, 1).setBackground('#F8FAFC').setFontWeight('bold');
    sh.getRange(4, 2, 9, 1).setBackground('#FEF08A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 3, 9, 1).setBackground('#FFFFFF').setFontColor('#475569').setFontSize(9.5);

    sh.getRange('B4').setNumberFormat('0');
    sh.getRange('B5').setNumberFormat('$#,##0');
    sh.getRange('B6').setNumberFormat('0.00');
    sh.getRange('B7:B8').setNumberFormat('0"%"');
    sh.getRange('B9').setNumberFormat('#,##0');
    sh.getRange('B12').setNumberFormat('$#,##0');

    // Жёсткая валидация всех управляющих параметров
    sh.getRange('B4').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(3, 12).setAllowInvalid(false).build());
    sh.getRange('B5').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).build());
    sh.getRange('B6').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0.20, 0.65).setAllowInvalid(false).build());
    sh.getRange('B7').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(38, 70).setAllowInvalid(false).build());
    sh.getRange('B8').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(60, 95).setAllowInvalid(false).build());
    sh.getRange('B9').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 10000).setAllowInvalid(false).build());
    sh.getRange('B10').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(false).build());
    sh.getRange('B12').setDataValidation(SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).build());

    sh.setColumnWidth(1, 340);
    sh.setColumnWidth(2, 160);
    sh.setColumnWidth(3, 540);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 28);
    sh.setRowHeights(4, 9, 28);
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

function invalidateSettingsCacheV19_() {
  try { CacheService.getScriptCache().remove('CFG_V19_JSON'); } catch (e) {}
}

function readSettingsV19_(ss) {
  const sh = ensureSettingsTabV19_(ss, false);
  const v = sh.getRange('B4:B12').getValues().map(r => r[0]);
  const num = (x, d) => {
    if (x === null || x === undefined) return d;
    if (typeof x === 'number') return isFinite(x) ? x : d;
    let s = String(x).replace(/[\s\u00A0\u202F$%]+/g, '');
    if (!s) return d;
    if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
    const n = Number(s);
    return isFinite(n) ? n : d;
  };
  const yes = x => {
    const s = String(x || '').trim().toUpperCase();
    return s === 'ДА' || s === 'YES' || s === 'TRUE' || s === '1';
  };
  const fibMin = Math.max(38, Math.min(70, num(v[3], 50)));
  const fibMax = Math.max(fibMin + 10, Math.min(95, num(v[4], 88)));
  const cfg = {
    swingLen: Math.max(3, Math.min(12, Math.round(num(v[0], 5)))),
    minVol24: Math.max(0, num(v[1], 0)),
    minEff: Math.max(0.20, Math.min(0.65, num(v[2], 0.35))),
    poiFibMin: fibMin,
    poiFibMax: fibMax,
    maxScanPairs: Math.max(0, Math.round(num(v[5], 0))),
    emailEnabled: (v[6] === null || v[6] === undefined || String(v[6]).trim() === '') ? true : yes(v[6]),
    emailTo: String(v[7] || '').trim(),
    minBitunixVol24: Math.max(0, num(v[8], 0))
  };
  try { CacheService.getScriptCache().put('CFG_V19_JSON', JSON.stringify(cfg), 180); } catch (ce) {}
  return cfg;
}

function readSettingsFastV19_(ss) {
  try {
    const raw = CacheService.getScriptCache().get('CFG_V19_JSON');
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return readSettingsV19_(ss);
}


// ===================== ЗАГРУЗКА BITUNIX + 6 ВНЕШНИХ БИРЖ =====================
function fetchExternalVolsV19_(forceRefresh) {
  const CACHE_KEY = 'EXT_VOL7_V195_';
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
  try {
    resps = UrlFetchApp.fetchAll(reqs);
  } catch (e) {
    const fbStart = Date.now();
    resps = reqs.map(r => {
      if ((Date.now() - fbStart) > 40000) return null;
      try { return UrlFetchApp.fetch(r.url, r); } catch (fe) { return null; }
    });
  }

  const map = {};
  let okCount = 0;
  let exAdded = 0;
  const addEx = (rawBase, exKey, volUsd, refPrice, multOverride) => {
    const v = Math.round(Number(volUsd) || 0);
    if (!(isFinite(v) && v > 0)) return;
    const rawP = Number(refPrice);
    if (!(isFinite(rawP) && rawP > 0)) return;
    const b = stripMultBaseV19_(rawBase);
    if (!b || b.indexOf('STOCK') >= 0) return;
    const mult = (isFinite(Number(multOverride)) && Number(multOverride) > 0) ? Number(multOverride) : getMultFactorV19_(rawBase);
    const unitP = rawP / mult;
    if (!(isFinite(unitP) && unitP > 0)) return;
    if (!map[b]) map[b] = {};
    if (!Array.isArray(map[b][exKey])) {
      map[b][exKey] = [{ v: v, p: unitP, m: 1 }];
    } else {
      let merged = false;
      const arr = map[b][exKey];
      for (let idx = 0; idx < arr.length; idx++) {
        if (isPriceCompatibleV19_(arr[idx].p, unitP, 1, 1)) {
          arr[idx].v += v;
          merged = true;
          break;
        }
      }
      if (!merged) arr.push({ v: v, p: unitP, m: 1 });
    }
    exAdded++;
  };

  try {
    exAdded = 0;
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const j = JSON.parse(resps[0].getContentText());
      (j.data || []).forEach(t => {
        const id = String(t.instId || '');
        if (!id.endsWith('-USDT-SWAP') || id.toUpperCase().indexOf('STOCK') >= 0) return;
        const last = firstPosNumV19_(t.last, t.markPx);
        addEx(normBaseV19_(id), 'okx', Number(t.volCcy24h || 0) * last, last);
      });
      if (exAdded > 0) okCount++;
    }
  } catch (e) {}

  try {
    exAdded = 0;
    if (resps[1] && resps[1].getResponseCode() === 200) {
      const arr = JSON.parse(resps[1].getContentText());
      if (Array.isArray(arr)) {
        arr.forEach(t => {
          const c = String(t.contract || '');
          if (!c.endsWith('_USDT') || c.toUpperCase().indexOf('STOCK') >= 0) return;
          addEx(normBaseV19_(c), 'gate', firstPosNumV19_(t.volume_24h_settle, t.volume_24h_quote), firstPosNumV19_(t.last, t.mark_price));
        });
        if (exAdded > 0) okCount++;
      }
    }
  } catch (e) {}

  try {
    exAdded = 0;
    if (resps[2] && resps[2].getResponseCode() === 200) {
      const j = JSON.parse(resps[2].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDT') || sym.toUpperCase().indexOf('STOCK') >= 0) return;
        addEx(normBaseV19_(sym), 'bg', firstPosNumV19_(t.quoteVolume, t.usdtVolume), firstPosNumV19_(t.lastPr, t.markPrice));
      });
      if (exAdded > 0) okCount++;
    }
  } catch (e) {}

  try {
    exAdded = 0;
    if (resps[3] && resps[3].getResponseCode() === 200) {
      const j = JSON.parse(resps[3].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('_USDT') || sym.toUpperCase().indexOf('STOCK') >= 0) return;
        addEx(normBaseV19_(sym), 'mexc', Number(t.amount24 || 0), firstPosNumV19_(t.lastPrice, t.fairPrice));
      });
      if (exAdded > 0) okCount++;
    }
  } catch (e) {}

  try {
    exAdded = 0;
    if (resps[4] && resps[4].getResponseCode() === 200) {
      const j = JSON.parse(resps[4].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDTM') || sym.toUpperCase().indexOf('STOCK') >= 0) return;
        addEx(normBaseV19_(sym), 'kc', Number(t.turnoverOf24h || 0), firstPosNumV19_(t.lastTradePrice, t.markPrice));
      });
      if (exAdded > 0) okCount++;
    }
  } catch (e) {}

  try {
    exAdded = 0;
    if (resps[5] && resps[5].getResponseCode() === 200) {
      const j = JSON.parse(resps[5].getContentText());
      if (Array.isArray(j) && j.length >= 2 && j[0] && Array.isArray(j[0].universe) && Array.isArray(j[1])) {
        const uni = j[0].universe, ctx = j[1];
        for (let i = 0; i < Math.min(uni.length, ctx.length); i++) {
          const rawName = String(uni[i].name || '').trim();
          const isHlK = /^k[A-Z]/.test(rawName);
          const normName = rawName.replace(/^k(?=[A-Z])/, '').toUpperCase();
          addEx(normName, 'hl', Number(ctx[i].dayNtlVlm || 0), firstPosNumV19_(ctx[i].markPx, ctx[i].midPx), isHlK ? 1e3 : undefined);
        }
        if (exAdded > 0) okCount++;
      }
    }
  } catch (e) {}

  const result = { map: map, okCount: okCount };
  const ttl = (okCount >= 5) ? 3300 : 300;
  if (okCount > 0 && Object.keys(map).length > 0) cachePutChunkedV19_(CACHE_KEY, result, ttl);
  return result;
}

function computeListingDiffV19_(prevSyms, currSyms) {
  const prevSet = {};
  const currSet = {};
  (prevSyms || []).forEach(s => { if (s) prevSet[s] = true; });
  (currSyms || []).forEach(s => { if (s) currSet[s] = true; });
  const listed = [];
  const delisted = [];
  Object.keys(currSet).forEach(s => { if (!prevSet[s]) listed.push(s); });
  Object.keys(prevSet).forEach(s => { if (!currSet[s]) delisted.push(s); });
  listed.sort();
  delisted.sort();
  return { listed: listed, delisted: delisted };
}

function syncListingDelistingV19_(openSyms, nowStr) {
  const res = { listed: [], delisted: [], changed: false, badge: '' };
  if (!openSyms || openSyms.length < 100) {
    res.badge = 'Листинг/делистинг: ожидание полного списка';
    return res;
  }
  try {
    const props = PropertiesService.getScriptProperties();
    const prevN = Number(props.getProperty('OPEN_USDT_V19_N') || 0);
    let prevSyms = null;
    if (prevN > 0) {
      let rawPrev = '';
      for (let i = 0; i < prevN; i++) rawPrev += (props.getProperty('OPEN_USDT_V19_' + i) || '');
      if (rawPrev) prevSyms = rawPrev.split(',').filter(Boolean);
    }

    const saveSnapshot = (syms) => {
      const sorted = syms.slice().sort();
      const joined = sorted.join(',');
      const chunkSize = 6000;
      const chunks = [];
      for (let i = 0; i < joined.length; i += chunkSize) chunks.push(joined.slice(i, i + chunkSize));
      const map = { OPEN_USDT_V19_N: String(chunks.length) };
      for (let i = 0; i < chunks.length; i++) map['OPEN_USDT_V19_' + i] = chunks[i];
      props.setProperties(map, false);
      for (let k = chunks.length; k < prevN; k++) {
        try { props.deleteProperty('OPEN_USDT_V19_' + k); } catch (de) {}
      }
    };

    if (!prevSyms || prevSyms.length < 100) {
      saveSnapshot(openSyms);
      res.badge = 'Листинг/делистинг: база (' + openSyms.length + ' OPEN USDT)';
      return res;
    }

    const diff = computeListingDiffV19_(prevSyms, openSyms);
    if (prevSyms.length >= 200 && diff.delisted.length >= Math.floor(prevSyms.length * 0.4)) {
      res.badge = 'Листинг/делистинг: аномальный ответ API (снимок сохранён)';
      return res;
    }
    res.listed = diff.listed;
    res.delisted = diff.delisted;
    res.changed = (diff.listed.length > 0 || diff.delisted.length > 0);

    if (res.changed) {
      const safeNow = String(nowStr || '');
      const tsPart = safeNow.length >= 16 ? safeNow.slice(5, 16) : (safeNow || 'n/a');
      const fmtList = (arr) => arr.length ? (arr.slice(0, 4).join(', ') + (arr.length > 4 ? ' +' + (arr.length - 4) : '')) : '';
      const parts = [];
      if (diff.listed.length) parts.push('Листинг +' + diff.listed.length + ' (' + fmtList(diff.listed) + ')');
      if (diff.delisted.length) parts.push('Делистинг -' + diff.delisted.length + ' (' + fmtList(diff.delisted) + ')');
      const badge = parts.join(' · ') + ' [' + tsPart + ']';
      saveSnapshot(openSyms);
      res.badge = badge;
      props.setProperty('LAST_LIST_CHG_USDT_V19', res.badge);
    } else {
      const lastChg = props.getProperty('LAST_LIST_CHG_USDT_V19') || '';
      res.badge = lastChg ? ('Посл.: ' + lastChg) : 'Листинг/делистинг: без изменений';
    }
  } catch (e) {
    res.badge = 'Листинг/делистинг: ошибка';
  }
  return res;
}

function loadFallbackOpenSetV19_() {
  const cached = cacheGetChunkedV19_('BITUNIX_OPEN_USDT_V19_');
  if (cached && Object.keys(cached).length >= 100) return cached;
  try {
    const props = PropertiesService.getScriptProperties();
    const prevN = Number(props.getProperty('OPEN_USDT_V19_N') || 0);
    if (prevN > 0) {
      let rawPrev = '';
      for (let i = 0; i < prevN; i++) rawPrev += (props.getProperty('OPEN_USDT_V19_' + i) || '');
      const list = rawPrev.split(',').filter(Boolean);
      const set = {};
      list.forEach(s => { if (isUsdtFuturesSymV19_(s)) set[s] = true; });
      if (Object.keys(set).length >= 100) return set;
    }
  } catch (e) {}
  return null;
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
  let tradfiApiSet = {};
  let freshOpenSet = false;
  let nonOpenCount = 0;
  if (resps[0] && resps[0].getResponseCode() === 200) {
    try {
      const pj = JSON.parse(resps[0].getContentText());
      const pjCodeOk = (pj.code === undefined) || (pj.code !== null && pj.code !== false && String(pj.code).trim() !== '' && Number(pj.code) === 0);
      if (pjCodeOk && Array.isArray(pj.data) && pj.data.length >= 100) {
        openSet = {};
        tradfiApiSet = {};
        pj.data.forEach(p => {
          if (!p || typeof p !== 'object') return;
          const st = String(p.symbolStatus || p.status || '').toUpperCase().trim();
          const sym = String(p.symbol || '').toUpperCase().trim();
          if (!isUsdtFuturesSymV19_(sym)) return;
          if (st === 'OPEN') {
            openSet[sym] = true;
            if (p.isApiSupported === false) tradfiApiSet[sym] = true;
          } else nonOpenCount++;
        });
        if (Object.keys(openSet).length >= 100) freshOpenSet = true;
        else { openSet = null; tradfiApiSet = {}; }
      }
    } catch (pe) { openSet = null; tradfiApiSet = {}; }
  }

  // Строгий fail-closed: никогда не пропускаем /tickers без фильтра OPEN USDT
  if (!openSet) {
    openSet = loadFallbackOpenSetV19_();
    if (!openSet) throw new Error('Bitunix trading_pairs недоступен и нет сохранённого списка OPEN USDT');
    const cachedTradfi = cacheGetChunkedV19_('BITUNIX_TRADFI_API_V19_');
    if (cachedTradfi && typeof cachedTradfi === 'object') tradfiApiSet = cachedTradfi;
  }

  const j = JSON.parse(resps[1].getContentText());
  const badCode = j && j.code !== undefined && (j.code === null || typeof j.code === 'boolean' || String(j.code).trim() === '' || Number(j.code) !== 0);
  if (!j || badCode || !Array.isArray(j.data)) {
    throw new Error('Bitunix tickers API error: ' + (j && j.code !== undefined ? j.code : 'invalid data'));
  }
  const out = [];
  const seen = {};
  j.data.forEach(t => {
    if (!t || typeof t !== 'object') return;
    const sym = String(t.symbol || '').toUpperCase().trim();
    if (!isUsdtFuturesSymV19_(sym) || !openSet[sym] || seen[sym]) return;
    const last = firstPosNumV19_(t.lastPrice, t.last, t.markPrice);
    if (!(isFinite(last) && last > 0)) return;
    seen[sym] = true;
    const rawOpen = Number(t.open);
    const rawHigh = Number(t.high);
    const rawLow = Number(t.low);
    const rawQv = Number(t.quoteVol);
    const rawBv = Number(t.baseVol);
    const open = (isFinite(rawOpen) && rawOpen > 0) ? rawOpen : 0;
    const high = (isFinite(rawHigh) && rawHigh > 0) ? rawHigh : 0;
    const low = (isFinite(rawLow) && rawLow > 0) ? rawLow : 0;
    const chgPct = open > 0 ? ((last - open) / open) * 100 : 0;
    const qv = (isFinite(rawQv) && rawQv > 0) ? rawQv : ((isFinite(rawBv) && rawBv > 0) ? (rawBv * last) : 0);
    const mkt = isTradfiV19_(sym, tradfiApiSet) ? 'TradFi' : 'Крипто';
    out.push({ sym: sym, mkt: mkt, isUsdt: true, last: last, chgPct: isFinite(chgPct) ? chgPct : 0, high: high, low: low, qv: Math.round(qv) });
  });

  if (freshOpenSet) {
    cachePutChunkedV19_('BITUNIX_OPEN_USDT_V19_', openSet, 1800);
    cachePutChunkedV19_('BITUNIX_TRADFI_API_V19_', tradfiApiSet, 1800);
  }
  return { tickers: out, openSet: openSet, openSyms: Object.keys(openSet), tradfiApiSet: tradfiApiSet, freshOpenSet: freshOpenSet, nonOpenCount: nonOpenCount };
}


// ===================== ЯДРО v19.7: 4H LUXALGO (5 СВИНГОВ) + ANTI-CHOP + POI =====================
function parseClosedBarsV19_(jsonText, tfMin, nowMs) {
  const j = (typeof jsonText === 'string') ? JSON.parse(jsonText) : jsonText;
  const badCode = j && j.code !== undefined && (j.code === null || typeof j.code === 'boolean' || String(j.code).trim() === '' || Number(j.code) !== 0);
  if (!j || badCode || !Array.isArray(j.data)) {
    throw new Error('Bitunix kline API error: ' + (j && j.code !== undefined ? String(j.code) : 'invalid data'));
  }
  const rawBars = [];
  for (let i = 0; i < j.data.length; i++) {
    const k = j.data[i];
    if (!k || typeof k !== 'object') continue;
    let ts = Number(k.time);
    if (isFinite(ts) && ts > 0 && ts < 1e12) ts *= 1000;
    const o = Number(k.open);
    const c = Number(k.close);
    const rawH = Number(k.high);
    const rawL = Number(k.low);
    if (!(isFinite(ts) && ts > 0 && isFinite(o) && o > 0 && isFinite(c) && c > 0 && isFinite(rawH) && rawH > 0 && isFinite(rawL) && rawL > 0)) continue;
    rawBars.push({ ts: ts, o: o, h: Math.max(rawH, o, c), l: Math.min(rawL, o, c), c: c });
  }
  rawBars.sort((a, b) => a.ts - b.ts);
  const bars = [];
  for (let i = 0; i < rawBars.length; i++) {
    if (bars.length && bars[bars.length - 1].ts === rawBars[i].ts) {
      bars[bars.length - 1] = rawBars[i];
    } else {
      bars.push(rawBars[i]);
    }
  }

  // Отбрасываем текущую незакрытую свечу (для 1W выравниваем по понедельнику 00:00 UTC)
  const nowNum = (typeof nowMs === 'boolean' || nowMs === null || nowMs === undefined || String(nowMs).trim() === '') ? NaN : Number(nowMs);
  const now = (isFinite(nowNum) && nowNum > 0) ? nowNum : Date.now();
  let curOpen;
  if (tfMin === 10080) {
    const WEEK_MS = 7 * 86400000;
    const THU_TO_MON = 3 * 86400000;
    curOpen = Math.floor((now + THU_TO_MON) / WEEK_MS) * WEEK_MS - THU_TO_MON;
  } else {
    const tfMs = (tfMin || 240) * 60000;
    curOpen = Math.floor(now / tfMs) * tfMs;
  }
  while (bars.length && bars[bars.length - 1].ts >= curOpen) bars.pop();
  return bars;
}

function parse4hClosedBarsV19_(jsonText, nowMs) {
  return parseClosedBarsV19_(jsonText, 240, nowMs);
}

/**
 * Извлекает точную цену закрытия предыдущего дневного бара по UTC (00:00 UTC) из закрытых 4H или 1D свечей.
 * Используется для расчёта дневного % изменения строго как в TradingView (от 00:00 UTC, а не скользящих 24ч).
 */
function extractUtcDayRefFromBarsV19_(bars, nowMs) {
  if (!bars || !bars.length) return 0;
  const nowNum = Number(nowMs);
  const now = (nowMs !== null && nowMs !== undefined && typeof nowMs !== 'boolean' && String(nowMs).trim() !== '' && isFinite(nowNum) && nowNum > 0) ? nowNum : Date.now();
  const today00Utc = Math.floor(now / 86400000) * 86400000;
  let bestPrevTs = -Infinity, bestPrevClose = 0;
  let exactTodayOpen = 0;
  let earliestTodayTs = Infinity, earliestTodayOpen = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (!b || typeof b.ts !== 'number' || !isFinite(b.ts)) continue;
    if (b.ts < today00Utc) {
      if (b.ts > bestPrevTs && isFinite(b.c) && b.c > 0) {
        bestPrevTs = b.ts;
        bestPrevClose = b.c;
      }
    } else if (b.ts === today00Utc) {
      if (isFinite(b.o) && b.o > 0) exactTodayOpen = b.o;
    } else if (b.ts > today00Utc) {
      if (b.ts < earliestTodayTs && isFinite(b.o) && b.o > 0) {
        earliestTodayTs = b.ts;
        earliestTodayOpen = b.o;
      }
    }
  }
  if (bestPrevClose > 0 && (today00Utc - bestPrevTs) <= 7 * 86400000) return bestPrevClose;
  if (exactTodayOpen > 0) return exactTodayOpen;
  if (earliestTodayOpen > 0) return earliestTodayOpen;
  return 0;
}

function calcUtcDayChgPctV19_(livePrice, utcRefClose, fallbackRollingChg) {
  const lp = Number(livePrice);
  const ref = Number(utcRefClose);
  if (isFinite(lp) && lp > 0 && isFinite(ref) && ref > 0) return ((lp - ref) / ref) * 100;
  const fb = Number(fallbackRollingChg);
  return isFinite(fb) ? fb : 0;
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
 * Шаг 1 (кэшируемый на всю 4H свечу): извлечение чистой 4H структуры LuxAlgo из закрытых 4H свечей.
 * Не зависит от livePrice и poiFibMin/Max — кэшируется на 4 часа для всех ~800+ пар Bitunix.
 */
function extract4hStructureStateV19_(bars, cfg) {
  cfg = cfg || {};
  const size = cfg.swingLen || 5;
  if (!bars || bars.length < size * 4 + 20) {
    return { st: 'NO_DATA', reason: 'Мало 4H свечей' };
  }

  const atr = calcAtr14V19_(bars);
  if (!(atr > 0)) return { st: 'NO_DATA', reason: 'Нулевой ATR' };

  // Локальный 14-барный ATR для каждого бара (защита исторических свингов от одиночного спайка в хвосте)
  const localAtr = new Array(bars.length);
  const trArr = new Array(bars.length);
  let trSum = 0;
  for (let i = 0; i < bars.length; i++) {
    const prevC = (i > 0) ? bars[i - 1].c : bars[i].o;
    const tr = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - prevC), Math.abs(bars[i].l - prevC));
    trArr[i] = (isFinite(tr) && tr > 0) ? tr : 0;
    trSum += trArr[i];
    if (i >= 14) trSum -= trArr[i - 14];
    const a = trSum / Math.min(i + 1, 14);
    localAtr[i] = (isFinite(a) && a > 0) ? a : atr;
  }
  const segAtr = (i1, i2) => ((localAtr[i1] || atr) + (localAtr[i2] || atr)) * 0.5;

  // 1. Истинные симметричные свинги Pivot High / Pivot Low (size слева И size справа, переиспользование findAlternatingPivotsV19_)
  const swings = findAlternatingPivotsV19_(bars, size);
  const zlEnabled = Boolean(ZL_CONFIG_V199 && ZL_CONFIG_V199.enabled);

  if (swings.length < 4 || (swings.length === 4 && !zlEnabled)) {
    return { st: 'NO_STRUCT', reason: 'Найдено меньше 5 подтверждённых 4H свингов (' + swings.length + ')' };
  }

  // 2. Последние 5 (или 4 для PATH A / ZL2C) чередующихся свингов + проверка свежести
  const isFourSwingZl = (swings.length === 4);
  const sw = isFourSwingZl ? swings.slice(-4) : swings.slice(-5);
  const chainStr = sw.map(x => x.t + ':' + fmtPriceV19_(x.p)).join(' → ');

  if ((bars.length - 1 - sw[sw.length - 1].i) > 36) {
    return { st: 'CHOP', reason: 'Устаревшая структура (последний свинг > 6 дней назад)', chain: chainStr, eff: 0 };
  }

  const highs = sw.filter(x => x.t === 'H');
  const lows = sw.filter(x => x.t === 'L');

  let isLongStruct = true;
  for (let i = 1; i < highs.length; i++) {
    if (!(highs[i].p > highs[i - 1].p + 0.5 * segAtr(highs[i - 1].i, highs[i].i))) isLongStruct = false;
  }
  for (let i = 1; i < lows.length; i++) {
    if (!(lows[i].p > lows[i - 1].p + 0.4 * segAtr(lows[i - 1].i, lows[i].i))) isLongStruct = false;
  }

  let isShortStruct = true;
  for (let i = 1; i < highs.length; i++) {
    if (!(highs[i].p < highs[i - 1].p - 0.4 * segAtr(highs[i - 1].i, highs[i].i))) isShortStruct = false;
  }
  for (let i = 1; i < lows.length; i++) {
    if (!(lows[i].p < lows[i - 1].p - 0.5 * segAtr(lows[i - 1].i, lows[i].i))) isShortStruct = false;
  }

  // S2-02: Проверка взаимного порядка соседних экстремумов H > L (отбраковка инвертированных свингов вроде HL >= prev HH)
  for (let k = 1; k < sw.length; k++) {
    const hiSwing = (sw[k].t === 'H') ? sw[k] : sw[k - 1];
    const loSwing = (sw[k].t === 'L') ? sw[k] : sw[k - 1];
    if (!(hiSwing.p > loSwing.p)) {
      isLongStruct = false;
      isShortStruct = false;
      break;
    }
  }

  if (!isLongStruct && !isShortStruct) {
    return { st: 'CHOP', reason: 'Нет чётких HH/HL или LH/LL (запил / равные хаи-лои)', chain: chainStr, eff: 0 };
  }

  const dir = isLongStruct ? 'LONG' : 'SHORT';
  if (isFourSwingZl && ((dir === 'LONG' && sw[3].t !== 'L') || (dir === 'SHORT' && sw[3].t !== 'H'))) {
    return { st: 'NO_STRUCT', reason: 'Найдено меньше 5 подтверждённых 4H свингов (' + swings.length + ')' };
  }

  // 2B. Обязательный истинный BOS с закреплением (≥ 2 закрытия 4H подряд + без SFP-свипа на пике)
  const checkBosAcceptance = (fromIdx, toIdx, breakLvl) => {
    if (fromIdx > toIdx || toIdx < 0 || fromIdx >= bars.length) {
      return { ok: false, emptyWindow: true, totalCloses: 0, maxConsec: 0, sfpPeak: false, extIdx: -1, extP: (dir === 'LONG') ? -Infinity : Infinity, returnedInside: false };
    }
    let consec = 0, maxConsec = 0, totalCloses = 0, lastBeyondIdx = -1;
    let extIdx = -1, extP = (dir === 'LONG') ? -Infinity : Infinity;
    for (let m = fromIdx; m <= toIdx; m++) {
      const beyond = (dir === 'LONG') ? (bars[m].c > breakLvl) : (bars[m].c < breakLvl);
      if (beyond) {
        consec++;
        totalCloses++;
        lastBeyondIdx = m;
        if (consec > maxConsec) maxConsec = consec;
      } else {
        consec = 0;
      }
      if (dir === 'LONG' && bars[m].h > extP) { extP = bars[m].h; extIdx = m; }
      if (dir === 'SHORT' && bars[m].l < extP) { extP = bars[m].l; extIdx = m; }
    }
    const lastClose = (toIdx >= fromIdx && toIdx >= 0 && toIdx < bars.length) ? bars[toIdx].c : NaN;
    const returnedInside = isFinite(lastClose) && (dir === 'LONG' ? (lastClose <= breakLvl) : (lastClose >= breakLvl));
    const rawSfpPeak = (extIdx >= 0) &&
      (dir === 'LONG' ? (extP > breakLvl && bars[extIdx].c <= breakLvl) : (extP < breakLvl && bars[extIdx].c >= breakLvl)) &&
      (lastBeyondIdx < extIdx);
    // S2-04: подтверждённое закрепление (maxConsec >= 2) не затирается одиночной тенью на пике
    const sfpPeak = rawSfpPeak && maxConsec < 2;
    return { ok: maxConsec >= 2 && !sfpPeak, emptyWindow: false, totalCloses: totalCloses, maxConsec: maxConsec, sfpPeak: sfpPeak, extIdx: extIdx, extP: extP, returnedInside: returnedInside };
  };

  if (dir === 'LONG') {
    for (let i = 1; i < highs.length; i++) {
      const hiPos = sw.indexOf(highs[i]);
      const endM = (hiPos >= 0 && hiPos + 1 < sw.length) ? sw[hiPos + 1].i : (bars.length - 1);
      const bos = checkBosAcceptance(highs[i - 1].i + 1, endM, highs[i - 1].p);
      if (!bos.ok) {
        const msg = bos.emptyWindow
          ? ('Нет свечей для подтверждения BOS выше ' + fmtPriceV19_(highs[i - 1].p))
          : (bos.totalCloses === 0
            ? ('Нет BOS закрытием 4H выше ' + fmtPriceV19_(highs[i - 1].p) + ' (прокол тенью)')
            : ('Свип ликвидности выше ' + fmtPriceV19_(highs[i - 1].p) + ' без закрепления (SFP)'));
        return { st: 'CHOP', dir: dir, reason: msg, chain: chainStr, eff: 0 };
      }
    }
  } else {
    for (let i = 1; i < lows.length; i++) {
      const loPos = sw.indexOf(lows[i]);
      const endM = (loPos >= 0 && loPos + 1 < sw.length) ? sw[loPos + 1].i : (bars.length - 1);
      const bos = checkBosAcceptance(lows[i - 1].i + 1, endM, lows[i - 1].p);
      if (!bos.ok) {
        const msg = bos.emptyWindow
          ? ('Нет свечей для подтверждения BOS ниже ' + fmtPriceV19_(lows[i - 1].p))
          : (bos.totalCloses === 0
            ? ('Нет BOS закрытием 4H ниже ' + fmtPriceV19_(lows[i - 1].p) + ' (прокол тенью)')
            : ('Свип ликвидности ниже ' + fmtPriceV19_(lows[i - 1].p) + ' без закрепления (SFP)'));
        return { st: 'CHOP', dir: dir, reason: msg, chain: chainStr, eff: 0 };
      }
    }
  }

  // 3. Жёсткий Anti-Chop (по локальному ATR плеча, устойчив к спайкам в хвосте)
  let totalPath = 0;
  for (let k = 1; k < sw.length; k++) {
    if (sw[k].i === sw[k - 1].i) {
      return { st: 'CHOP', dir: dir, reason: 'Вырожденный свинг на одной outside-свече', chain: chainStr, eff: 0 };
    }
    const legSz = Math.abs(sw[k].p - sw[k - 1].p);
    if (legSz < 1.5 * segAtr(sw[k - 1].i, sw[k].i)) {
      return { st: 'CHOP', dir: dir, reason: 'Мелкий свинг < 1.5×ATR (шум/запил)', chain: chainStr, eff: 0 };
    }
    totalPath += legSz;
  }
  const minEff = cfg.minEff || 0.35;
  let eff = 0;
  if (!isFourSwingZl) {
    const netMove = Math.abs(sw[4].p - sw[0].p);
    if (netMove < 3.0 * segAtr(sw[0].i, sw[4].i)) {
      return { st: 'CHOP', dir: dir, reason: 'Слабое общее смещение < 3.0×ATR (боковик)', chain: chainStr, eff: 0 };
    }
    eff = totalPath > 0 ? (netMove / totalPath) : 0;
    if (eff < minEff) {
      return { st: 'CHOP', dir: dir, reason: 'Низкая чистота тренда (Eff ' + eff.toFixed(2) + ' < ' + minEff + ')', chain: chainStr, eff: Number(eff.toFixed(2)) };
    }
  }

  // 4. Свежесть подхода к POI + Union PATH B (C5: 5 подтверждённых свингов) и PATH A (ZL2C: 2-барный BOS → Zero-Lag пик)
  let impStartIdx, impEndIdx, invLvl, impLow, impHigh;
  let pathMode = 'PATH_B';
  let swingSource = 'C5';
  const isFreshImpulse = !isFourSwingZl && ((dir === 'LONG') ? (sw[4].t === 'H') : (sw[4].t === 'L'));
  if (!isFreshImpulse) {
    pathMode = 'PATH_A';
    swingSource = 'ZL2C';
    const invSw = sw[sw.length - 1];
    const brkSw = sw[sw.length - 2];
    const prevBaseSw = sw[sw.length - 3];
    const freshInv = invSw.p;
    const breakLvl = brkSw.p;
    for (let k = invSw.i + 1; k < bars.length; k++) {
      if (dir === 'LONG' && bars[k].l <= freshInv) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом свежего HL (' + fmtPriceV19_(freshInv) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: freshInv };
      }
      if (dir === 'SHORT' && bars[k].h >= freshInv) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом свежего LH (' + fmtPriceV19_(freshInv) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: freshInv };
      }
    }
    const bosAtrMult = (ZL_CONFIG_V199 && isFinite(Number(ZL_CONFIG_V199.bosAtrMult))) ? Number(ZL_CONFIG_V199.bosAtrMult) : 0.5;
    const bosNeed = (ZL_CONFIG_V199 && ZL_CONFIG_V199.bosMode === '2CLOSE' && ZL_CONFIG_V199.bosConfirmBars) ? ZL_CONFIG_V199.bosConfirmBars : 2;
    const tailCheck = checkBosAcceptance(invSw.i + 1, bars.length - 1, breakLvl);
    const sweptBeyond = tailCheck.extIdx >= 0 && (dir === 'LONG' ? (tailCheck.extP > breakLvl) : (tailCheck.extP < breakLvl));
    const hasValidTailBos = tailCheck.ok && (dir === 'LONG' ? (tailCheck.extP > breakLvl + bosAtrMult * atr) : (tailCheck.extP < breakLvl - bosAtrMult * atr));
    if (!hasValidTailBos) {
      // S2-04: помечаем хвост WAIT_BOS как SFP только если цена реально вернулась внутрь уровня breakLvl
      if (sweptBeyond && tailCheck.returnedInside) {
        return {
          st: 'CHOP',
          dir: dir,
          reason: 'Свип ликвидности за ' + fmtPriceV19_(breakLvl) + ' без закрепления (SFP)',
          chain: chainStr,
          eff: Number(eff.toFixed(2)),
          invLvl: freshInv
        };
      }
      if (isFourSwingZl) {
        return { st: 'NO_STRUCT', reason: 'Найдено меньше 5 подтверждённых 4H свингов (' + swings.length + ')' };
      }
      return {
        st: 'WAIT_BOS',
        dir: dir,
        eff: Number(eff.toFixed(2)),
        chain: chainStr,
        invLvl: freshInv,
        sw4t: invSw.t,
        impBoundsStr: fmtPriceV19_(prevBaseSw.p) + ' → ' + fmtPriceV19_(breakLvl)
      };
    }
    // v19.9 PATH A (ZL2C): свежий подтверждённый BOS (≥ 2 закрытых 4H свечей без SFP) в хвосте после HL/LH -> активный импульс
    impStartIdx = invSw.i;
    invLvl = freshInv;
    impEndIdx = invSw.i + 1;
    let runExt = breakLvl;
    let consecBos = 0, bosConfirmed = false;
    const zlFibMin = cfg.poiFibMin || 50;
    let zlTailMinL = Infinity, zlTailMaxH = -Infinity, zlHitPoi = false, zlBounced = false;
    for (let k = invSw.i + 1; k < bars.length; k++) {
      const beyond = (dir === 'LONG') ? (bars[k].c > breakLvl) : (bars[k].c < breakLvl);
      if (!bosConfirmed) {
        if (beyond) {
          consecBos++;
          if (dir === 'LONG' && bars[k].h > runExt) { runExt = bars[k].h; impEndIdx = k; }
          if (dir === 'SHORT' && bars[k].l < runExt) { runExt = bars[k].l; impEndIdx = k; }
          if (consecBos >= bosNeed) bosConfirmed = true;
        } else {
          consecBos = 0;
          runExt = breakLvl;
          impEndIdx = invSw.i + 1;
        }
      } else {
        // v19.9.1: после завершённого отката в POI + отбоя >= 1.5*ATR не сдвигаем impEndIdx,
        // чтобы outside-свеча (h > runExt, l <= bounceInv, c > breakLvl) не маскировала слом bounceInv
        if (zlBounced) break;
        let extended = false;
        if (beyond) {
          if (dir === 'LONG' && bars[k].h > runExt) { runExt = bars[k].h; impEndIdx = k; extended = true; }
          if (dir === 'SHORT' && bars[k].l < runExt) { runExt = bars[k].l; impEndIdx = k; extended = true; }
        } else {
          if (dir === 'LONG' && bars[k].c > runExt) { runExt = Math.max(runExt, bars[k].h); impEndIdx = k; extended = true; }
          if (dir === 'SHORT' && bars[k].c < runExt) { runExt = Math.min(runExt, bars[k].l); impEndIdx = k; extended = true; }
        }
        if (extended) {
          zlTailMinL = Infinity; zlTailMaxH = -Infinity; zlHitPoi = false;
        } else {
          const curRange = Math.abs(runExt - freshInv);
          if (curRange > 0) {
            if (dir === 'LONG') {
              if (bars[k].l < zlTailMinL) zlTailMinL = bars[k].l;
              if (((runExt - zlTailMinL) / curRange) * 100 >= zlFibMin) zlHitPoi = true;
              if (zlHitPoi && bars[k].c >= zlTailMinL + 1.5 * atr) zlBounced = true;
            } else {
              if (bars[k].h > zlTailMaxH) zlTailMaxH = bars[k].h;
              if (((zlTailMaxH - runExt) / curRange) * 100 >= zlFibMin) zlHitPoi = true;
              if (zlHitPoi && bars[k].c <= zlTailMaxH - 1.5 * atr) zlBounced = true;
            }
          }
        }
      }
    }
    const hasValidCloseExt = bosConfirmed && (dir === 'LONG' ? (runExt > breakLvl + bosAtrMult * atr) : (runExt < breakLvl - bosAtrMult * atr));
    if (!hasValidCloseExt) {
      if (isFourSwingZl) {
        return { st: 'NO_STRUCT', reason: 'Найдено меньше 5 подтверждённых 4H свингов (' + swings.length + ')' };
      }
      return {
        st: 'WAIT_BOS',
        dir: dir,
        eff: Number(eff.toFixed(2)),
        chain: chainStr,
        invLvl: freshInv,
        sw4t: invSw.t,
        impBoundsStr: fmtPriceV19_(prevBaseSw.p) + ' → ' + fmtPriceV19_(breakLvl)
      };
    }
    impLow = (dir === 'LONG') ? freshInv : runExt;
    impHigh = (dir === 'LONG') ? runExt : freshInv;
    if (isFourSwingZl) {
      const netMoveZl = Math.abs(runExt - sw[0].p);
      if (netMoveZl < 3.0 * segAtr(sw[0].i, impEndIdx)) {
        return { st: 'CHOP', dir: dir, reason: 'Слабое общее смещение < 3.0×ATR (боковик)', chain: chainStr, eff: 0 };
      }
      const totalPathZl = totalPath + Math.abs(runExt - invSw.p);
      eff = totalPathZl > 0 ? (netMoveZl / totalPathZl) : 0;
      if (eff < minEff) {
        return { st: 'CHOP', dir: dir, reason: 'Низкая чистота тренда (Eff ' + eff.toFixed(2) + ' < ' + minEff + ')', chain: chainStr, eff: Number(eff.toFixed(2)) };
      }
    }
  } else {
    impStartIdx = sw[3].i;
    impEndIdx = sw[4].i;
    invLvl = sw[3].p;
    impLow = (dir === 'LONG') ? sw[3].p : sw[4].p;
    impHigh = (dir === 'LONG') ? sw[4].p : sw[3].p;

    // Учитываем продолжение импульса в хвосте (только при закрытии за impHigh/impLow — S2-01, слом HL/LH строго закрытием)
    for (let k = impEndIdx + 1; k < bars.length; k++) {
      if (dir === 'LONG' && bars[k].l <= invLvl) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом HL (' + fmtPriceV19_(invLvl) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: invLvl };
      }
      if (dir === 'SHORT' && bars[k].h >= invLvl) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом LH (' + fmtPriceV19_(invLvl) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: invLvl };
      }
      if (dir === 'LONG' && bars[k].c > impHigh) { impHigh = Math.max(impHigh, bars[k].h); impEndIdx = k; }
      if (dir === 'SHORT' && bars[k].c < impLow) { impLow = Math.min(impLow, bars[k].l); impEndIdx = k; }
    }
  }

  const impRange = impHigh - impLow;
  const impAtr = segAtr(impStartIdx, impEndIdx);
  if (impRange < 2.0 * impAtr) {
    if (!isFreshImpulse) {
      if (isFourSwingZl) {
        return { st: 'CHOP', dir: dir, reason: 'Слабый импульс < 2.0×ATR', chain: chainStr, eff: Number(eff.toFixed(2)) };
      }
      return {
        st: 'WAIT_BOS',
        dir: dir,
        eff: Number(eff.toFixed(2)),
        chain: chainStr,
        invLvl: invLvl,
        sw4t: sw[sw.length - 1].t,
        impBoundsStr: fmtPriceV19_(sw[sw.length - 3].p) + ' → ' + fmtPriceV19_(sw[sw.length - 2].p)
      };
    }
    return { st: 'CHOP', dir: dir, reason: 'Слабый импульс < 2.0×ATR', chain: chainStr, eff: Number(eff.toFixed(2)) };
  }

  // 5B. Истинный немитигированный 4H Order Block у основания импульса (проверка пробоя с obIdx+1, fallback на sweep-свечу и учёт 50% митигации в хвосте)
  const isObBrokenFrom = (cand, cIdx) => {
    for (let m = cIdx + 1; m < bars.length; m++) {
      if (dir === 'LONG' && bars[m].l < cand.l) return true;
      if (dir === 'SHORT' && bars[m].h > cand.h) return true;
    }
    return false;
  };
  let obBar = null;
  let obIdx = -1;
  for (let k = impStartIdx; k >= Math.max(0, impStartIdx - 3); k--) {
    if ((dir === 'LONG' && bars[k].c < bars[k].o) || (dir === 'SHORT' && bars[k].c > bars[k].o)) {
      if (!isObBrokenFrom(bars[k], k)) { obBar = bars[k]; obIdx = k; break; }
    }
  }
  if (!obBar && impStartIdx + 1 < bars.length) {
    const b1 = bars[impStartIdx + 1];
    const nearBase = (dir === 'LONG') ? (b1.l <= impLow + 0.5 * impAtr) : (b1.h >= impHigh - 0.5 * impAtr);
    if (nearBase && ((dir === 'LONG' && b1.c < b1.o) || (dir === 'SHORT' && b1.c > b1.o)) && !isObBrokenFrom(b1, impStartIdx + 1)) {
      obBar = b1; obIdx = impStartIdx + 1;
    }
  }
  if (!obBar && impStartIdx >= 0 && impStartIdx < bars.length && !isObBrokenFrom(bars[impStartIdx], impStartIdx)) {
    obBar = bars[impStartIdx]; obIdx = impStartIdx;
  }
  if (obBar) {
    const obMid = (obBar.l + obBar.h) * 0.5;
    let obMidTouched = false;
    for (let m = impEndIdx + 1; m < bars.length; m++) {
      if (dir === 'LONG') {
        if (bars[m].l < obBar.l) { obBar = null; break; }
        if (bars[m].l <= obMid) obMidTouched = true;
        if (obMidTouched && bars[m].c > obBar.h) { obBar = null; break; }
      } else if (dir === 'SHORT') {
        if (bars[m].h > obBar.h) { obBar = null; break; }
        if (bars[m].h >= obMid) obMidTouched = true;
        if (obMidTouched && bars[m].c < obBar.l) { obBar = null; break; }
      }
    }
  }

  // 5C. Немитигированные 4H FVG внутри импульса (impStartIdx+1..impEndIdx+1, клиппинг в импульс и сужение остатка при частичной митигации)
  const activeFvgs = [];
  for (let k = Math.max(2, impStartIdx + 1); k <= Math.min(bars.length - 1, impEndIdx + 1); k++) {
    if (dir === 'LONG' && bars[k].l > bars[k - 2].h) {
      let fLo = Math.max(bars[k - 2].h, impLow), fHi = Math.min(bars[k].l, impHigh);
      if (!(fHi > fLo)) continue;
      let mitigated = false;
      for (let m = k + 1; m < bars.length; m++) {
        if (bars[m].l <= fLo) { mitigated = true; break; }
        if (bars[m].l < fHi) fHi = bars[m].l;
      }
      if (!mitigated && fHi > fLo) activeFvgs.push({ lo: fLo, hi: fHi });
    } else if (dir === 'SHORT' && bars[k].h < bars[k - 2].l) {
      let fLo = Math.max(bars[k].h, impLow), fHi = Math.min(bars[k - 2].l, impHigh);
      if (!(fHi > fLo)) continue;
      let mitigated = false;
      for (let m = k + 1; m < bars.length; m++) {
        if (bars[m].h >= fHi) { mitigated = true; break; }
        if (bars[m].h > fLo) fLo = bars[m].h;
      }
      if (!mitigated && fHi > fLo) activeFvgs.push({ lo: fLo, hi: fHi });
    }
  }
  const fibMin = cfg.poiFibMin || 50;
  const fibMax = cfg.poiFibMax || 88;
  const extPoiMin = Math.min(45, fibMin);
  const extPoiMax = Math.max(92, fibMax);
  const targetRet = (fibMin + fibMax) / 2;
  let bestFvg = null;
  let bestFvgScore = Infinity;
  for (let fi = 0; fi < activeFvgs.length; fi++) {
    const f = activeFvgs[fi];
    const fMid = (f.lo + f.hi) / 2;
    const fRet = (dir === 'LONG') ? (((impHigh - fMid) / impRange) * 100) : (((fMid - impLow) / impRange) * 100);
    const inZone = (fRet >= extPoiMin && fRet <= extPoiMax);
    const score = (inZone ? 0 : 1000) + Math.abs(fRet - targetRet);
    if (score < bestFvgScore) {
      bestFvgScore = score;
      bestFvg = f;
    }
  }

  // Проверка слома по теням на закрытых 4H свечах + проверка уже отработанного отбоя от POI в хвосте
  // (S2-03: сохраняем bounceInv и доходим до конца цикла; S2-07: учитываем касание OB/FVG в 45–92%)
  let tailMinL = Infinity, tailMaxH = -Infinity;
  let tailHitPoi = false;
  let bounceInv = null;
  const obTol = 0.15 * atr;
  const fvgTol = 0.10 * atr;
  const didBarHitExtPoi = (priceExtreme, tRet) => {
    if (!(tRet >= extPoiMin && tRet <= extPoiMax)) return false;
    if (obBar && priceExtreme >= obBar.l - obTol && priceExtreme <= obBar.h + obTol) return true;
    for (let fi = 0; fi < activeFvgs.length; fi++) {
      const f = activeFvgs[fi];
      if (priceExtreme >= f.lo - fvgTol && priceExtreme <= f.hi + fvgTol) return true;
    }
    return false;
  };
  for (let k = impEndIdx + 1; k < bars.length; k++) {
    if (dir === 'LONG' && bars[k].l <= invLvl) {
      return { st: 'BROKEN', dir: dir, reason: 'Слом HL (' + fmtPriceV19_(invLvl) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: invLvl };
    }
    if (dir === 'SHORT' && bars[k].h >= invLvl) {
      return { st: 'BROKEN', dir: dir, reason: 'Слом LH (' + fmtPriceV19_(invLvl) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: invLvl };
    }
    if (bounceInv !== null) {
      if (dir === 'LONG' && bars[k].l <= bounceInv) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом свежего HL (' + fmtPriceV19_(bounceInv) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: bounceInv };
      }
      if (dir === 'SHORT' && bars[k].h >= bounceInv) {
        return { st: 'BROKEN', dir: dir, reason: 'Слом свежего LH (' + fmtPriceV19_(bounceInv) + ') на 4H', chain: chainStr, eff: Number(eff.toFixed(2)), invLvl: bounceInv };
      }
      continue;
    }
    if (dir === 'LONG') {
      if (bars[k].l < tailMinL) tailMinL = bars[k].l;
      const tRet = ((impHigh - tailMinL) / impRange) * 100;
      const barRet = ((impHigh - bars[k].l) / impRange) * 100;
      if (tRet >= fibMin || didBarHitExtPoi(bars[k].l, barRet)) tailHitPoi = true;
      if (tailHitPoi && bars[k].c >= tailMinL + 1.5 * atr) {
        bounceInv = tailMinL;
      }
    } else {
      if (bars[k].h > tailMaxH) tailMaxH = bars[k].h;
      const tRet = ((tailMaxH - impLow) / impRange) * 100;
      const barRet = ((bars[k].h - impLow) / impRange) * 100;
      if (tRet >= fibMin || didBarHitExtPoi(bars[k].h, barRet)) tailHitPoi = true;
      if (tailHitPoi && bars[k].c <= tailMaxH - 1.5 * atr) {
        bounceInv = tailMaxH;
      }
    }
  }
  if (bounceInv !== null) {
    return {
      st: 'WAIT_BOS', dir: dir, eff: Number(eff.toFixed(2)), chain: chainStr,
      invLvl: bounceInv, sw4t: (dir === 'LONG' ? 'L' : 'H'),
      impBoundsStr: (dir === 'LONG' ? (fmtPriceV19_(impLow) + ' → ' + fmtPriceV19_(impHigh)) : (fmtPriceV19_(impHigh) + ' → ' + fmtPriceV19_(impLow)))
    };
  }

  const peakVal = (dir === 'LONG') ? impHigh : impLow;
  const activeChainStr = (pathMode === 'PATH_A')
    ? ('⚡ [BOS→Пик] ' + chainStr + ' → ' + (dir === 'LONG' ? 'Пик:' : 'Дно:') + fmtPriceV19_(peakVal))
    : ('✓ [5 свингов] ' + chainStr);

  return {
    st: 'ACTIVE',
    dir: dir,
    eff: Number(eff.toFixed(2)),
    atr: atr,
    chain: activeChainStr,
    pathMode: pathMode,
    swingSource: swingSource,
    sw3Ts: (bars[impStartIdx] && bars[impStartIdx].ts) ? bars[impStartIdx].ts : null,
    peakTs: (bars[impEndIdx] && bars[impEndIdx].ts) ? bars[impEndIdx].ts : null,
    peakVal: peakVal,
    impLow: impLow,
    impHigh: impHigh,
    invLvl: invLvl,
    obLo: obBar ? obBar.l : null,
    obHi: obBar ? obBar.h : null,
    fvgLo: bestFvg ? bestFvg.lo : null,
    fvgHi: bestFvg ? bestFvg.hi : null,
    fvgs: activeFvgs
  };
}

/**
 * Шаг 2 (мгновенный, без HTTP): проверка livePrice относительно 4H структуры и зон POI.
 */
function evaluateLivePoiFromStateV19_(state, livePrice, cfg) {
  cfg = cfg || {};
  if (!state) return { status: 'NO_DATA', reason: 'Мало 4H свечей' };
  livePrice = Number(livePrice);
  if (!(isFinite(livePrice) && livePrice > 0)) {
    return { status: 'NO_DATA', reason: 'Невалидная livePrice' };
  }
  if (state.st !== 'ACTIVE' && state.st !== 'WAIT_BOS') {
    return {
      status: state.st,
      dir: state.dir,
      reason: state.reason || 'Нет чистой 4H структуры',
      chain: state.chain,
      eff: state.eff || 0,
      invLvl: state.invLvl
    };
  }

  const dir = state.dir;
  const invLvlNum = Number(state.invLvl);
  if (!(isFinite(invLvlNum) && invLvlNum > 0)) {
    return { status: 'NO_DATA', dir: dir, reason: 'Некорректный уровень инвалидации в кэше', chain: state.chain, eff: state.eff || 0, invLvl: null };
  }
  if (state.st === 'WAIT_BOS') {
    const freshInv = invLvlNum;
    if ((dir === 'LONG' && livePrice <= freshInv) || (dir === 'SHORT' && livePrice >= freshInv)) {
      return { status: 'BROKEN', dir: dir, reason: 'Цена пробила свежую инвалидацию ' + fmtPriceV19_(freshInv), chain: state.chain, eff: state.eff, invLvl: freshInv };
    }
    const distFresh = Math.abs((livePrice - freshInv) / livePrice) * 100;
    return {
      status: 'STRUCT_WAIT_BOS',
      dir: dir,
      inPoi: false,
      poiLabel: 'Откат отработан (ждём новый BOS)',
      poiCount: 0,
      retracePct: null,
      impBoundsStr: state.impBoundsStr,
      invLvl: freshInv,
      distInvPct: Number(distFresh.toFixed(2)),
      eff: state.eff,
      chain: state.chain,
      oteZoneStr: '—',
      obZoneStr: '—',
      fvgZoneStr: '—',
      hitOte: false, hitOb: false, hitFvg: false,
      reason: 'Чистая 4H структура, но отбой от ' + state.sw4t + ':' + fmtPriceV19_(freshInv) + ' уже сформирован — ждём новый BOS'
    };
  }

  const invLvl = invLvlNum;
  if ((dir === 'LONG' && livePrice <= invLvl) || (dir === 'SHORT' && livePrice >= invLvl)) {
    return { status: 'BROKEN', dir: dir, reason: 'Цена пробила инвалидацию ' + fmtPriceV19_(invLvl), chain: state.chain, eff: state.eff, invLvl: invLvl };
  }

  const impLow = state.impLow, impHigh = state.impHigh, impRange = impHigh - impLow;
  const atr = (isFinite(Number(state.atr)) && Number(state.atr) > 0) ? Number(state.atr) : 0;
  if (!(isFinite(impRange) && impRange > 0)) {
    return { status: 'NO_DATA', dir: dir, reason: 'Нулевой диапазон импульса', chain: state.chain, eff: state.eff || 0, invLvl: invLvl };
  }
  const fibMin = cfg.poiFibMin || 50;
  const fibMax = cfg.poiFibMax || 88;
  const retracePct = (dir === 'LONG')
    ? ((impHigh - livePrice) / impRange) * 100
    : ((livePrice - impLow) / impRange) * 100;

  const oteLo = (dir === 'LONG') ? (impHigh - impRange * (fibMax / 100)) : (impLow + impRange * (fibMin / 100));
  const oteHi = (dir === 'LONG') ? (impHigh - impRange * (fibMin / 100)) : (impLow + impRange * (fibMax / 100));
  const oteZoneStr = fmtPriceV19_(oteLo) + ' – ' + fmtPriceV19_(oteHi);
  const obZoneStr = (state.obLo != null && state.obHi != null) ? (fmtPriceV19_(state.obLo) + ' – ' + fmtPriceV19_(state.obHi)) : 'Нет';
  const fvgList = (Array.isArray(state.fvgs) && state.fvgs.length)
    ? state.fvgs
    : ((state.fvgLo != null && state.fvgHi != null) ? [{ lo: state.fvgLo, hi: state.fvgHi }] : []);

  // Вычисляем касание OB/FVG независимо от верхней границы fibMax (для точной диагностики BTC/ручной проверки),
  // но в воронки IN_POI по-прежнему пускаем строго в зоне Fib (или 45–92% для OB/FVG)
  let hitOb = false, hitFvg = false;
  let matchedFvg = null;
  if (state.obLo != null && state.obHi != null) {
    const tol = 0.15 * atr;
    if (livePrice >= state.obLo - tol && livePrice <= state.obHi + tol) hitOb = true;
  }
  if (fvgList.length) {
    const tol = 0.10 * atr;
    for (let fi = 0; fi < fvgList.length; fi++) {
      const f = fvgList[fi];
      if (livePrice >= f.lo - tol && livePrice <= f.hi + tol) {
        hitFvg = true;
        matchedFvg = f;
        break;
      }
    }
  }
  const displayFvg = matchedFvg || ((state.fvgLo != null && state.fvgHi != null) ? { lo: state.fvgLo, hi: state.fvgHi } : (fvgList[0] || null));
  const fvgZoneStr = displayFvg ? (fmtPriceV19_(displayFvg.lo) + ' – ' + fmtPriceV19_(displayFvg.hi)) : 'Нет';

  const poiTags = [];
  const inPullbackZone = (livePrice > impLow && livePrice < impHigh && retracePct >= fibMin && retracePct <= fibMax);
  const inExtPoiZone = (livePrice > impLow && livePrice < impHigh && retracePct >= Math.min(45, fibMin) && retracePct <= Math.max(92, fibMax));
  let hitOte = false;

  if (inPullbackZone) {
    hitOte = true;
    const zoneName = (dir === 'LONG') ? 'Discount' : 'Premium';
    poiTags.push('Fib ' + Math.round(retracePct) + '% (' + zoneName + ')');
  }
  if (inExtPoiZone) {
    if (hitOb) poiTags.push('4H OB');
    if (hitFvg) poiTags.push('4H FVG');
  }

  const distInvPct = Math.abs((livePrice - invLvl) / livePrice) * 100;
  const impBoundsStr = (dir === 'LONG')
    ? (fmtPriceV19_(impLow) + ' → ' + fmtPriceV19_(impHigh))
    : (fmtPriceV19_(impHigh) + ' → ' + fmtPriceV19_(impLow));

  let poiLabelStr;
  if (poiTags.length) {
    poiLabelStr = (poiTags.length >= 2 ? '🔥 ' : '') + poiTags.join(' + ');
  } else if (retracePct < 0) {
    poiLabelStr = 'Новый экстремум (обновление ' + (dir === 'LONG' ? 'HH' : 'LL') + ')';
  } else if (retracePct > fibMax) {
    const retTxt = (Math.round(retracePct) <= fibMax) ? (Math.ceil(retracePct * 10) / 10).toFixed(1) : String(Math.round(retracePct));
    poiLabelStr = 'Глубокий откат (' + retTxt + '% > ' + fibMax + '%)';
  } else {
    poiLabelStr = 'Вне POI (откат ' + Math.round(retracePct) + '%)';
  }

  const isEarlyApproach38 = Boolean(!poiTags.length && livePrice > impLow && livePrice < impHigh && retracePct >= 38 && retracePct < fibMin);

  return {
    status: poiTags.length ? 'IN_POI' : 'STRUCT_WAIT_POI',
    dir: dir,
    inPoi: poiTags.length > 0,
    poiLabel: poiLabelStr,
    poiCount: poiTags.length,
    retracePct: Math.round(retracePct),
    isEarlyApproach38: isEarlyApproach38,
    pathMode: state.pathMode || 'PATH_B',
    swingSource: state.swingSource || 'C5',
    sw3Ts: state.sw3Ts || null,
    peakTs: state.peakTs || null,
    peakVal: (state.peakVal != null) ? state.peakVal : null,
    impLow: impLow,
    impHigh: impHigh,
    impBoundsStr: impBoundsStr,
    invLvl: invLvl,
    distInvPct: Number(distInvPct.toFixed(2)),
    eff: state.eff,
    chain: state.chain,
    oteZoneStr: oteZoneStr,
    obZoneStr: obZoneStr,
    fvgZoneStr: fvgZoneStr,
    hitOte: hitOte,
    hitOb: hitOb,
    hitFvg: hitFvg,
    reason: poiTags.length ? ('В зоне POI: ' + poiLabelStr) : (retracePct < 0 ? ('Чистая 4H структура, ' + poiLabelStr.toLowerCase() + ' — ждём откат в POI (' + fibMin + '–' + fibMax + '%)') : ('Чистая 4H структура, ждём откат в POI (' + fibMin + '–' + fibMax + '%)'))
  };
}

function analyze4hLuxAlgoV19_(bars, livePrice, cfg) {
  if (!bars || !(livePrice > 0)) return { status: 'NO_DATA', reason: 'Мало 4H свечей' };
  const state = extract4hStructureStateV19_(bars, cfg);
  return evaluateLivePoiFromStateV19_(state, livePrice, cfg);
}


// ===================== ЯДРО SMART MONEY (MTF TOP-DOWN ДЛЯ BTC: SWING / SUB / MINOR + FAKE BOS) =====================
function findAlternatingPivotsV19_(bars, size) {
  const raw = [];
  for (let i = size; i < bars.length - size; i++) {
    let isPH = true, isPL = true;
    const hi = bars[i].h, lo = bars[i].l;
    for (let j = i - size; j <= i + size; j++) {
      if (j === i) continue;
      if (j < i) {
        if (bars[j].h > hi) isPH = false;
        if (bars[j].l < lo) isPL = false;
      } else {
        if (bars[j].h >= hi) isPH = false;
        if (bars[j].l <= lo) isPL = false;
      }
      if (!isPH && !isPL) break;
    }
    if (isPH && isPL) {
      if (bars[i].c >= bars[i].o) {
        raw.push({ t: 'L', i: i, p: lo });
        raw.push({ t: 'H', i: i, p: hi });
      } else {
        raw.push({ t: 'H', i: i, p: hi });
        raw.push({ t: 'L', i: i, p: lo });
      }
    } else if (isPH) {
      raw.push({ t: 'H', i: i, p: hi });
    } else if (isPL) {
      raw.push({ t: 'L', i: i, p: lo });
    }
  }
  const sw = [];
  for (let k = 0; k < raw.length; k++) {
    const s = raw[k];
    if (!sw.length || sw[sw.length - 1].t !== s.t) {
      sw.push(s);
    } else if ((s.t === 'H' && s.p > sw[sw.length - 1].p) || (s.t === 'L' && s.p < sw[sw.length - 1].p)) {
      sw[sw.length - 1] = s;
    }
  }
  return sw;
}

function checkDisplacementAndFvgV19_(bars, breakIdx, dir, atr) {
  if (!Array.isArray(bars) || bars.length < 3 || !(isFinite(atr) && atr > 0)) {
    return { hasDisp: false, hasFvg: false };
  }
  const from = Math.max(2, breakIdx - 2);
  const to = Math.min(bars.length - 1, breakIdx);
  let hasDisp = false;
  let hasFvg = false;
  let sumBody = 0;
  for (let k = from; k <= to; k++) {
    const body = (dir === 'LONG') ? (bars[k].c - bars[k].o) : (bars[k].o - bars[k].c);
    if (body >= 1.15 * atr) hasDisp = true;
    if (body > 0) sumBody += body;
    if (dir === 'LONG' && bars[k].l > bars[k - 2].h) hasFvg = true;
    if (dir === 'SHORT' && bars[k].h < bars[k - 2].l) hasFvg = true;
  }
  if (sumBody >= 1.8 * atr) hasDisp = true;
  return { hasDisp: hasDisp, hasFvg: hasFvg };
}

/**
 * Полноценный SMC-анализ одного таймфрейма (SanchoDT Wick-to-Body):
 * - Swing-структура: Strong Low/High подтверждается ТОЛЬКО после Body BOS за Weak High/Low.
 * - Liquidity Sweep: прокол тенью (или SFP с мгновенным возвратом на след. свече) расширяет диапазон Weak, но НЕ двигает Strong и НЕ даёт BOS.
 * - Качество слома: Displacement + FVG.
 * - Substructure: внутренняя коррекционная структура внутри [Strong .. Weak] + её слом (Sub CHoCH).
 * - Minor: локальная 3-свечная микроструктура для LTF-подтверждения внутри HTF POI.
 */
/**
 * Точный порт официального движка LuxAlgo Smart Money Concepts (Pine Script leg(size) + displayStructure):
 * - leg(size): high[size] > ta.highest(size) -> BEARISH_LEG (пивот High), low[size] < ta.lowest(size) -> BULLISH_LEG (пивот Low).
 * - Пробой (BOS / CHoCH): закрытие тела (close) за непересечённым пивотом (Wick-to-Body) + защита от однобарного SFP.
 * - Свип ликвидности: прокол тенью за пивот без закрытия тела (BSL_SWEEP / SSL_SWEEP) не ломает тренд и не двигает Strong.
 * - Trailing Strong/Weak High/Low: точные границы активного свингового диапазона как в TradingView LuxAlgo.
 */
function runLuxAlgoLegV19_(bars, size, atr) {
  const n = bars.length;
  const effSize = Math.max(2, Math.min(size, Math.floor((n - 4) / 2)));
  let leg = 0; // 0 = BEARISH_LEG, 1 = BULLISH_LEG
  let prevLeg = 0;
  const pivH = { level: null, lastLevel: null, idx: -1, crossed: false };
  const pivL = { level: null, lastLevel: null, idx: -1, crossed: false };
  let trend = 0; // +1 LONG, -1 SHORT
  let lastTag = 'NONE', lastTagIdx = -1, lastTagLvl = null;
  let hasDisp = false, hasFvg = false;
  let trailTop = -Infinity, trailTopIdx = -1;
  let trailBot = Infinity, trailBotIdx = -1;
  let lastSweep = null;
  let consecH = 0, consecL = 0;

  // Каузальный локальный ATR14 для каждого бара (zero-lookahead)
  const localAtr = new Array(n);
  const trArr = new Array(n);
  let trSum = 0;
  for (let k = 0; k < n; k++) {
    const pc = (k > 0) ? bars[k - 1].c : bars[k].o;
    const tr = Math.max(bars[k].h - bars[k].l, Math.abs(bars[k].h - pc), Math.abs(bars[k].l - pc));
    trArr[k] = (isFinite(tr) && tr > 0) ? tr : 0;
    trSum += trArr[k];
    if (k >= 14) trSum -= trArr[k - 14];
    const a = trSum / Math.min(k + 1, 14);
    localAtr[k] = (isFinite(a) && a > 0) ? a : atr;
  }

  for (let i = effSize; i < n; i++) {
    let maxFutH = -Infinity, minFutL = Infinity;
    for (let k = i - effSize + 1; k <= i; k++) {
      if (bars[k].h > maxFutH) maxFutH = bars[k].h;
      if (bars[k].l < minFutL) minFutL = bars[k].l;
    }
    const newLegHigh = bars[i - effSize].h > maxFutH;
    const newLegLow = bars[i - effSize].l < minFutL;
    prevLeg = leg;
    if (newLegHigh) leg = 0;
    else if (newLegLow) leg = 1;

    if (leg !== prevLeg) {
      if (leg === 1) {
        pivL.lastLevel = pivL.level;
        pivL.level = bars[i - effSize].l;
        pivL.idx = i - effSize;
        pivL.crossed = false;
        consecL = 0;
        if (trailBot === Infinity || pivL.level < trailBot) { trailBot = pivL.level; trailBotIdx = pivL.idx; }
      } else {
        pivH.lastLevel = pivH.level;
        pivH.level = bars[i - effSize].h;
        pivH.idx = i - effSize;
        pivH.crossed = false;
        consecH = 0;
        if (trailTop === -Infinity || pivH.level > trailTop) { trailTop = pivH.level; trailTopIdx = pivH.idx; }
      }
    }

    if (bars[i].h > trailTop) { trailTop = bars[i].h; trailTopIdx = i; }
    if (bars[i].l < trailBot) { trailBot = bars[i].l; trailBotIdx = i; }

    const b = bars[i];
    const curAtrRaw = localAtr[i] || atr;
    const curAtr = (isFinite(curAtrRaw) && curAtrRaw > 0) ? curAtrRaw : 0;
    const minClosePen = 0.35 * curAtr;

    // Инвалидируем прошлый свип при пробое его тени ext или закрытии за уровнем lvl
    if (lastSweep && i > lastSweep.idx) {
      const isBslSw = lastSweep.type.indexOf('BSL') === 0;
      if (isBslSw && (b.h > lastSweep.ext || b.c > lastSweep.lvl)) lastSweep = null;
      else if (!isBslSw && (b.l < lastSweep.ext || b.c < lastSweep.lvl)) lastSweep = null;
    }

    // Строго каузальный BOS/CHoCH (без взгляда на bars[i + 1] — 0.00% перерисовки)
    if (pivH.level !== null && !pivH.crossed) {
      if (b.c > pivH.level) {
        consecH++;
        if ((b.c - pivH.level) >= minClosePen || consecH >= 2) {
          lastTag = (trend === -1) ? 'CHOCH' : 'BOS';
          lastTagIdx = i;
          lastTagLvl = pivH.level;
          pivH.crossed = true;
          consecH = 0;
          trend = 1;
          if (lastSweep && lastSweep.type.indexOf('BSL') === 0) lastSweep = null;
          const q = checkDisplacementAndFvgV19_(bars, i, 'LONG', curAtr);
          hasDisp = q.hasDisp; hasFvg = q.hasFvg;
          let minL = Infinity, minI = pivH.idx;
          for (let k = Math.max(0, pivH.idx); k <= i; k++) {
            if (bars[k].l < minL) { minL = bars[k].l; minI = k; }
          }
          trailBot = minL; trailBotIdx = minI;
          trailTop = b.h; trailTopIdx = i;
        }
      } else {
        const minPierceH = Math.max(0.0005 * pivH.level, 0.05 * curAtr);
        if (consecH > 0) {
          const extH = (i > 0) ? Math.max(bars[i - 1].h, b.h) : b.h;
          if ((extH - pivH.level) >= minPierceH) lastSweep = { type: 'BSL_SFP', lvl: pivH.level, idx: i, ext: extH };
          consecH = 0;
        } else if (b.h > pivH.level && b.c <= pivH.level && (b.h - pivH.level) >= minPierceH) {
          lastSweep = { type: 'BSL_SWEEP', lvl: pivH.level, idx: i, ext: b.h };
        }
      }
    }

    if (pivL.level !== null && !pivL.crossed) {
      if (b.c < pivL.level) {
        consecL++;
        if ((pivL.level - b.c) >= minClosePen || consecL >= 2) {
          lastTag = (trend === 1) ? 'CHOCH' : 'BOS';
          lastTagIdx = i;
          lastTagLvl = pivL.level;
          pivL.crossed = true;
          consecL = 0;
          trend = -1;
          if (lastSweep && lastSweep.type.indexOf('SSL') === 0) lastSweep = null;
          const q = checkDisplacementAndFvgV19_(bars, i, 'SHORT', curAtr);
          hasDisp = q.hasDisp; hasFvg = q.hasFvg;
          let maxH = -Infinity, maxI = pivL.idx;
          for (let k = Math.max(0, pivL.idx); k <= i; k++) {
            if (bars[k].h > maxH) { maxH = bars[k].h; maxI = k; }
          }
          trailTop = maxH; trailTopIdx = maxI;
          trailBot = b.l; trailBotIdx = i;
        }
      } else {
        const minPierceL = Math.max(0.0005 * pivL.level, 0.05 * curAtr);
        if (consecL > 0) {
          const extL = (i > 0) ? Math.min(bars[i - 1].l, b.l) : b.l;
          if ((pivL.level - extL) >= minPierceL) lastSweep = { type: 'SSL_SFP', lvl: pivL.level, idx: i, ext: extL };
          consecL = 0;
        } else if (b.l < pivL.level && b.c >= pivL.level && (pivL.level - b.l) >= minPierceL) {
          lastSweep = { type: 'SSL_SWEEP', lvl: pivL.level, idx: i, ext: b.l };
        }
      }
    }
  }

  const dir = (trend === 1) ? 'LONG' : (trend === -1 ? 'SHORT' : 'NONE');
  const strongLvl = (dir === 'LONG') ? trailBot : (dir === 'SHORT' ? trailTop : null);
  const strongIdx = (dir === 'LONG') ? trailBotIdx : (dir === 'SHORT' ? trailTopIdx : -1);
  const weakLvl = (dir === 'LONG') ? trailTop : (dir === 'SHORT' ? trailBot : null);
  const weakIdx = (dir === 'LONG') ? trailTopIdx : (dir === 'SHORT' ? trailBotIdx : -1);

  return {
    size: effSize,
    dir: dir,
    lastTag: lastTag,
    lastTagIdx: lastTagIdx,
    lastTagLvl: lastTagLvl,
    barsSinceEvent: (lastTagIdx >= 0) ? (n - 1 - lastTagIdx) : null,
    hasDisp: hasDisp,
    hasFvg: hasFvg,
    strongLvl: strongLvl,
    strongIdx: strongIdx,
    weakLvl: weakLvl,
    weakIdx: weakIdx,
    trailTop: isFinite(trailTop) ? trailTop : null,
    trailBot: isFinite(trailBot) ? trailBot : null,
    pivH: pivH.level,
    pivL: pivL.level,
    sweep: (lastSweep && (n - 1 - lastSweep.idx <= 8)) ? lastSweep : null
  };
}

// ===================== ЯДРО STRUCTPRO v19.7: СТРОГИЕ ATR-СВИНГИ + BODY-ACCEPTANCE BOS + ДЕТЕКТОР БОКОВИКА =====================
function calcChopIndexV19_(bars, period) {
  const p = period || 14;
  if (!bars || bars.length < p + 2) return 50;
  const n = bars.length;
  let sumTr = 0, hi = -Infinity, lo = Infinity;
  for (let i = n - p; i < n; i++) {
    const b = bars[i], pc = bars[i - 1].c;
    sumTr += Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    if (b.h > hi) hi = b.h;
    if (b.l < lo) lo = b.l;
  }
  const rng = hi - lo;
  if (!(rng > 0) || !(sumTr > 0)) return 100;
  const val = 100 * Math.log10(sumTr / rng) / Math.log10(p);
  return Math.max(0, Math.min(100, Number(val.toFixed(1))));
}

function calcEfficiencyRatioV19_(bars, period) {
  const p = period || 14;
  if (!bars || bars.length < p + 2) return 0.5;
  const n = bars.length;
  const net = Math.abs(bars[n - 1].c - bars[n - 1 - p].c);
  let path = 0;
  for (let i = n - p; i < n; i++) {
    path += Math.abs(bars[i].c - bars[i - 1].c);
  }
  if (!(path > 0)) return 0;
  return Number((net / path).toFixed(2));
}

function calcOverlapRatioV19_(bars, period) {
  const p = period || 14;
  if (!bars || bars.length < p + 2) return 0.5;
  const n = bars.length;
  let sum = 0, cnt = 0;
  for (let i = n - p; i < n; i++) {
    const a = bars[i - 1], b = bars[i];
    const union = Math.max(a.h, b.h) - Math.min(a.l, b.l);
    const ov = Math.max(0, Math.min(a.h, b.h) - Math.max(a.l, b.l));
    if (union > 0) { sum += ov / union; cnt++; }
  }
  return cnt ? Number((sum / cnt).toFixed(2)) : 0.5;
}

/**
 * Строгие подтверждённые свинги StructPro v19.7:
 * 1) Симметричный пивот (left баров слева И right баров справа).
 * 2) Строгое чередование H / L (при двух подряд одного типа остаётся более сильный экстремум).
 * 3) Итеративная ATR-фильтрация: любой внутренний свинг с амплитудой < minSwingAtr * ATR14 вырезается как шум.
 */
function extractStrictSwingsV19_(bars, left, right, minSwingAtr, atr) {
  if (!bars || bars.length < left + right + 3) return [];
  const raw = [];
  for (let i = left; i < bars.length - right; i++) {
    let isPH = true, isPL = true;
    const hi = bars[i].h, lo = bars[i].l;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (j < i) {
        if (bars[j].h > hi) isPH = false;
        if (bars[j].l < lo) isPL = false;
      } else {
        if (bars[j].h >= hi) isPH = false;
        if (bars[j].l <= lo) isPL = false;
      }
      if (!isPH && !isPL) break;
    }
    if (isPH && isPL) {
      if (bars[i].c >= bars[i].o) { raw.push({ t: 'L', i: i, p: lo }); raw.push({ t: 'H', i: i, p: hi }); }
      else { raw.push({ t: 'H', i: i, p: hi }); raw.push({ t: 'L', i: i, p: lo }); }
    } else if (isPH) {
      raw.push({ t: 'H', i: i, p: hi });
    } else if (isPL) {
      raw.push({ t: 'L', i: i, p: lo });
    }
  }
  const mergeAlt = (arr) => {
    const out = [];
    for (let k = 0; k < arr.length; k++) {
      const s = arr[k];
      if (!out.length || out[out.length - 1].t !== s.t) out.push(s);
      else if ((s.t === 'H' && s.p > out[out.length - 1].p) || (s.t === 'L' && s.p < out[out.length - 1].p)) out[out.length - 1] = s;
    }
    return out;
  };
  const minAtrMult = (minSwingAtr != null) ? Number(minSwingAtr) : 2.0;
  const fallbackAtr = Number(atr) || 0;
  if (!(minAtrMult > 0) || !(fallbackAtr > 0) || raw.length < 2) return mergeAlt(raw);

  // Каузальный локальный 14-барный ATR для каждого бара (строго 0..i, без влияния будущего)
  const trArr = new Array(bars.length);
  const localAtr = new Array(bars.length);
  let trSum = 0;
  for (let i = 0; i < bars.length; i++) {
    const prevC = (i > 0) ? bars[i - 1].c : bars[i].o;
    const tr = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - prevC), Math.abs(bars[i].l - prevC));
    trArr[i] = isFinite(tr) && tr > 0 ? tr : 0;
    trSum += trArr[i];
    if (i >= 14) trSum -= trArr[i - 14];
    const win = Math.min(i + 1, 14);
    const a = trSum / win;
    localAtr[i] = (isFinite(a) && a > 0) ? a : fallbackAtr;
  }

  // Строго каузальный онлайн-фильтр слева направо (zero-repainting: новые свинги справа никогда не стирают историю)
  const sw = [];
  for (let k = 0; k < raw.length; k++) {
    const s = raw[k];
    if (!sw.length) {
      sw.push(s);
      continue;
    }
    const last = sw[sw.length - 1];
    if (last.t === s.t) {
      if ((s.t === 'H' && s.p > last.p) || (s.t === 'L' && s.p < last.p)) {
        sw[sw.length - 1] = s;
      }
    } else {
      const legAtr = (localAtr[last.i] + localAtr[s.i]) * 0.5 || fallbackAtr;
      if (Math.abs(s.p - last.p) >= minAtrMult * legAtr) {
        sw.push(s);
      }
    }
  }
  return sw;
}

/**
 * Строгий stateful-движок SMC StructPro v19.7 поверх ATR-подтверждённых свингов (zero-lookahead).
 * - Пивот активируется строго после подтверждения (piv.i + strictLR).
 * - Строго различает BOS (продолжение по тренду) и CHoCH (разворот против тренда) — никогда не путает их.
 * - Фильтр Body-Acceptance + Anti-SFP: пробой требует закрытия тела >= 0.08*ATR за уровнем ИЛИ 2 закрытия подряд,
 *   без немедленного 1-барного SFP. Теневые проколы фиксируются как BSL_SWEEP / SSL_SWEEP.
 */
function runStrictBosCheckV19_(bars, strictSwings, atr, opts) {
  const n = bars.length;
  const empty = {
    dir: 'NONE', lastTag: 'NONE', lastTagIdx: -1, lastTagLvl: null, barsSinceEvent: null,
    hasDisp: false, hasFvg: false,
    strongLvl: null, strongIdx: -1, weakLvl: null, weakIdx: -1,
    trailTop: null, trailBot: null, pivH: null, pivL: null, sweep: null,
    lastBosIdx: -1, lastBosDir: 'NONE', lastBosLvl: null, barsSinceBos: n
  };
  if (!strictSwings || strictSwings.length < 2 || !(isFinite(atr) && atr > 0)) return empty;

  const right = (opts && opts.strictR != null) ? opts.strictR : ((opts && opts.strictLR) ? opts.strictLR : 3);
  const minClosePenMult = (opts && opts.minClosePenAtr != null) ? Number(opts.minClosePenAtr) : 0.35;

  // Каузальный локальный ATR14 для каждого бара (zero-lookahead)
  const localAtr = new Array(n);
  const trArr = new Array(n);
  let trSum = 0;
  for (let i = 0; i < n; i++) {
    const pc = (i > 0) ? bars[i - 1].c : bars[i].o;
    const tr = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - pc), Math.abs(bars[i].l - pc));
    trArr[i] = (isFinite(tr) && tr > 0) ? tr : 0;
    trSum += trArr[i];
    if (i >= 14) trSum -= trArr[i - 14];
    const a = trSum / Math.min(i + 1, 14);
    localAtr[i] = (isFinite(a) && a > 0) ? a : atr;
  }

  // Строго финализированные свинги: piv[s] фиксируется навсегда только при подтверждении противоположного piv[s+1] (0.00% перерисовки)
  const swByConfirm = {};
  for (let s = 0; s < strictSwings.length - 1; s++) {
    const piv = strictSwings[s];
    const nextPiv = strictSwings[s + 1];
    const cIdx = nextPiv.i + right;
    if (cIdx >= n) continue;
    if (!swByConfirm[cIdx]) swByConfirm[cIdx] = [];
    swByConfirm[cIdx].push(piv);
  }

  let trend = 0;
  const pivH = { level: null, idx: -1, crossed: false };
  const pivL = { level: null, idx: -1, crossed: false };
  let consecH = 0, consecL = 0;
  let trailTop = -Infinity, trailTopIdx = -1;
  let trailBot = Infinity, trailBotIdx = -1;
  let lastTag = 'NONE', lastTagIdx = -1, lastTagLvl = null;
  let lastBosIdx = -1, lastBosDir = 'NONE', lastBosLvl = null;
  let hasDisp = false, hasFvg = false;
  let lastSweep = null;

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const curAtrRaw = localAtr[i] || atr;
    const curAtr = (isFinite(curAtrRaw) && curAtrRaw > 0) ? curAtrRaw : 0;
    const minClosePen = minClosePenMult * curAtr;

    if (swByConfirm[i]) {
      const arr = swByConfirm[i];
      for (let m = 0; m < arr.length; m++) {
        const s = arr[m];
        if (s.t === 'H') {
          pivH.level = s.p; pivH.idx = s.i; pivH.crossed = false; consecH = 0;
          if (trailTop === -Infinity || s.p > trailTop) { trailTop = s.p; trailTopIdx = s.i; }
        } else {
          pivL.level = s.p; pivL.idx = s.i; pivL.crossed = false; consecL = 0;
          if (trailBot === Infinity || s.p < trailBot) { trailBot = s.p; trailBotIdx = s.i; }
        }
      }
    }

    if (b.h > trailTop) { trailTop = b.h; trailTopIdx = i; }
    if (b.l < trailBot) { trailBot = b.l; trailBotIdx = i; }

    // Инвалидируем прошлый свип при пробое его тени ext или закрытии за уровнем lvl
    if (lastSweep && i > lastSweep.idx) {
      const isBslSw = lastSweep.type.indexOf('BSL') === 0;
      if (isBslSw && (b.h > lastSweep.ext || b.c > lastSweep.lvl)) lastSweep = null;
      else if (!isBslSw && (b.l < lastSweep.ext || b.c < lastSweep.lvl)) lastSweep = null;
    }

    // Строго каузальный BOS/CHoCH (без взгляда на bars[i + 1] — 0.00% перерисовки)
    if (pivH.level !== null && !pivH.crossed) {
      if (b.c > pivH.level) {
        consecH++;
        const penOk = (b.c - pivH.level) >= minClosePen;
        const twoClose = consecH >= 2;
        if (penOk || twoClose) {
          const evType = (trend === -1) ? 'CHOCH' : 'BOS';
          lastTag = evType; lastTagIdx = i; lastTagLvl = pivH.level;
          if (evType === 'BOS') { lastBosIdx = i; lastBosDir = 'LONG'; lastBosLvl = pivH.level; }
          pivH.crossed = true;
          consecH = 0;
          trend = 1;
          if (lastSweep && lastSweep.type.indexOf('BSL') === 0) lastSweep = null;
          const q = checkDisplacementAndFvgV19_(bars, i, 'LONG', curAtr);
          hasDisp = q.hasDisp; hasFvg = q.hasFvg;
          let minL = Infinity, minI = pivH.idx;
          for (let k = Math.max(0, pivH.idx); k <= i; k++) {
            if (bars[k].l < minL) { minL = bars[k].l; minI = k; }
          }
          trailBot = minL; trailBotIdx = minI;
          trailTop = b.h; trailTopIdx = i;
        }
      } else {
        const minPierceH = Math.max(0.0005 * pivH.level, 0.05 * curAtr);
        if (consecH > 0) {
          const extH = (i > 0) ? Math.max(bars[i - 1].h, b.h) : b.h;
          if ((extH - pivH.level) >= minPierceH) lastSweep = { type: 'BSL_SFP', lvl: pivH.level, idx: i, ext: extH };
          consecH = 0;
        } else if (b.h > pivH.level && b.c <= pivH.level && (b.h - pivH.level) >= minPierceH) {
          lastSweep = { type: 'BSL_SWEEP', lvl: pivH.level, idx: i, ext: b.h };
        }
      }
    }

    if (pivL.level !== null && !pivL.crossed) {
      if (b.c < pivL.level) {
        consecL++;
        const penOk = (pivL.level - b.c) >= minClosePen;
        const twoClose = consecL >= 2;
        if (penOk || twoClose) {
          const evType = (trend === 1) ? 'CHOCH' : 'BOS';
          lastTag = evType; lastTagIdx = i; lastTagLvl = pivL.level;
          if (evType === 'BOS') { lastBosIdx = i; lastBosDir = 'SHORT'; lastBosLvl = pivL.level; }
          pivL.crossed = true;
          consecL = 0;
          trend = -1;
          if (lastSweep && lastSweep.type.indexOf('SSL') === 0) lastSweep = null;
          const q = checkDisplacementAndFvgV19_(bars, i, 'SHORT', curAtr);
          hasDisp = q.hasDisp; hasFvg = q.hasFvg;
          let maxH = -Infinity, maxI = pivL.idx;
          for (let k = Math.max(0, pivL.idx); k <= i; k++) {
            if (bars[k].h > maxH) { maxH = bars[k].h; maxI = k; }
          }
          trailTop = maxH; trailTopIdx = maxI;
          trailBot = b.l; trailBotIdx = i;
        }
      } else {
        const minPierceL = Math.max(0.0005 * pivL.level, 0.05 * curAtr);
        if (consecL > 0) {
          const extL = (i > 0) ? Math.min(bars[i - 1].l, b.l) : b.l;
          if ((pivL.level - extL) >= minPierceL) lastSweep = { type: 'SSL_SFP', lvl: pivL.level, idx: i, ext: extL };
          consecL = 0;
        } else if (b.l < pivL.level && b.c >= pivL.level && (pivL.level - b.l) >= minPierceL) {
          lastSweep = { type: 'SSL_SWEEP', lvl: pivL.level, idx: i, ext: b.l };
        }
      }
    }
  }

  const dir = (trend === 1) ? 'LONG' : (trend === -1 ? 'SHORT' : 'NONE');
  const strongLvl = (dir === 'LONG') ? trailBot : (dir === 'SHORT' ? trailTop : null);
  const strongIdx = (dir === 'LONG') ? trailBotIdx : (dir === 'SHORT' ? trailTopIdx : -1);
  const weakLvl = (dir === 'LONG') ? trailTop : (dir === 'SHORT' ? trailBot : null);
  const weakIdx = (dir === 'LONG') ? trailTopIdx : (dir === 'SHORT' ? trailBotIdx : -1);

  return {
    dir: dir,
    lastTag: lastTag,
    lastTagIdx: lastTagIdx,
    lastTagLvl: lastTagLvl,
    barsSinceEvent: (lastTagIdx >= 0) ? (n - 1 - lastTagIdx) : null,
    hasDisp: hasDisp,
    hasFvg: hasFvg,
    strongLvl: strongLvl,
    strongIdx: strongIdx,
    weakLvl: weakLvl,
    weakIdx: weakIdx,
    trailTop: (trailTop === -Infinity) ? null : trailTop,
    trailBot: (trailBot === Infinity) ? null : trailBot,
    pivH: pivH.level,
    pivL: pivL.level,
    sweep: (lastSweep && (n - 1 - lastSweep.idx <= 8)) ? lastSweep : null,
    lastBosIdx: lastBosIdx,
    lastBosDir: lastBosDir,
    lastBosLvl: lastBosLvl,
    barsSinceBos: (lastBosIdx >= 0) ? (n - 1 - lastBosIdx) : n
  };
}

/**
 * Многофакторный детектор БОКОВИКА (RANGE / CONSOLIDATION) StructPro v19.7:
 * Суммирует 5 независимых факторов (0..5 баллов):
 *  +2: нет нового экстремума (>= staleExtBars) И нет истинного BOS (>= staleBosBars) [или +1 если только нет нового экстремума]
 *  +1: последние 4 строгих свинга не дают чистого HH/HL или LH/LL (swingEff < 0.35)
 *  +1: низкий Kaufman Efficiency Ratio (ER14 <= 0.28 или ER20 <= 0.24)
 *  +1: высокий Choppiness (CHOP14 >= 50 или CHOP20 >= 51) или высокий Overlap (OV14 >= 0.50)
 * Активен при rangeScore >= 3, возрасте коробки >= staleExtBars и цене внутри [RL - 0.3*ATR .. RH + 0.3*ATR].
 */
function detectRangeRegimeV19_(bars, sw, strictSwings, strictBos, livePrice, atr, opts) {
  const n = bars.length;
  const boxWin = Math.min(n, opts.boxWin || 20);
  const staleExtBars = opts.staleExtBars || 10;
  const staleBosBars = opts.staleBosBars || 14;
  const lp = (livePrice > 0) ? livePrice : bars[n - 1].c;

  const chop14 = calcChopIndexV19_(bars, 14);
  const chop20 = calcChopIndexV19_(bars, 20);
  const er14 = calcEfficiencyRatioV19_(bars, 14);
  const er20 = calcEfficiencyRatioV19_(bars, 20);
  const ov14 = calcOverlapRatioV19_(bars, 14);

  const rawExtIdx = (sw && sw.weakIdx >= 0) ? sw.weakIdx : Math.max(0, n - boxWin);
  const rawBarsSinceExt = Math.max(0, (n - 1) - rawExtIdx);
  const startBox = (sw && sw.weakIdx >= 0 && sw.weakIdx >= n - boxWin && rawBarsSinceExt >= Math.floor(staleExtBars * 0.8))
    ? sw.weakIdx
    : Math.max(0, n - boxWin);

  let boxHi = -Infinity, boxLo = Infinity, boxHiIdx = startBox, boxLoIdx = startBox;
  for (let i = startBox; i < n; i++) {
    if (bars[i].h >= boxHi) { boxHi = bars[i].h; boxHiIdx = i; }
    if (bars[i].l <= boxLo) { boxLo = bars[i].l; boxLoIdx = i; }
  }
  const edgeEps = Math.max(1e-12, 1e-6 * atr);
  const weakInBoxWin = Boolean(sw && sw.weakIdx >= startBox && sw.weakIdx < n);
  const isWeakAtBoxEdge = weakInBoxWin && (
    (sw.weakLvl == null)
    || (bars[sw.weakIdx].h >= boxHi - edgeEps)
    || (bars[sw.weakIdx].l <= boxLo + edgeEps)
  );
  const extIdx = isWeakAtBoxEdge ? rawExtIdx : Math.max(boxHiIdx, boxLoIdx);
  const barsSinceExt = Math.max(0, (n - 1) - extIdx);
  const boxSpan = boxHi - boxLo;
  const boxEq = (boxLo + boxHi) / 2;
  const rangePosPct = (boxSpan > 0) ? Math.max(0, Math.min(100, Math.round(((lp - boxLo) / boxSpan) * 100))) : 50;
  const staleBosEffective = Math.min(
    (sw && sw.barsSinceEvent != null) ? sw.barsSinceEvent : n,
    (strictBos && strictBos.barsSinceEvent != null) ? strictBos.barsSinceEvent : n,
    (strictBos && strictBos.barsSinceBos != null) ? strictBos.barsSinceBos : n
  );

  let noCleanSwings = false;
  let swingEff = 0.5;
  if (strictSwings && strictSwings.length >= 4) {
    const s4 = strictSwings.slice(-4);
    const hs = s4.filter(x => x.t === 'H');
    const ls = s4.filter(x => x.t === 'L');
    const hhhl = (hs.length >= 2 && ls.length >= 2 && hs[hs.length - 1].p > hs[hs.length - 2].p + 0.35 * atr && ls[ls.length - 1].p > ls[ls.length - 2].p + 0.25 * atr);
    const lhll = (hs.length >= 2 && ls.length >= 2 && hs[hs.length - 1].p < hs[hs.length - 2].p - 0.25 * atr && ls[ls.length - 1].p < ls[ls.length - 2].p - 0.35 * atr);
    let path = 0;
    for (let k = 1; k < s4.length; k++) path += Math.abs(s4[k].p - s4[k - 1].p);
    swingEff = (path > 0) ? Number((Math.abs(s4[s4.length - 1].p - s4[0].p) / path).toFixed(2)) : 0;
    if ((!hhhl && !lhll) || swingEff < 0.35) noCleanSwings = true;
  }

  let rangeScore = 0;
  const reasons = [];
  if (barsSinceExt >= staleExtBars && staleBosEffective >= staleBosBars) {
    rangeScore += 2;
    reasons.push('нет экстремума ' + barsSinceExt + 'б / BOS ' + staleBosEffective + 'б');
  } else if (barsSinceExt >= staleExtBars) {
    rangeScore += 1;
    reasons.push('нет экстремума ' + barsSinceExt + 'б');
  }
  if (noCleanSwings) { rangeScore += 1; reasons.push('свинги без HH/HL (Eff ' + swingEff + ')'); }
  if (er14 <= 0.28 || er20 <= 0.24) { rangeScore += 1; reasons.push('ER=' + Math.min(er14, er20)); }
  if (chop14 >= 50 || chop20 >= 51 || ov14 >= 0.50) {
    rangeScore += 1;
    reasons.push((chop14 >= 50 || chop20 >= 51) ? ('CHOP=' + Math.max(chop14, chop20)) : ('OV=' + ov14));
  }

  let boxAge = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (bars[i].c >= boxLo - 0.15 * atr && bars[i].c <= boxHi + 0.15 * atr) boxAge++;
    else break;
  }
  const minExtAge = Math.floor(staleExtBars * 0.5);
  const ageForCheck = (barsSinceExt >= minExtAge) ? Math.min(boxAge, Math.max(barsSinceExt, staleExtBars)) : barsSinceExt;
  const priceInBox = (lp >= boxLo - 0.3 * atr && lp <= boxHi + 0.3 * atr);
  const trendVeto = (er14 > 0.45 && chop14 < 45);
  const rangeCondMet = (rangeScore >= 3) && !trendVeto && (barsSinceExt >= minExtAge) && (ageForCheck >= staleExtBars) && (boxSpan > 0);
  const isRange = rangeCondMet && priceInBox;

  return {
    isRange: isRange,
    rangeCondMet: rangeCondMet,
    rangeScore: rangeScore,
    boxLo: boxLo,
    boxHi: boxHi,
    boxEq: boxEq,
    boxAge: ageForCheck,
    rangePosPct: rangePosPct,
    chop14: chop14,
    chop20: chop20,
    er14: er14,
    er20: er20,
    ov14: ov14,
    barsSinceExt: barsSinceExt,
    barsSinceStrictBos: staleBosEffective,
    rangeReason: reasons.join(', ')
  };
}

/**
 * Полноценный StructPro v19.7 + LuxAlgo SMC анализ одного таймфрейма:
 * - Swing Structure: LuxAlgo leg(swingLen) + строгие ATR-свинги extractStrictSwingsV19_
 * - Multi-factor RANGE / БОКОВИК детектор (CHOP + ER + Overlap + Stale BOS/Extreme + Swing Eff)
 * - Internal Structure (Субструктура) + Minor Structure (Минор)
 * - OB и FVG строго внутри активного диапазона [trailBot .. trailTop]
 */
function analyzeSmcTfV19_(bars, livePrice, opts) {
  const tf = opts.tf || '4h';
  const swingLen = opts.swingLen || 35;
  const internalLen = opts.internalLen || opts.subLen || 5;
  const minorLen = opts.minorLen || 3;
  const fibMin = opts.poiFibMin || 50;
  const fibMax = opts.poiFibMax || 88;
  const strictL = opts.strictL || opts.strictLR || 3;
  const strictR = opts.strictR || opts.strictLR || 3;
  const minSwingAtr = (opts.minSwingAtr != null) ? opts.minSwingAtr : 2.0;
  const minClosePenAtr = (opts.minClosePenAtr != null) ? opts.minClosePenAtr : 0.35;

  if (!bars || bars.length < 20) {
    return { tf: tf, dir: 'NONE', biasDir: 'NONE', isRange: false, status: 'NO_DATA', reason: 'Мало закрытых свечей' };
  }
  const atr = calcAtr14V19_(bars);
  if (!(atr > 0)) return { tf: tf, dir: 'NONE', biasDir: 'NONE', isRange: false, status: 'NO_DATA', reason: 'Нулевой ATR' };

  const luxSw = runLuxAlgoLegV19_(bars, swingLen, atr);
  const intr = runLuxAlgoLegV19_(bars, internalLen, atr);
  const mnr = runLuxAlgoLegV19_(bars, minorLen, atr);
  const strictSwings = extractStrictSwingsV19_(bars, strictL, strictR, minSwingAtr, atr);
  const strictBos = runStrictBosCheckV19_(bars, strictSwings, atr, { strictR: strictR, minClosePenAtr: minClosePenAtr });
  const sw = (strictBos && strictBos.dir !== 'NONE') ? Object.assign({ size: strictL }, strictBos) : luxSw;

  if (sw.dir === 'NONE') {
    return { tf: tf, dir: 'NONE', biasDir: 'NONE', isRange: false, status: 'CHOP', reason: 'Нет подтверждённого BOS/CHoCH (len=' + (luxSw.size || strictL) + ')' };
  }

  const biasDir = sw.dir;
  const lp = (livePrice > 0) ? livePrice : bars[bars.length - 1].c;
  const rng = opts.enableRangeDetect
    ? detectRangeRegimeV19_(bars, sw, strictSwings, strictBos, lp, atr, opts)
    : { isRange: false, rangeScore: 0, chop14: calcChopIndexV19_(bars, 14), er14: calcEfficiencyRatioV19_(bars, 14), ov14: calcOverlapRatioV19_(bars, 14) };

  const dir = rng.isRange ? 'RANGE' : biasDir;
  const hasStrongWeak = (sw.strongLvl != null && sw.weakLvl != null && isFinite(Number(sw.strongLvl)) && isFinite(Number(sw.weakLvl)));
  const impLow = hasStrongWeak ? Math.min(Number(sw.strongLvl), Number(sw.weakLvl)) : sw.trailBot;
  const impHigh = hasStrongWeak ? Math.max(Number(sw.strongLvl), Number(sw.weakLvl)) : sw.trailTop;
  const impRange = impHigh - impLow;
  const rawRetracePct = (impRange > 0)
    ? ((biasDir === 'LONG') ? (((impHigh - lp) / impRange) * 100) : (((lp - impLow) / impRange) * 100))
    : 0;
  const retracePct = Math.round(rawRetracePct);
  const zone = rng.isRange
    ? (rng.rangePosPct >= 75 ? 'Верх боковика (RH)' : (rng.rangePosPct <= 25 ? 'Низ боковика (RL)' : 'Середина боковика (EQ)'))
    : ((biasDir === 'LONG') ? (rawRetracePct >= 50 ? 'Discount' : 'Premium') : (rawRetracePct >= 50 ? 'Premium' : 'Discount'));

  let rawOb = null;
  if (sw.strongIdx >= 0) {
    const isMtfObBroken = (cand, cIdx) => {
      for (let m = cIdx + 1; m < bars.length; m++) {
        if (biasDir === 'LONG' && bars[m].l < cand.lo) return true;
        if (biasDir === 'SHORT' && bars[m].h > cand.hi) return true;
      }
      return false;
    };
    for (let k = sw.strongIdx; k >= Math.max(0, sw.strongIdx - 3); k--) {
      if ((biasDir === 'LONG' && bars[k].c < bars[k].o) || (biasDir === 'SHORT' && bars[k].c > bars[k].o)) {
        const cand = { lo: bars[k].l, hi: bars[k].h };
        if (!isMtfObBroken(cand, k)) { rawOb = cand; break; }
      }
    }
    if (!rawOb && sw.strongIdx < bars.length) {
      const cand = { lo: bars[sw.strongIdx].l, hi: bars[sw.strongIdx].h };
      if (!isMtfObBroken(cand, sw.strongIdx)) rawOb = cand;
    }
  }
  const ob = (rawOb && isFinite(lp) && lp > 0 && (biasDir === 'LONG' ? lp >= rawOb.lo : (biasDir === 'SHORT' && lp <= rawOb.hi))) ? rawOb : null;

  const activeFvgs = [];
  const mid = (impLow + impHigh) / 2;
  const fvgFrom = Math.max(2, sw.strongIdx + 1);
  const fvgTo = bars.length - 1;
  for (let k = fvgFrom; k <= fvgTo; k++) {
    if (biasDir === 'LONG' && bars[k].l > bars[k - 2].h) {
      const fLo = bars[k - 2].h;
      let curHi = bars[k].l;
      if (fLo > mid || !(curHi > fLo)) continue;
      for (let m = k + 1; m < bars.length; m++) {
        if (bars[m].l <= fLo) { curHi = fLo; break; }
        if (bars[m].l < curHi) curHi = bars[m].l;
      }
      if (curHi > fLo) activeFvgs.push({ lo: fLo, hi: curHi });
    } else if (biasDir === 'SHORT' && bars[k].h < bars[k - 2].l) {
      const fHi = bars[k - 2].l;
      let curLo = bars[k].h;
      if (fHi < mid || !(fHi > curLo)) continue;
      for (let m = k + 1; m < bars.length; m++) {
        if (bars[m].h >= fHi) { curLo = fHi; break; }
        if (bars[m].h > curLo) curLo = bars[m].h;
      }
      if (fHi > curLo) activeFvgs.push({ lo: curLo, hi: fHi });
    }
  }
  const liveFvgs = activeFvgs.filter(f => (biasDir === 'LONG' ? lp > f.lo : lp < f.hi));
  const targetRet = (fibMin + fibMax) / 2;
  let bestFvg = null;
  let bestFvgScore = Infinity;
  if (impRange > 0) {
    for (let fi = 0; fi < liveFvgs.length; fi++) {
      const f = liveFvgs[fi];
      const fMid = (f.lo + f.hi) / 2;
      const fRet = (biasDir === 'LONG') ? (((impHigh - fMid) / impRange) * 100) : (((fMid - impLow) / impRange) * 100);
      const inZone = (fRet >= 45 && fRet <= 92);
      const score = (inZone ? 0 : 1000) + Math.abs(fRet - targetRet);
      if (score < bestFvgScore) {
        bestFvgScore = score;
        bestFvg = f;
      }
    }
  } else if (liveFvgs.length) {
    bestFvg = liveFvgs[liveFvgs.length - 1];
  }

  const subDir = (intr.dir !== 'NONE') ? intr.dir : biasDir;
  let subStatus = '—';
  if (intr.dir !== 'NONE') {
    const arrow = (intr.dir === 'LONG') ? '↑' : '↓';
    const syncWord = rng.isRange ? 'внутри боковика' : ((intr.dir === biasDir) ? 'по тренду' : 'коррекция');
    subStatus = 'Int ' + intr.dir + ' ' + arrow + ' (' + intr.lastTag + ' ' + fmtPriceV19_(intr.lastTagLvl) + ', ' + syncWord + ')';
  }

  const minorDir = (mnr.dir !== 'NONE') ? mnr.dir : subDir;
  let minorEvent = '—';
  if (mnr.dir !== 'NONE') {
    const mArr = (mnr.dir === 'LONG') ? '↑' : '↓';
    minorEvent = 'Minor ' + mnr.lastTag + ' ' + mArr + ' ' + fmtPriceV19_(mnr.lastTagLvl);
  }

  const notInvalidated = (sw.strongLvl == null) || (biasDir === 'LONG' ? lp > sw.strongLvl : lp < sw.strongLvl);
  const inOte = (!rng.isRange) && notInvalidated && (lp > impLow && lp < impHigh && rawRetracePct >= fibMin && rawRetracePct <= fibMax);
  const hitOb = (!rng.isRange) && ob ? (notInvalidated && lp >= ob.lo - 0.15 * atr && lp <= ob.hi + 0.15 * atr) : false;
  let hitFvg = false;
  let matchedFvg = null;
  if (!rng.isRange) {
    const fvgTol = 0.10 * atr;
    if (notInvalidated) {
      for (let fi = 0; fi < liveFvgs.length; fi++) {
        const f = liveFvgs[fi];
        if (lp >= f.lo - fvgTol && lp <= f.hi + fvgTol) {
          hitFvg = true;
          matchedFvg = f;
          break;
        }
      }
    }
  }
  const fvg = matchedFvg || bestFvg;
  const inPoi = (!rng.isRange) && notInvalidated && (inOte || (rawRetracePct >= 45 && rawRetracePct <= 92 && (hitOb || hitFvg)));

  const freshBosMax = (opts.freshBosBars != null) ? opts.freshBosBars : 2;
  let isFreshBos = false;
  let freshBosDir = null;
  let freshBosLvl = null;
  let freshBosAgo = null;
  const freshBosHeld = (sw.lastTagLvl == null) || (biasDir === 'LONG' ? lp >= sw.lastTagLvl - 0.25 * atr : lp <= sw.lastTagLvl + 0.25 * atr);
  if (!rng.isRange && sw.lastTag === 'BOS' && sw.barsSinceEvent != null && sw.barsSinceEvent <= freshBosMax && freshBosHeld) {
    isFreshBos = true;
    freshBosDir = biasDir;
    freshBosLvl = sw.lastTagLvl;
    freshBosAgo = sw.barsSinceEvent;
  }

  const rangeStr = rng.isRange
    ? ('[' + fmtPriceV19_(rng.boxLo) + ' – ' + fmtPriceV19_(rng.boxHi) + '] · EQ ' + fmtPriceV19_(rng.boxEq))
    : (fmtPriceV19_(sw.strongLvl) + ' → ' + fmtPriceV19_(sw.weakLvl));

  return {
    tf: tf,
    swingLenUsed: sw.size,
    internalLenUsed: intr.size,
    dir: dir,
    biasDir: biasDir,
    isRange: rng.isRange,
    rangeCondMet: Boolean(rng.rangeCondMet),
    rangeScore: rng.rangeScore || 0,
    fibMin: fibMin,
    fibMax: fibMax,
    obLo: ob ? ob.lo : null,
    obHi: ob ? ob.hi : null,
    rawObLo: rawOb ? rawOb.lo : null,
    rawObHi: rawOb ? rawOb.hi : null,
    boxLo: rng.boxLo || null,
    boxHi: rng.boxHi || null,
    boxEq: rng.boxEq || null,
    boxAge: rng.boxAge || 0,
    atr: atr,
    rangePosPct: (rng.rangePosPct != null) ? rng.rangePosPct : null,
    rangeReason: rng.rangeReason || '',
    chop14: rng.chop14,
    er14: rng.er14,
    strictSwingCount: strictSwings.length,
    status: rng.isRange ? 'RANGE' : (inPoi ? 'IN_POI' : 'OK'),
    strongLvl: sw.strongLvl,
    weakLvl: sw.weakLvl,
    pivH: sw.pivH,
    pivL: sw.pivL,
    rangeStr: rangeStr,
    retracePct: rng.isRange ? rng.rangePosPct : retracePct,
    zone: zone,
    lastEvent: sw.lastTag,
    lastEventLvl: sw.lastTagLvl,
    barsSinceEvent: sw.barsSinceEvent,
    isFreshBos: isFreshBos,
    freshBosDir: freshBosDir,
    freshBosLvl: freshBosLvl,
    freshBosAgo: freshBosAgo,
    freshBosMaxBars: freshBosMax,
    hasDisp: sw.hasDisp,
    hasFvg: sw.hasFvg,
    rawSweep: sw.sweep || intr.sweep || null,
    sweep: (function () {
      const cand = sw.sweep || intr.sweep || null;
      if (!cand) return null;
      const ext = (cand.ext != null && isFinite(Number(cand.ext))) ? Number(cand.ext) : Number(cand.lvl);
      if (cand.type && cand.type.indexOf('BSL') === 0 && isFinite(ext) && lp > ext) return null;
      if (cand.type && cand.type.indexOf('SSL') === 0 && isFinite(ext) && lp < ext) return null;
      return cand;
    })(),
    subDir: subDir,
    subStatus: subStatus,
    subLastTag: intr.lastTag,
    subLastLvl: intr.lastTagLvl,
    subRangeStr: (intr.strongLvl != null && intr.weakLvl != null) ? (fmtPriceV19_(intr.strongLvl) + ' → ' + fmtPriceV19_(intr.weakLvl)) : '—',
    minorDir: minorDir,
    minorEvent: minorEvent,
    inPoi: inPoi,
    inOte: inOte,
    hitOb: hitOb,
    hitFvg: hitFvg,
    obStr: ob ? (fmtPriceV19_(ob.lo) + ' – ' + fmtPriceV19_(ob.hi)) : 'Нет',
    fvgLo: fvg ? fvg.lo : null,
    fvgHi: fvg ? fvg.hi : null,
    fvgStr: fvg ? (fmtPriceV19_(fvg.lo) + ' – ' + fmtPriceV19_(fvg.hi)) : 'Нет',
    fvgs: activeFvgs
  };
}

/**
 * Полная Top-Down связка StructPro v19.7 + LuxAlgo SMC (откалибрована на всей истории BTCUSDT Bitunix 2023–2026):
 * - 1W:  Strict 3/3 ≥1.2×ATR | Lux 5/3  | BoxWin=16 (PF 1.50 Clean vs 0.00 Range)
 * - 1D:  Strict 3/3 ≥1.3×ATR | Lux 20/10| BoxWin=20 (PF 2.10 Clean vs 0.60 Range · 85.2% box-hold)
 * - 4H:  Strict 4/4 ≥1.3×ATR | Lux 5/3  | BoxWin=28 (PF 2.14 Clean vs 0.83 Range · 81.7% box-hold)
 * - 1H:  Strict 5/5 ≥1.4×ATR | Lux 10/5 | BoxWin=28 (PF 3.00 Clean vs 0.90 Range · 76.1% box-hold)
 * - 15m: Strict 3/3 ≥2.0×ATR | Lux 20/5 | BoxWin=24 (PF 2.25 Clean vs 0.95 Range · 80.6% box-hold)
 */
/**
 * Чистый расчёт запаса хода против старшего тренда (HTF) до его ближайшей зоны интереса (POI)
 * и потолка слома структуры (Strong). Без торговых сигналов — чистая геометрия LuxAlgo + Fib + OB/FVG.
 */
function parseZoneRangeV19_(str) {
  if (!str || typeof str !== 'string') return null;
  const cleaned = str.replace(/^[A-Za-zА-Яа-я0-9 ]+:\s*/, '').trim();
  const m = cleaned.match(/([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)\s*[–—-]\s*([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  if (!(isFinite(a) && isFinite(b) && a > 0 && b > 0)) return null;
  return { lo: Math.min(a, b), hi: Math.max(a, b) };
}

function fmtZoneWithDistV19_(baseStr, livePrice, alreadyInside) {
  if (!baseStr || baseStr === '—' || baseStr === 'Нет') return '';
  const lp = Number(livePrice);
  if (!(isFinite(lp) && lp > 0)) return '';
  const rng = parseZoneRangeV19_(baseStr);
  if (!rng) return '';
  if (alreadyInside) return 'цена внутри';
  if (lp >= rng.lo && lp <= rng.hi) return (alreadyInside === false) ? 'на границе (0.0%)' : 'цена внутри';
  const distLo = Math.abs(rng.lo - lp);
  const distHi = Math.abs(rng.hi - lp);
  const edge = distLo <= distHi ? rng.lo : rng.hi;
  const p = ((edge - lp) / lp) * 100;
  const r = Math.abs(p) < 0.05 ? 0 : p;
  const sign = r > 0 ? '+' : (r < 0 ? '-' : '');
  return 'до края ' + sign + Math.abs(r).toFixed(1) + '%';
}

function computeCounterTrendRoomV19_(htfRow, livePrice) {
  const lp = Number(livePrice);
  if (!htfRow || typeof htfRow !== 'object' || !(isFinite(lp) && lp > 0)) {
    return { state: 'NONE', text: '', shortText: '' };
  }
  const tfLbl = htfRow.label || String(htfRow.tf || '').toUpperCase();
  const fmtPct = (target) => {
    const p = ((target - lp) / lp) * 100;
    const r = Math.abs(p) < 0.05 ? 0 : p;
    const sign = r > 0 ? '+' : (r < 0 ? '-' : '');
    return sign + Math.abs(r).toFixed(1) + '%';
  };

  if (htfRow.isRange) {
    const bLo = (htfRow.boxLo != null) ? Number(htfRow.boxLo) : NaN;
    const bHi = (htfRow.boxHi != null) ? Number(htfRow.boxHi) : NaN;
    if (isFinite(bLo) && isFinite(bHi) && bLo > 0 && bHi > bLo) {
      const toHiPct = Number((((bHi - lp) / lp) * 100).toFixed(1));
      const toLoPct = Number((((bLo - lp) / lp) * 100).toFixed(1));
      const line = 'Края ' + tfLbl + ': ↑ ' + fmtPriceV19_(bHi) + ' (' + fmtPct(bHi) + ') · ↓ ' + fmtPriceV19_(bLo) + ' (' + fmtPct(bLo) + ')';
      return { state: 'RANGE', tf: tfLbl, boxLo: bLo, boxHi: bHi, toHiPct: toHiPct, toLoPct: toLoPct, text: line, shortText: line };
    }
    return { state: 'NONE', text: '', shortText: '' };
  }

  const dir = htfRow.dir;
  if (dir !== 'LONG' && dir !== 'SHORT') return { state: 'NONE', text: '', shortText: '' };
  const strong = (htfRow.strongLvl != null) ? Number(htfRow.strongLvl) : NaN;
  const weak = (htfRow.weakLvl != null) ? Number(htfRow.weakLvl) : NaN;
  if (!(isFinite(strong) && isFinite(weak) && strong > 0 && weak > 0 && (dir === 'LONG' ? weak > strong : strong > weak))) return { state: 'NONE', text: '', shortText: '' };
  const impLo = Math.min(strong, weak);
  const impHi = Math.max(strong, weak);
  const impRange = impHi - impLo;
  if (!(impRange > 0)) return { state: 'NONE', text: '', shortText: '' };

  const isLong = (dir === 'LONG');
  const rawFibMin = Number(htfRow.fibMin) || 50;
  const rawFibMax = Number(htfRow.fibMax) || 85;
  const fibMin = Math.min(rawFibMin, rawFibMax);
  const fibMax = Math.max(rawFibMin, rawFibMax);
  const fibMinLvl = isLong ? (impHi - (fibMin / 100) * impRange) : (impLo + (fibMin / 100) * impRange);
  const fibMaxLvl = isLong ? (impHi - (fibMax / 100) * impRange) : (impLo + (fibMax / 100) * impRange);
  const strongPct = Number((((strong - lp) / lp) * 100).toFixed(1));
  const weakPct = Number((((weak - lp) / lp) * 100).toFixed(1));
  const rawRetrace = isLong ? (((impHi - lp) / impRange) * 100) : (((lp - impLo) / impRange) * 100);
  const beyondExtreme = Boolean(rawRetrace < 0);
  const retracePct = Math.round(rawRetrace);

  // 1. Слом HTF уже пробит
  if ((isLong && lp <= strong) || (!isLong && lp >= strong)) {
    const line = 'Слом ' + tfLbl + ' уже пробит (' + fmtPriceV19_(strong) + ')';
    return { state: 'INVALIDATED', tf: tfLbl, strongLvl: strong, strongPct: strongPct, text: line, shortText: line };
  }

  // 2. Цена уже внутри зоны HTF POI
  if (htfRow.inPoi || (rawRetrace >= fibMin && rawRetrace <= fibMax)) {
    const fibMaxAhead = isLong ? (fibMaxLvl < lp) : (fibMaxLvl > lp);
    const fibMaxDist = Math.abs(((fibMaxLvl - lp) / lp) * 100);
    const line1 = (fibMaxAhead && fibMaxDist >= 0.2)
      ? ('В зоне ' + tfLbl + ' POI · до ' + fibMax + '% ' + fmtPriceV19_(fibMaxLvl) + ' (' + fmtPct(fibMaxLvl) + ')')
      : ('В глубокой зоне ' + tfLbl + ' POI');
    const line2 = 'Потолок слома ' + tfLbl + ': ' + fmtPriceV19_(strong) + ' (' + fmtPct(strong) + ')';
    return {
      state: 'INSIDE_POI', tf: tfLbl, fibMaxLvl: fibMaxLvl, strongLvl: strong, strongPct: strongPct,
      text: line1 + '\n' + line2,
      shortText: 'В зоне ' + tfLbl + ' · слом ' + fmtPriceV19_(strong) + ' (' + fmtPct(strong) + ')'
    };
  }

  // 3. Глубже fibMax%, но слом ещё не пробит
  if (rawRetrace > fibMax) {
    const line1 = 'Глубже ' + fibMax + '% ' + tfLbl + ' (откат ' + retracePct + '%)';
    const line2 = 'До слома ' + tfLbl + ': ' + fmtPriceV19_(strong) + ' (' + fmtPct(strong) + ')';
    return {
      state: 'PAST_FIBMAX_BEFORE_STRONG', tf: tfLbl, strongLvl: strong, strongPct: strongPct,
      text: line1 + '\n' + line2,
      shortText: 'До слома ' + tfLbl + ': ' + fmtPriceV19_(strong) + ' (' + fmtPct(strong) + ')'
    };
  }

  // 4. BEFORE_POI: ищем ближайший ориентир входа в зону HTF POI по пути против тренда
  const isAhead = (lvl) => isFinite(lvl) && (isLong ? (lvl <= lp && lvl >= strong) : (lvl >= lp && lvl <= strong));
  const retOf = (lvl) => isLong ? (((impHi - lvl) / impRange) * 100) : (((lvl - impLo) / impRange) * 100);
  const cands = [];
  if (isAhead(fibMinLvl)) cands.push({ label: fibMin + '%', lvl: fibMinLvl });

  let obEdge = null;
  if (htfRow.obLo != null && htfRow.obHi != null) {
    const oLo = Number(htfRow.obLo), oHi = Number(htfRow.obHi);
    if (isFinite(oLo) && isFinite(oHi) && oLo > 0 && oHi > oLo) {
      const candOb = isLong ? oHi : oLo;
      if (isAhead(candOb)) {
        obEdge = candOb;
        const rOb = retOf(candOb);
        if (rOb >= 45 && rOb <= 100) cands.push({ label: 'OB', lvl: candOb });
      }
    }
  }

  let fvgEdge = null;
  const fvgSource = (htfRow.fvgLo != null && htfRow.fvgHi != null) ? [{ lo: htfRow.fvgLo, hi: htfRow.fvgHi }] : htfRow.fvgs;
  if (Array.isArray(fvgSource) && fvgSource.length) {
    const fvgAhead = [];
    for (let i = 0; i < fvgSource.length; i++) {
      const f = fvgSource[i];
      if (!f || f.lo == null || f.hi == null) continue;
      const fLo = Number(f.lo), fHi = Number(f.hi);
      if (!(isFinite(fLo) && isFinite(fHi) && fLo > 0 && fHi > fLo)) continue;
      const edge = isLong ? fHi : fLo;
      if (isAhead(edge)) {
        const rF = retOf(edge);
        if (rF >= 45 && rF <= 92) fvgAhead.push(edge);
      }
    }
    if (fvgAhead.length) {
      fvgEdge = isLong ? Math.max.apply(null, fvgAhead) : Math.min.apply(null, fvgAhead);
      cands.push({ label: 'FVG', lvl: fvgEdge });
    }
  }

  if (!cands.length) cands.push({ label: fibMin + '%', lvl: fibMinLvl });
  cands.sort((a, b) => Math.abs(a.lvl - lp) - Math.abs(b.lvl - lp));
  const nearest = cands[0];

  // Потолок зоны (OB, если глубже ближайшего ориентира, иначе fibMax%)
  let ceilLbl = fibMax + '% ' + tfLbl;
  let ceilLvl = fibMaxLvl;
  if (obEdge != null && Math.abs(obEdge - lp) > Math.abs(nearest.lvl - lp) + 1e-12) {
    ceilLbl = 'OB ' + tfLbl;
    ceilLvl = obEdge;
  }

  const nearPct = Number((((nearest.lvl - lp) / lp) * 100).toFixed(1));
  const ceilPct = Number((((ceilLvl - lp) / lp) * 100).toFixed(1));
  const atr = Number(htfRow.atr || 0);
  const nearAtr = (isFinite(atr) && atr > 0) ? Number((Math.abs(nearest.lvl - lp) / atr).toFixed(2)) : null;
  const extTag = beyondExtreme ? ' (за Weak)' : '';
  const line1 = 'Запас до ' + tfLbl + ' ' + nearest.label + ': ' + fmtPriceV19_(nearest.lvl) + ' (' + fmtPct(nearest.lvl) + ')' + extTag;
  const line2 = ceilLbl + ': ' + fmtPriceV19_(ceilLvl) + ' (' + fmtPct(ceilLvl) + ') · слом ' + fmtPct(strong);
  const shortText = 'До ' + tfLbl + ' ' + nearest.label + ': ' + fmtPriceV19_(nearest.lvl) + ' (' + fmtPct(nearest.lvl) + ')';
  return {
    state: 'BEFORE_POI', tf: tfLbl,
    beyondExtreme: beyondExtreme,
    nearestLabel: nearest.label, nearestLvl: nearest.lvl, nearestPct: nearPct, nearestAtr: nearAtr,
    ceilLabel: ceilLbl, ceilLvl: ceilLvl, ceilPct: ceilPct,
    weakLvl: weak, weakPct: weakPct,
    strongLvl: strong, strongPct: strongPct,
    text: line1 + '\n' + line2,
    shortText: shortText
  };
}

/**
 * Единая синхронизация ролей, человеческих подписей, запаса хода до HTF POI и сводных флагов.
 * Вызывается и из buildBtcMtfChainV19_, и из recomputeMtfForLivePriceV19_ для 100% cache parity.
 */
function populateMtfRolesAndRoomV19_(byTf, livePrice, labelSym) {
  const w1 = byTf['1w'], d1 = byTf['1d'], h4 = byTf['4h'], h1 = byTf['1h'], m15 = byTf['15m'];
  if (!w1 || !d1 || !h4 || !h1 || !m15) return null;
  const sym = labelSym ? String(labelSym).toUpperCase() : 'BTC';
  const d1IsRange = Boolean(d1.isRange);
  const w1TrendDir = (w1.dir === 'LONG' || w1.dir === 'SHORT') ? w1.dir : 'NONE';
  const htfDir = d1IsRange ? 'RANGE' : ((d1.dir !== 'NONE') ? d1.dir : w1TrendDir);
  let inHtfPoi = (!d1IsRange && htfDir !== 'NONE') && Boolean(d1.inPoi || (h4.inPoi && h4.dir === htfDir));
  const qTag = (r) => (r.hasDisp && r.hasFvg) ? ' · 🔥 Disp+FVG' : (r.hasDisp ? ' · Disp (без FVG)' : (r.hasFvg ? ' · FVG (без Disp)' : ' · ⚠️ слабый слом'));

  w1.roleTone = '';
  d1.roleTone = '';
  h4.roleTone = '';
  h1.roleTone = '';
  m15.roleTone = '';
  d1.ctRoom = null;
  h4.ctRoom = null;
  h1.ctRoom = null;
  m15.ctRoom = null;

  if (w1.isRange) {
    w1.role = '📦 Макро-боковик 1W [' + fmtPriceV19_(w1.boxLo) + '–' + fmtPriceV19_(w1.boxHi) + '] · ' + w1.rangePosPct + '%';
  } else {
    w1.role = (w1.dir === 'NONE') ? 'Нет данных' : ('Макро-фон: ' + w1.dir + ' (' + w1.zone + ' ' + w1.retracePct + '%)');
  }

  if (d1IsRange) {
    d1.role = '📦 1D БОКОВИК ' + d1.boxAge + 'д [' + fmtPriceV19_(d1.boxLo) + ' – ' + fmtPriceV19_(d1.boxHi) + '] · ' + d1.zone + ' (' + d1.rangePosPct + '%, score ' + d1.rangeScore + '/5)';
  } else if (d1.dir === 'NONE') {
    d1.role = 'Нет чистой 1D структуры';
  } else if (w1.dir !== 'NONE' && !w1.isRange && d1.dir !== w1.dir) {
    d1.role = (w1.retracePct < 50)
      ? '⚠️ Коррекция 1W (риск Fake BOS против 1W)'
      : 'Контр-тренд в зоне 1W POI (' + w1.zone + ')';
  } else {
    d1.role = (d1.inPoi ? '✅ Главный Bias (ЦЕНА В 1D POI)' : ('✅ Главный Bias (' + d1.zone + ' ' + d1.retracePct + '%, ждём POI)')) + qTag(d1);
  }

  let h4FakeBos = false;
  let h4SubFakeBos = false;
  if (d1IsRange) {
    if (h4.isRange) {
      h4.role = '📦 Внутренний боковик 4H внутри 1D коробки [' + fmtPriceV19_(d1.boxLo) + '–' + fmtPriceV19_(d1.boxHi) + ']';
    } else if (h4.dir === 'NONE') {
      h4.role = 'Внутри 1D боковика — нет 4H структуры';
    } else {
      const edgeHint = (d1.rangePosPct >= 75) ? 'у верхней границы RH' : (d1.rangePosPct <= 25 ? 'у нижней границы RL' : 'внутри коробки 1D');
      h4.role = '📦 Локальная волна 4H ' + h4.dir + ' ' + edgeHint + ' (ждём выход из 1D [' + fmtPriceV19_(d1.boxLo) + '–' + fmtPriceV19_(d1.boxHi) + '])';
    }
  } else if (h4.isRange) {
    const d1OutHint = (d1.dir !== 'NONE') ? ('ждём выход по 1D ' + d1.dir) : 'ждём выход из боковика';
    h4.role = '📦 Боковик на 4H [' + fmtPriceV19_(h4.boxLo) + '–' + fmtPriceV19_(h4.boxHi) + '] (' + h4.boxAge + ' бар., ' + d1OutHint + ')';
  } else if (h4.dir === 'NONE') {
    h4.role = 'Нет 4H структуры';
  } else if (d1.dir === 'NONE') {
    if (h4.subDir !== h4.dir && h4.retracePct < 50) {
      h4SubFakeBos = true;
      h4.roleTone = 'warn';
      h4.role = '⚪ 4H ' + h4.dir + ' (1D без тренда) · ⚠️ Int 4H = коррекция (' + h4.subDir + ')' + qTag(h4);
    } else {
      h4.role = (h4.inPoi ? '⚪ 4H в POI (1D без тренда)' : ('⚪ 4H ' + h4.dir + ' (1D без тренда · ' + h4.zone + ' ' + h4.retracePct + '%)')) + qTag(h4);
    }
  } else if (h4.dir !== d1.dir) {
    const wrongD1Zone = (d1.retracePct < 50);
    const weakBreak = !(h4.hasDisp && h4.hasFvg);
    if (wrongD1Zone || weakBreak) {
      h4FakeBos = true;
      h4.role = '⚠️ FAKE BOS 4H Swing (коррекция 1D в ' + d1.zone + ' ' + d1.retracePct + '%)';
    } else {
      h4.role = '⚠️ Контр-тренд внутри 1D POI (ждём слом 1D или разворот)';
    }
  } else if (h4.subDir !== h4.dir && h4.retracePct < 50) {
    h4SubFakeBos = true;
    h4.roleTone = 'warn';
    h4.role = '✅ Swing синхрон с 1D · ⚠️ Int 4H = коррекция (' + h4.subDir + ')' + qTag(h4);
  } else {
    h4.role = (h4.inPoi
      ? (h4.inOte ? '✅ Синхрон с 1D (ЦЕНА В 4H OTE 62–82%)' : '✅ Синхрон с 1D (ЦЕНА В 4H OB/FVG 45–92%)')
      : ('✅ Синхрон с 1D (' + h4.zone + ' ' + h4.retracePct + '%)')) + qTag(h4);
  }

  // S3A-03: контр-трендовый 4H FAKE BOS не засчитывает h4.inPoi как рабочую HTF POI
  if (h4FakeBos && !d1.inPoi) {
    inHtfPoi = false;
  }

  let h1FakeBos = false;
  let ltfStatus = 'INACTIVE_OUTSIDE_POI';
  let ltfBadge = '⏸ Вне HTF POI (1H/15m неактивны)';

  if (d1IsRange) {
    ltfStatus = 'RANGE_MODE';
    ltfBadge = '📦 Режим 1D БОКОВИКА: работа только от границ RL/RH или после пробоя';
    h1.role = h1.isRange ? '📦 1H боковик внутри 1D коробки' : ('📦 Внутри 1D боковика: локальный 1H ' + h1.dir + ' (Pos 1D: ' + d1.rangePosPct + '%)');
    m15.role = m15.isRange ? '📦 15m боковик (шум)' : ('📦 Внутри 1D боковика: микро-импульс 15m ' + m15.dir);
  } else if (!inHtfPoi) {
    if (htfDir !== 'NONE' && h1.dir !== 'NONE' && !h1.isRange && h1.dir !== htfDir) {
      h1FakeBos = true;
      h1.role = '⏸ Вне HTF POI · Субструктура / Fake BOS против ' + htfDir;
    } else {
      h1.role = h1.isRange ? '📦 1H боковик (вне HTF POI)' : '⏸ Вне HTF POI (ждём откат в 1D/4H POI)';
    }
    m15.role = m15.isRange ? '📦 15m боковик (вне HTF POI)' : '⏸ Вне HTF POI (не торговать шум LTF)';
  } else {
    const h1Aligned = (!h1.isRange) && (h1.dir === htfDir || h1.subDir === htfDir);
    const m15Aligned = (!m15.isRange) && (m15.dir === htfDir || m15.minorDir === htfDir);
    h1.role = h1.isRange
      ? '📦 В HTF POI: 1H в боковике (ждём выход)'
      : (h1Aligned ? ('✅ В HTF POI: 1H в ' + htfDir + (h1.hasDisp && h1.hasFvg ? ' (Disp+FVG)' : '')) : ('⏳ В HTF POI: ждём Int CHoCH 1H в ' + htfDir));
    m15.role = m15.isRange
      ? '📦 В HTF POI: 15m в боковике (ждём выход)'
      : (m15Aligned ? ('✅ В HTF POI: 15m минор в ' + htfDir) : ('⏳ В HTF POI: ждём Minor CHoCH 15m в ' + htfDir));
    if (h1Aligned && m15Aligned) {
      ltfStatus = 'ACTIVE_CONFIRMED';
      ltfBadge = '✅ 1H + 15m подтверждают ' + htfDir + ' в HTF POI';
    } else if (h1Aligned || m15Aligned) {
      ltfStatus = 'ACTIVE_PARTIAL';
      ltfBadge = '⏳ Частичный синхрон LTF в HTF POI';
    } else {
      ltfStatus = 'ACTIVE_WAIT_CHOCH';
      ltfBadge = '⏳ В HTF POI — ждём CHoCH на 1H/15m';
    }
  }

  let masterCode = 'CHOP';
  let masterBadge = '⚪ НЕТ ЧИСТОЙ СТРУКТУРЫ ' + sym;
  let masterBg = '#F1F5F9', masterFc = '#475569';

  if (d1IsRange) {
    masterCode = 'RANGE_1D';
    masterBadge = '📦 ' + sym + ': 1D БОКОВИК [' + fmtPriceV19_(d1.boxLo) + ' – ' + fmtPriceV19_(d1.boxHi) + '] · ' + d1.rangePosPct + '%';
    masterBg = '#E0E7FF'; masterFc = '#3730A3';
  } else if (htfDir === 'NONE') {
    masterCode = 'CHOP';
  } else if (h4FakeBos) {
    masterCode = 'FAKE_BOS_4H';
    masterBadge = '⚠️ FAKE BOS НА 4H (КОРРЕКЦИЯ 1D ' + d1.dir + ')';
    masterBg = '#FEF3C7'; masterFc = '#92400E';
  } else if (inHtfPoi && ltfStatus === 'ACTIVE_CONFIRMED') {
    masterCode = 'FULL_SYNC_POI';
    masterBadge = (htfDir === 'LONG' ? '🟢' : '🔴') + ' ПОЛНЫЙ СИНХРОН LUXALGO HTF→LTF (' + htfDir + ') В POI';
    masterBg = (htfDir === 'LONG') ? '#DCFCE7' : '#FEE2E2';
    masterFc = (htfDir === 'LONG') ? '#166534' : '#991B1B';
  } else if (inHtfPoi) {
    masterCode = 'IN_HTF_POI_WAIT_LTF';
    masterBadge = '🎯 ' + sym + ' В ЗОНЕ HTF POI (' + htfDir + ') — ЖДЁМ СЛОМ 1H/15m';
    masterBg = (htfDir === 'LONG') ? '#DCFCE7' : '#FEE2E2';
    masterFc = (htfDir === 'LONG') ? '#166534' : '#991B1B';
  } else if (h4.dir === htfDir) {
    masterCode = 'SYNC_OUTSIDE_POI';
    const syncPairLbl = (d1.dir !== 'NONE') ? '1D+4H ' : ((w1.dir !== 'NONE' && !w1.isRange && w1.dir === h4.dir) ? '1W+4H (1D нет) ' : '4H (1D нет) ');
    masterBadge = '⏳ СИНХРОН ' + syncPairLbl + htfDir + ' — ВНЕ HTF POI' + ((h4SubFakeBos || h1FakeBos) ? ' (КОРРЕКЦИЯ / FAKE BOS НА 4H-INT/1H)' : '');
    masterBg = '#FEF3C7'; masterFc = '#92400E';
  } else {
    masterCode = 'MIXED';
    const d1MixLbl = (d1.dir !== 'NONE') ? ('1D ' + d1.dir) : ((w1TrendDir !== 'NONE') ? ('1W ' + w1TrendDir + ' (1D нет)') : '1D нет');
    const h4MixLbl = h4.isRange ? '4H БОКОВИК' : ('4H ' + h4.dir);
    masterBadge = '⏳ ' + d1MixLbl + ' / ' + h4MixLbl + ' — ПЕРЕХОДНАЯ ФАЗА';
    masterBg = '#FEF3C7'; masterFc = '#92400E';
  }

  const fmtShortRet = (r) => (!r || r.dir === 'NONE') ? 'NONE' : ((r.retracePct != null && isFinite(Number(r.retracePct))) ? (r.dir + '(' + r.retracePct + '%)') : r.dir);
  const d1Short = d1IsRange ? ('БОКОВИК[' + fmtPriceV19_(d1.boxLo) + '–' + fmtPriceV19_(d1.boxHi) + ']') : fmtShortRet(d1);
  const h4Short = h4.isRange ? 'БОКОВИК' : (h4FakeBos ? 'FAKE BOS' : fmtShortRet(h4));
  const shortCtx = sym + ' LuxAlgo: 1D ' + d1Short + ' · 4H ' + h4Short;
  const freshBosTfs = [w1, d1, h4, h1, m15].filter(r => r.isFreshBos);
  const freshBosBadge = freshBosTfs.length
    ? ('🔥 Свежий BOS: ' + freshBosTfs.map(r => r.label + ' ' + (r.freshBosDir === 'LONG' ? '↑' : '↓') + ' @ ' + fmtPriceV19_(r.freshBosLvl)).join(', '))
    : '';

  // Понятные подписи на простом русском языке + запас хода против старшего тренда до HTF POI
  const dirWordRu = (d) => d === 'LONG' ? 'вверх' : (d === 'SHORT' ? 'вниз' : 'без тренда');
  const roomW1 = computeCounterTrendRoomV19_(w1, livePrice);
  const roomD1 = computeCounterTrendRoomV19_(d1, livePrice);
  const roomH4 = computeCounterTrendRoomV19_(h4, livePrice);
  const withRoom = (head, room) => (room && room.text) ? (head + '\n' + room.text) : head;
  const d1VsW1 = Boolean(!d1IsRange && d1.dir !== 'NONE' && w1.dir !== 'NONE' && !w1.isRange && d1.dir !== w1.dir);
  const h4SyncedGlobal = (!h4.isRange && h4.dir !== 'NONE' && h4.dir === htfDir && roomH4 && roomH4.shortText);
  const d1HasRoomGlobal = Boolean(roomD1 && roomD1.shortText);
  const htfPrimaryRoomGlobal = h4SyncedGlobal ? roomH4 : (d1HasRoomGlobal ? roomD1 : null);

  w1.ctRoom = (roomW1 && roomW1.state !== 'NONE') ? roomW1 : null;
  w1.roleHuman = w1.isRange
    ? withRoom('📦 Неделя в боковике (' + w1.rangePosPct + '% от низа)', roomW1)
    : (w1.dir === 'NONE'
      ? 'Нет данных'
      : withRoom('Недельный фон: идёт ' + dirWordRu(w1.dir) + ' (откат ' + w1.retracePct + '%)', roomW1));

  if (d1IsRange) {
    d1.ctRoom = roomD1;
    d1.roleHuman = withRoom('📦 День в боковике ' + d1.boxAge + ' дн. (ждём выход)', roomD1);
  } else if (d1.dir === 'NONE') {
    d1.ctRoom = (roomW1 && roomW1.state !== 'NONE') ? roomW1 : null;
    d1.roleHuman = (roomW1 && roomW1.shortText)
      ? ('Нет чёткого дневного тренда\n' + roomW1.shortText)
      : 'Нет чёткого дневного тренда';
  } else if (d1VsW1) {
    d1.ctRoom = roomW1;
    d1.roleHuman = withRoom('⚠️ День идёт против недели (коррекция)', roomW1);
  } else {
    d1.ctRoom = (roomD1 && roomD1.state !== 'NONE') ? roomD1 : null;
    const d1Head = d1.inPoi
      ? ('✅ Главный тренд ' + dirWordRu(d1.dir) + ' — цена в зоне отката!')
      : ('✅ Главный тренд ' + dirWordRu(d1.dir) + ' (ждём откат в зону)');
    d1.roleHuman = withRoom(d1Head, roomD1);
  }

  if (d1IsRange) {
    h4.ctRoom = roomD1;
    h4.roleHuman = h4.isRange
      ? withRoom('📦 4H тоже в боковике внутри дня', roomD1)
      : withRoom('📦 Локальная волна ' + dirWordRu(h4.dir) + ' внутри 1D', roomD1);
  } else if (h4.isRange) {
    h4.ctRoom = (roomH4 && roomH4.state !== 'NONE') ? roomH4 : ((roomD1 && roomD1.state !== 'NONE') ? roomD1 : null);
    const h4BoxHint = (d1.dir !== 'NONE') ? ('ждём выход ' + dirWordRu(d1.dir)) : 'ждём выход из боковика';
    h4.roleHuman = withRoom('📦 4H в боковике (' + h4.boxAge + ' св.) — ' + h4BoxHint, roomH4);
  } else if (h4.dir === 'NONE') {
    h4.roleHuman = 'Нет чёткого 4H тренда';
  } else if (d1.dir === 'NONE') {
    h4.ctRoom = (roomH4 && roomH4.state !== 'NONE') ? roomH4 : null;
    const h4Head = h4SubFakeBos
      ? ('⚪ 1D без тренда · ⚠️ 4H ' + dirWordRu(h4.dir) + ', но внутри коррекция (' + h4.retracePct + '%)')
      : (h4.inPoi ? '⚪ 1D без тренда · 4H в зоне отката' : ('⚪ 1D без тренда · 4H ' + dirWordRu(h4.dir) + ' (откат ' + h4.retracePct + '%)'));
    h4.roleHuman = withRoom(h4Head, roomH4);
  } else if (h4FakeBos) {
    h4.ctRoom = roomD1;
    h4.roleHuman = withRoom('⚠️ Откат 4H против дня (риск ложн. пробоя)', roomD1);
  } else if (h4.dir !== d1.dir) {
    h4.ctRoom = roomD1;
    h4.roleHuman = withRoom('⚠️ 4H идёт против дня (ждём разворот)', roomD1);
  } else if (h4SubFakeBos) {
    h4.ctRoom = roomH4;
    h4.roleHuman = withRoom('⚠️ 4H по дню, но внутри коррекция (' + h4.retracePct + '%)', roomH4);
  } else {
    h4.ctRoom = (roomH4 && roomH4.state !== 'NONE') ? roomH4 : null;
    const h4Head = h4.inPoi ? '✅ 4H совпадает с днём — цена в зоне отката!' : ('✅ 4H совпадает с днём (откат ' + h4.retracePct + '%)');
    h4.roleHuman = withRoom(h4Head, roomH4);
  }

  if (d1IsRange) {
    h1.ctRoom = (roomD1 && roomD1.state !== 'NONE') ? roomD1 : null;
    m15.ctRoom = (roomD1 && roomD1.state !== 'NONE') ? roomD1 : null;
    const d1Edge = (roomD1 && roomD1.shortText) ? ('\n' + roomD1.shortText) : '';
    h1.roleHuman = (h1.isRange ? '📦 1H в боковике' : ('📦 Локально ' + dirWordRu(h1.dir) + ' внутри дневного боковика')) + d1Edge;
    m15.roleHuman = (m15.isRange ? '📦 15m в боковике (шум)' : ('📦 Микро-движение ' + dirWordRu(m15.dir) + ' внутри боковика')) + d1Edge;
  } else if (!inHtfPoi) {
    h1.ctRoom = htfPrimaryRoomGlobal;
    m15.ctRoom = htfPrimaryRoomGlobal;
    if (h1FakeBos) {
      const lines = ['⏸ 1H против старшего (ждём 1D/4H)'];
      if (h4SyncedGlobal) lines.push(roomH4.shortText);
      if (d1HasRoomGlobal) lines.push(roomD1.shortText);
      h1.roleHuman = lines.join('\n');
    } else {
      h1.roleHuman = (htfPrimaryRoomGlobal && htfPrimaryRoomGlobal.shortText)
        ? ('⏸ Ждём откат цены в зону 1D/4H\n' + htfPrimaryRoomGlobal.shortText)
        : '⏸ Ждём откат цены в зону 1D/4H';
    }
    m15.roleHuman = (htfPrimaryRoomGlobal && htfPrimaryRoomGlobal.shortText)
      ? ('⏸ Ждём откат в зону 1D/4H (шум)\n' + htfPrimaryRoomGlobal.shortText)
      : '⏸ Ждём откат в зону 1D/4H (сейчас шум)';
  } else {
    const poiRoom = (d1.inPoi && roomD1 && roomD1.shortText) ? roomD1 : ((h4.inPoi && roomH4 && roomH4.shortText) ? roomH4 : (d1HasRoomGlobal ? roomD1 : null));
    h1.ctRoom = poiRoom;
    m15.ctRoom = poiRoom;
    const poiTail = (poiRoom && poiRoom.shortText) ? ('\n' + poiRoom.shortText) : '';
    h1.roleHuman = (h1.isRange ? '📦 1H в боковике — ждём выход' : (h1.dir === htfDir ? ('✅ 1H подтверждает движение ' + dirWordRu(htfDir)) : (h1.subDir === htfDir ? ('⚡ 1H ' + dirWordRu(h1.dir) + ', но суб-структура развернулась ' + dirWordRu(htfDir)) : ('⏳ Ждём разворот 1H ' + dirWordRu(htfDir))))) + poiTail;
    m15.roleHuman = (m15.isRange ? '📦 15m в боковике — ждём выход' : ((m15.dir === htfDir || m15.minorDir === htfDir) ? ('✅ 15m подтверждает движение ' + dirWordRu(htfDir)) : ('⏳ Ждём разворот 15m ' + dirWordRu(htfDir)))) + poiTail;
  }

  let masterHuman = '⚪ Нет чёткого тренда';
  if (d1IsRange) {
    masterHuman = '📦 ' + sym + ': Дневной боковик (' + d1.rangePosPct + '% от низа)' + ((roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : '');
  } else if (htfDir === 'NONE') {
    masterHuman = '⚪ Нет чёткого старшего тренда';
  } else if (h4FakeBos) {
    masterHuman = '⚠️ 4H откатывает против дневного тренда (' + d1.dir + ')' + ((roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : '') + (d1VsW1 ? ' · ⚠️ 1D≠1W' : '');
  } else if (inHtfPoi && ltfStatus === 'ACTIVE_CONFIRMED') {
    const h1MainAligned = (h1.dir === htfDir);
    masterHuman = h1MainAligned
      ? ((htfDir === 'LONG' ? '🟢 ' : '🔴 ') + 'Все таймфреймы смотрят ' + dirWordRu(htfDir) + ' и цена в зоне!' + (d1VsW1 ? ' · ⚠️ 1D≠1W' : ''))
      : ((htfDir === 'LONG' ? '🟢 ' : '🔴 ') + 'Цена в зоне ' + dirWordRu(htfDir) + ' · ранний разворот на 1H-суб/15m (1H основной ' + dirWordRu(h1.dir) + ')' + (d1VsW1 ? ' · ⚠️ 1D≠1W' : ''));
  } else if (inHtfPoi) {
    const pRoom = (d1.inPoi && roomD1 && roomD1.shortText) ? roomD1.shortText : ((roomH4 && roomH4.shortText) ? roomH4.shortText : '');
    masterHuman = '🎯 Цена в старшей зоне (' + htfDir + ') — ждём подтверждение на 1H/15m' + (pRoom ? (' · ' + pRoom) : '') + (d1VsW1 ? ' · ⚠️ 1D≠1W' : '');
  } else if (h4.dir === htfDir && htfDir !== 'NONE') {
    const pairPrefix = (d1.dir !== 'NONE') ? '⏳ 1D и 4H смотрят ' : ((w1.dir !== 'NONE' && !w1.isRange && w1.dir === h4.dir) ? '⏳ 1W и 4H смотрят (1D без тренда) ' : '⏳ 4H смотрит (1D без тренда) ');
    masterHuman = pairPrefix + dirWordRu(htfDir) + ', но цена ещё вне зоны отката' + ((htfPrimaryRoomGlobal && htfPrimaryRoomGlobal.shortText) ? (' · ' + htfPrimaryRoomGlobal.shortText) : '') + (d1VsW1 && roomW1 && roomW1.shortText ? (' · ⚠️ 1D≠1W (' + roomW1.shortText + ')') : (d1VsW1 ? ' · ⚠️ 1D≠1W' : ''));
  } else if (d1.dir !== 'NONE') {
    masterHuman = '⏳ День ' + dirWordRu(d1.dir) + ', а 4H пока ' + (h4.isRange ? 'в боковике' : dirWordRu(h4.dir)) + ((roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : '') + (d1VsW1 && roomW1 && roomW1.shortText ? (' · ⚠️ 1D≠1W (' + roomW1.shortText + ')') : (d1VsW1 ? ' · ⚠️ 1D≠1W' : ''));
  } else if (htfDir !== 'NONE') {
    masterHuman = '⏳ 1D без тренда, 1W ' + dirWordRu(w1.dir) + ' / 4H ' + (h4.isRange ? 'в боковике' : dirWordRu(h4.dir)) + ((roomW1 && roomW1.shortText) ? (' · ' + roomW1.shortText) : '');
  }

  let ltfHuman = '⏸ Младшие (1H/15m) пока не важны — ждём цену в старшей зоне';
  if (d1IsRange) {
    ltfHuman = '📦 Дневной боковик: смотрим только края коробки или выход из неё' + ((roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : '');
  } else if (ltfStatus === 'ACTIVE_CONFIRMED') {
    const pRoomL = (d1.inPoi && roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : ((h4.inPoi && roomH4 && roomH4.shortText) ? (' · ' + roomH4.shortText) : '');
    ltfHuman = '✅ 1H и 15m уже подтверждают старший тренд ' + dirWordRu(htfDir) + pRoomL;
  } else if (ltfStatus === 'ACTIVE_PARTIAL') {
    const pRoomL = (d1.inPoi && roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : ((h4.inPoi && roomH4 && roomH4.shortText) ? (' · ' + roomH4.shortText) : '');
    ltfHuman = '⏳ Частичное подтверждение на 1H/15m' + pRoomL;
  } else if (ltfStatus === 'ACTIVE_WAIT_CHOCH') {
    const pRoomL = (d1.inPoi && roomD1 && roomD1.shortText) ? (' · ' + roomD1.shortText) : ((h4.inPoi && roomH4 && roomH4.shortText) ? (' · ' + roomH4.shortText) : '');
    ltfHuman = '⏳ Цена в зоне — ждём слом на 1H/15m ' + dirWordRu(htfDir) + pRoomL;
  } else if (htfPrimaryRoomGlobal && htfPrimaryRoomGlobal.shortText) {
    ltfHuman += ' · ' + htfPrimaryRoomGlobal.shortText + (d1VsW1 && roomW1 && roomW1.shortText ? (' · ⚠️ 1D≠1W: ' + roomW1.shortText) : '');
  } else if (d1VsW1 && roomW1 && roomW1.shortText) {
    ltfHuman += ' · ⚠️ 1D≠1W: ' + roomW1.shortText;
  }

  return {
    symLabel: sym,
    htfDir: htfDir,
    inHtfPoi: inHtfPoi,
    d1VsW1: d1VsW1,
    h4FakeBos: h4FakeBos,
    h4SubFakeBos: h4SubFakeBos,
    h1FakeBos: h1FakeBos,
    ltfStatus: ltfStatus,
    ltfBadge: ltfBadge,
    ltfHuman: ltfHuman,
    masterCode: masterCode,
    masterBadge: masterBadge,
    masterHuman: masterHuman,
    masterBg: masterBg,
    masterFc: masterFc,
    shortCtx: shortCtx,
    freshBosTfs: freshBosTfs,
    freshBosBadge: freshBosBadge
  };
}

function buildBtcMtfChainV19_(barsByTf, livePrice, cfg, symLabel) {
  const labelSym = symLabel ? String(symLabel).toUpperCase() : 'BTC';
  const h4Swing = Math.max(3, Math.min(10, cfg.swingLen || 5));
  const specs = [
    { tf: '1w',  label: '1W',  layer: 'StructPro 3/2 · 1.5×ATR',  swingLen: 5,       internalLen: 3,  minorLen: 2, fibMin: 50, fibMax: 79, strictL: 3, strictR: 2, minSwingAtr: 1.5, minClosePenAtr: 0.35, staleExtBars: 8,  staleBosBars: 12, boxWin: 16, freshBosBars: 1 },
    { tf: '1d',  label: '1D',  layer: 'StructPro 4/3 · 2.0×ATR',  swingLen: 20,      internalLen: 10, minorLen: 3, fibMin: 50, fibMax: 85, strictL: 4, strictR: 3, minSwingAtr: 2.0, minClosePenAtr: 0.35, staleExtBars: 10, staleBosBars: 14, boxWin: 20, freshBosBars: 1 },
    { tf: '4h',  label: '4H',  layer: 'StructPro 5/3 · 2.0×ATR',  swingLen: h4Swing, internalLen: 3,  minorLen: 2, fibMin: 62, fibMax: 82, strictL: 5, strictR: 3, minSwingAtr: 2.0, minClosePenAtr: 0.35, staleExtBars: 18, staleBosBars: 26, boxWin: 28, freshBosBars: 2 },
    { tf: '1h',  label: '1H',  layer: 'StructPro 4/3 · 2.0×ATR',  swingLen: 10,      internalLen: 5,  minorLen: 3, fibMin: 50, fibMax: 65, strictL: 4, strictR: 3, minSwingAtr: 2.0, minClosePenAtr: 0.35, staleExtBars: 16, staleBosBars: 24, boxWin: 28, freshBosBars: 2 },
    { tf: '15m', label: '15m', layer: 'StructPro 3/2 · 2.0×ATR',  swingLen: 20,      internalLen: 5,  minorLen: 3, fibMin: 50, fibMax: 65, strictL: 3, strictR: 2, minSwingAtr: 2.0, minClosePenAtr: 0.35, staleExtBars: 12, staleBosBars: 20, boxWin: 24, freshBosBars: 3 }
  ];
  const byTf = {};
  specs.forEach(sp => {
    byTf[sp.tf] = analyzeSmcTfV19_(barsByTf[sp.tf] || [], livePrice, {
      tf: sp.tf, swingLen: sp.swingLen, internalLen: sp.internalLen, minorLen: sp.minorLen,
      poiFibMin: sp.fibMin, poiFibMax: sp.fibMax,
      enableRangeDetect: true, strictL: sp.strictL, strictR: sp.strictR, minSwingAtr: sp.minSwingAtr,
      minClosePenAtr: sp.minClosePenAtr,
      staleExtBars: sp.staleExtBars, staleBosBars: sp.staleBosBars, boxWin: sp.boxWin,
      freshBosBars: sp.freshBosBars
    });
    byTf[sp.tf].label = sp.label;
    byTf[sp.tf].layer = sp.layer;
  });

  const w1 = byTf['1w'], d1 = byTf['1d'], h4 = byTf['4h'], h1 = byTf['1h'], m15 = byTf['15m'];
  const summary = populateMtfRolesAndRoomV19_(byTf, livePrice, labelSym);

  const calcIntradayExt = (htfBars, stepMs, ltfLists) => {
    let intraH = 0, intraL = 0, intraCloseH = 0, intraCloseL = 0;
    if (htfBars && htfBars.length) {
      const lastTs = Number(htfBars[htfBars.length - 1].ts || htfBars[htfBars.length - 1].t || 0);
      if (lastTs > 0) {
        const nextTs = lastTs + stepMs;
        for (let li = 0; li < ltfLists.length; li++) {
          const arr = ltfLists[li] || [];
          for (let i = 0; i < arr.length; i++) {
            const barTs = Number(arr[i].ts || arr[i].t || 0);
            if (barTs >= nextTs) {
              if (!(intraH > 0) || arr[i].h > intraH) intraH = arr[i].h;
              if (!(intraL > 0) || arr[i].l < intraL) intraL = arr[i].l;
              if (!(intraCloseH > 0) || arr[i].c > intraCloseH) intraCloseH = arr[i].c;
              if (!(intraCloseL > 0) || arr[i].c < intraCloseL) intraCloseL = arr[i].c;
            }
          }
        }
      }
    }
    return { intraH: intraH, intraL: intraL, intraCloseH: intraCloseH, intraCloseL: intraCloseL };
  };
  const b1d = barsByTf['1d'] || [];
  const b4h = barsByTf['4h'] || [];
  const ext1d = calcIntradayExt(b1d, 86400000, [b4h, barsByTf['1h'] || [], barsByTf['15m'] || []]);
  const ext4h = calcIntradayExt(b4h, 14400000, [barsByTf['1h'] || [], barsByTf['15m'] || []]);
  const liq1d = analyzeLiquidityTfV19_(b1d, livePrice, {
    tf: '1d', pivotLR: LIQ_CFG_V19.pivot1d, lookbackBars: LIQ_CFG_V19.lookback1d, includePrevBar: true,
    intradayHigh: ext1d.intraH, intradayLow: ext1d.intraL,
    intradayCloseHigh: ext1d.intraCloseH, intradayCloseLow: ext1d.intraCloseL
  });
  const liq4h = analyzeLiquidityTfV19_(b4h, livePrice, {
    tf: '4h', pivotLR: LIQ_CFG_V19.pivot4h, lookbackBars: LIQ_CFG_V19.lookback4h, includePrevBar: false,
    intradayHigh: ext4h.intraH, intradayLow: ext4h.intraL,
    intradayCloseHigh: ext4h.intraCloseH, intradayCloseLow: ext4h.intraCloseL
  });
  // LIQ-06: синхронизируем отображаемый свип Блока 2 (1D и 4H) с единым источником liq1d / liq4h (единая схема с idx и ext)
  if (d1) d1.sweep = (liq1d && liq1d.swept && liq1d.sweep) ? { type: liq1d.sweep.side + '_SWEEP', lvl: liq1d.sweep.lvl, idx: liq1d.sweep.sweepBarIdx, ext: liq1d.sweep.sweepExt } : null;
  if (h4) h4.sweep = (liq4h && liq4h.swept && liq4h.sweep) ? { type: liq4h.sweep.side + '_SWEEP', lvl: liq4h.sweep.lvl, idx: liq4h.sweep.sweepBarIdx, ext: liq4h.sweep.sweepExt } : null;

  return Object.assign({}, summary, {
    liq1d: liq1d,
    liq4h: liq4h,
    rows: [w1, d1, h4, h1, m15],
    byTf: byTf
  });
}

function fetchSymbolMtfChainV19_(sym, livePrice, cfg) {
  const tfs = [['1w', 10080], ['1d', 1440], ['4h', 240], ['1h', 60], ['15m', 15]];
  const reqs = tfs.map(x => ({
    url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=' + x[0] + '&limit=200',
    method: 'get',
    muteHttpExceptions: true
  }));
  let resps = [];
  try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { return null; }
  const barsByTf = {};
  for (let i = 0; i < tfs.length; i++) {
    const r = resps[i];
    if (!r || r.getResponseCode() !== 200) continue;
    try { barsByTf[tfs[i][0]] = parseClosedBarsV19_(r.getContentText(), tfs[i][1]); } catch (pe) {}
  }
  const label = (sym === 'BTCUSDT') ? 'BTC' : sym;
  return buildBtcMtfChainV19_(barsByTf, livePrice, cfg, label);
}

function fetchBtcMtfChainV19_(livePrice, cfg) {
  return fetchSymbolMtfChainV19_('BTCUSDT', livePrice, cfg);
}

/**
 * Быстрый 1D Top-Down анализ для фильтрации контр-трендовых 4H сетапов (единые правила StructPro 1D).
 */
function analyze1dBiasForScanV19_(bars1d, livePrice) {
  if (!bars1d || bars1d.length < 20) return { dir: 'NONE', isRange: false };
  const d1 = analyzeSmcTfV19_(bars1d, livePrice, {
    tf: '1d', swingLen: 20, internalLen: 10, minorLen: 3,
    poiFibMin: 50, poiFibMax: 85,
    enableRangeDetect: true, strictL: 4, strictR: 3, minSwingAtr: 2.0, minClosePenAtr: 0.35,
    staleExtBars: 10, staleBosBars: 14, boxWin: 20, freshBosBars: 1
  });
  const atr = calcAtr14V19_(bars1d);
  const boxLo = (d1.boxLo != null) ? d1.boxLo : null;
  const boxHi = (d1.boxHi != null) ? d1.boxHi : null;
  const rangeScore = d1.rangeScore || 0;
  const boxAge = d1.boxAge || 0;
  const rangeCondMet = Boolean(d1.rangeCondMet);
  return {
    dir: d1.dir,
    isRange: Boolean(d1.isRange),
    biasDir: d1.biasDir,
    boxLo: boxLo,
    boxHi: boxHi,
    atr: atr,
    rangeScore: rangeScore,
    boxAge: boxAge,
    ageForCheck: boxAge,
    rangeCondMet: rangeCondMet
  };
}

/**
 * S2-05: Пересчёт статуса RANGE / priceInBox по актуальному livePrice без инвалидации дневного кэша D1_BIAS_V19_.
 */
function resolveD1BiasForPriceV19_(d1Info, livePrice) {
  if (!d1Info || typeof d1Info !== 'object') return d1Info;
  const lp = Number(livePrice);
  const lo = Number(d1Info.boxLo);
  const hi = Number(d1Info.boxHi);
  const atr = Number(d1Info.atr || 0);
  if (d1Info.rangeCondMet && isFinite(lp) && lp > 0 && isFinite(lo) && isFinite(hi) && hi > lo) {
    const aboveBox = (lp > hi + 0.3 * atr);
    const belowBox = (lp < lo - 0.3 * atr);
    const priceInBox = !aboveBox && !belowBox;
    const rawBias = (d1Info.biasDir === 'LONG' || d1Info.biasDir === 'SHORT') ? d1Info.biasDir : 'NONE';
    let resolvedDir = 'RANGE';
    if (!priceInBox) {
      if ((aboveBox && rawBias === 'SHORT') || (belowBox && rawBias === 'LONG')) {
        resolvedDir = 'NONE';
      } else {
        resolvedDir = rawBias;
      }
    }
    return Object.assign({}, d1Info, {
      isRange: priceInBox,
      dir: resolvedDir,
      priceInBox: priceInBox
    });
  }
  return d1Info;
}

/**
 * Возвращает true, если 4H структура идёт СТРОГО ПРОТИВ подтверждённого дневного тренда 1D
 * (например, 4H LONG-отскок внутри 1D SHORT). При 1D боковике или нехватке данных (NONE) — false.
 */
function isCounterTrend1dV19_(dir4h, d1Info) {
  if ((dir4h !== 'LONG' && dir4h !== 'SHORT') || !d1Info || d1Info.isRange) return false;
  return (d1Info.dir === 'LONG' || d1Info.dir === 'SHORT') && d1Info.dir !== dir4h;
}

/**
 * Объективный расчёт пулов ликвидности (BSL/SSL: Swing H/L, EQH/EQL, PDH/PDL) и факта снятия (Liquidity Sweep)
 * строго на закрытых свечах без перерисовки. Без торговых сигналов.
 */
const LIQ_CFG_V19 = {
  pivot1d: 2,
  pivot4h: 3,
  lookback1d: 3,
  lookback4h: 6,
  fresh1d: 1,
  fresh4h: 2,
  hitDistPct: 0.5,
  eqMaxTolPct: 0.004
};

function analyzeLiquidityTfV19_(bars, livePrice, opts) {
  const o = opts || {};
  const tf = o.tf || '4h';
  const pivotLR = o.pivotLR || (tf === '1d' ? LIQ_CFG_V19.pivot1d : LIQ_CFG_V19.pivot4h);
  const lookbackBars = o.lookbackBars || (tf === '1d' ? LIQ_CFG_V19.lookback1d : LIQ_CFG_V19.lookback4h);
  const includePrevBar = (o.includePrevBar !== undefined) ? Boolean(o.includePrevBar) : (tf === '1d');
  const intradayHigh = Number(o.intradayHigh || 0);
  const intradayLow = Number(o.intradayLow || 0);
  const intradayCloseHigh = Number(o.intradayCloseHigh || 0);
  const intradayCloseLow = Number(o.intradayCloseLow || 0);

  if (!bars || bars.length < 10) {
    return {
      ok: false, tf: tf, lookbackBars: lookbackBars, swept: false, sweep: null,
      nearestBsl: null, nearestSsl: null, untouchedBslCount: 0, untouchedSslCount: 0
    };
  }

  const n = bars.length;
  const lastBar = bars[n - 1];
  const lastClose = (lastBar && isFinite(Number(lastBar.c))) ? Number(lastBar.c) : NaN;
  const rawLp = Number(livePrice);
  const lp = (isFinite(rawLp) && rawLp > 0) ? rawLp : lastClose;
  if (!(isFinite(lp) && lp > 0)) {
    return {
      ok: false, tf: tf, lookbackBars: lookbackBars, swept: false, sweep: null,
      nearestBsl: null, nearestSsl: null, untouchedBslCount: 0, untouchedSslCount: 0
    };
  }
  let atr = calcAtr14V19_(bars);
  if (!(atr > 0)) atr = lp * 0.01;

  // S3B-01: сырые подтверждённые пивоты без принудительного чередования (не теряет промежуточные Swing H/L и их свипы)
  const highs = [];
  const lows = [];
  for (let i = pivotLR; i < n - pivotLR; i++) {
    let isPH = true, isPL = true;
    const hi = Number(bars[i].h), lo = Number(bars[i].l);
    if (!(isFinite(hi) && hi > 0 && isFinite(lo) && lo > 0)) continue;
    for (let j = i - pivotLR; j <= i + pivotLR; j++) {
      if (j === i) continue;
      const bh = Number(bars[j].h), bl = Number(bars[j].l);
      if (!(isFinite(bh) && bh > 0 && isFinite(bl) && bl > 0)) { isPH = false; isPL = false; break; }
      if (j < i) {
        if (bh > hi) isPH = false;
        if (bl < lo) isPL = false;
      } else {
        if (bh >= hi) isPH = false;
        if (bl <= lo) isPL = false;
      }
      if (!isPH && !isPL) break;
    }
    if (isPH) highs.push({ t: 'H', i: i, p: hi });
    if (isPL) lows.push({ t: 'L', i: i, p: lo });
  }

  const pools = [];

  // 1) Кластеры равных максимумов (EQH) и равных минимумов (EQL) — строгий допуск ≤0.40%, без пробоя нижнего/верхнего пивота между ними
  for (let i = 0; i < highs.length; i++) {
    for (let j = i + 1; j < highs.length; j++) {
      const a = highs[i], b = highs[j];
      const refLvl = Math.max(a.p, b.p);
      const minPivot = Math.min(a.p, b.p);
      const tol = Math.min(LIQ_CFG_V19.eqMaxTolPct * refLvl, Math.max(0.0015 * refLvl, 0.15 * atr));
      if (Math.abs(a.p - b.p) <= tol) {
        let brokenBetween = false;
        for (let m = a.i + 1; m < b.i; m++) {
          const betweenShoulders = (m >= a.i + pivotLR && m <= b.i - pivotLR);
          const bh = Number(bars[m] && bars[m].h);
          if (!isFinite(bh) || bh > refLvl || (betweenShoulders && bh > minPivot)) { brokenBetween = true; break; }
        }
        if (!brokenBetween) {
          pools.push({ side: 'BSL', kind: 'EQH', lvl: refLvl, confirmIdx: b.i + pivotLR, priority: 3 });
        }
      }
    }
  }
  for (let i = 0; i < lows.length; i++) {
    for (let j = i + 1; j < lows.length; j++) {
      const a = lows[i], b = lows[j];
      const refLvl = Math.min(a.p, b.p);
      const maxPivot = Math.max(a.p, b.p);
      const tol = Math.min(LIQ_CFG_V19.eqMaxTolPct * refLvl, Math.max(0.0015 * refLvl, 0.15 * atr));
      if (Math.abs(a.p - b.p) <= tol) {
        let brokenBetween = false;
        for (let m = a.i + 1; m < b.i; m++) {
          const betweenShoulders = (m >= a.i + pivotLR && m <= b.i - pivotLR);
          const bl = Number(bars[m] && bars[m].l);
          if (!isFinite(bl) || bl < refLvl || (betweenShoulders && bl < maxPivot)) { brokenBetween = true; break; }
        }
        if (!brokenBetween) {
          pools.push({ side: 'SSL', kind: 'EQL', lvl: refLvl, confirmIdx: b.i + pivotLR, priority: 3 });
        }
      }
    }
  }

  // 2) Подтверждённые Swing High / Swing Low (приоритет выше PDH/PDL)
  for (let i = 0; i < highs.length; i++) {
    pools.push({ side: 'BSL', kind: 'Swing H', lvl: highs[i].p, confirmIdx: highs[i].i + pivotLR, priority: 2 });
  }
  for (let i = 0; i < lows.length; i++) {
    pools.push({ side: 'SSL', kind: 'Swing L', lvl: lows[i].p, confirmIdx: lows[i].i + pivotLR, priority: 2 });
  }

  // 3) PDH / PDL на 1D: n-3 — только для 2-свечного SFP_1BAR или WICK на n-2 (maxWickIdx: n-2); n-2 — для WICK на n-1; n-1 — актуальные PDH/PDL магниты на сегодня
  if (includePrevBar && n >= 3) {
    pools.push({ side: 'BSL', kind: 'PDH', lvl: bars[n - 3].h, confirmIdx: n - 3, priority: 1, forSweepOnly: true, maxWickIdx: n - 2 });
    pools.push({ side: 'SSL', kind: 'PDL', lvl: bars[n - 3].l, confirmIdx: n - 3, priority: 1, forSweepOnly: true, maxWickIdx: n - 2 });
  }
  if (includePrevBar && n >= 2) {
    pools.push({ side: 'BSL', kind: 'PDH', lvl: bars[n - 2].h, confirmIdx: n - 2, priority: 1, forSweepOnly: true });
    pools.push({ side: 'SSL', kind: 'PDL', lvl: bars[n - 2].l, confirmIdx: n - 2, priority: 1, forSweepOnly: true });
    pools.push({ side: 'BSL', kind: 'PDH', lvl: bars[n - 1].h, confirmIdx: n - 1, priority: 1 });
    pools.push({ side: 'SSL', kind: 'PDL', lvl: bars[n - 1].l, confirmIdx: n - 1, priority: 1 });
  }

  const validSweeps = [];
  const untouchedBsl = [];
  const untouchedSsl = [];

  for (let pIdx = 0; pIdx < pools.length; pIdx++) {
    const pool = pools[pIdx];
    const lvl = pool.lvl;
    if (!(lvl > 0)) continue;
    const isPdPool = (pool.kind === 'PDH' || pool.kind === 'PDL');
    const minPierce = Math.max(0.0005 * lvl, 0.05 * atr);
    const startIdx = pool.confirmIdx + 1;
    let consecBeyond = 0;
    let broken = false;
    let everSwept = false;
    let everPierced = false;
    let everClosedBeyond = false;
    let lastSweep = null;

    for (let j = startIdx; j < n; j++) {
      const b = bars[j];
      const nb = (j + 1 < n) ? bars[j + 1] : null;
      const barRange = Math.max(b.h - b.l, 1e-12);

      if (pool.side === 'BSL') {
        if (b.h > lvl) everPierced = true;
        if (b.c > lvl) { consecBeyond++; everClosedBeyond = true; }
        else consecBeyond = 0;
        if (consecBeyond >= 2) {
          broken = true;
          lastSweep = null;
          break;
        }
        if (!everSwept) {
          if (b.h > lvl && b.c <= lvl && (pool.maxWickIdx == null || j <= pool.maxWickIdx)) {
            const pierceOk = (b.h - lvl) >= minPierce;
            const wickOk = !isPdPool || ((b.h - Math.max(b.o, b.c)) / barRange >= 0.30);
            if (pierceOk && wickOk) {
              everSwept = true;
              lastSweep = { side: 'BSL', kind: pool.kind, lvl: lvl, sweepExt: b.h, sweepBarIdx: j, sweepType: 'WICK', priority: pool.priority };
            }
          } else if (b.c > lvl && nb && nb.c <= lvl) {
            const sweepExt = Math.max(b.h, nb.h);
            const nbRange = Math.max(nb.h - nb.l, 1e-12);
            // S3B-08: Для PDH в 2-свечном SFP_1BAR требуем реальный возврат тела ниже lvl (>= minPierce) или тень отбоя >= 30%
            const reclaimOk = !isPdPool || ((lvl - nb.c) >= minPierce) || ((nb.h - Math.max(nb.o, nb.c)) / nbRange >= 0.30);
            if ((sweepExt - lvl) >= minPierce && reclaimOk) {
              everSwept = true;
              lastSweep = { side: 'BSL', kind: pool.kind, lvl: lvl, sweepExt: sweepExt, sweepBarIdx: j + 1, sweepType: 'SFP_1BAR', priority: pool.priority };
              consecBeyond = 0;
              j++;
            }
          }
        }
      } else {
        if (b.l < lvl) everPierced = true;
        if (b.c < lvl) { consecBeyond++; everClosedBeyond = true; }
        else consecBeyond = 0;
        if (consecBeyond >= 2) {
          broken = true;
          lastSweep = null;
          break;
        }
        if (!everSwept) {
          if (b.l < lvl && b.c >= lvl && (pool.maxWickIdx == null || j <= pool.maxWickIdx)) {
            const pierceOk = (lvl - b.l) >= minPierce;
            const wickOk = !isPdPool || ((Math.min(b.o, b.c) - b.l) / barRange >= 0.30);
            if (pierceOk && wickOk) {
              everSwept = true;
              lastSweep = { side: 'SSL', kind: pool.kind, lvl: lvl, sweepExt: b.l, sweepBarIdx: j, sweepType: 'WICK', priority: pool.priority };
            }
          } else if (b.c < lvl && nb && nb.c >= lvl) {
            const sweepExt = Math.min(b.l, nb.l);
            const nbRange = Math.max(nb.h - nb.l, 1e-12);
            // S3B-08: Для PDL в 2-свечном SFP_1BAR требуем реальный возврат тела выше lvl (>= minPierce) или тень отбоя >= 30%
            const reclaimOk = !isPdPool || ((nb.c - lvl) >= minPierce) || ((Math.min(nb.o, nb.c) - nb.l) / nbRange >= 0.30);
            if ((lvl - sweepExt) >= minPierce && reclaimOk) {
              everSwept = true;
              lastSweep = { side: 'SSL', kind: pool.kind, lvl: lvl, sweepExt: sweepExt, sweepBarIdx: j + 1, sweepType: 'SFP_1BAR', priority: pool.priority };
              consecBeyond = 0;
              j++;
            }
          }
        }
      }
    }

    if (!broken && lastSweep) {
      const barsAgo = (n - 1) - lastSweep.sweepBarIdx;
      if (barsAgo >= 0 && barsAgo < lookbackBars) {
        let invalidated = false;
        for (let k = lastSweep.sweepBarIdx + 1; k < n; k++) {
          if (pool.side === 'BSL' && (bars[k].h > lastSweep.sweepExt || bars[k].c > lvl)) { invalidated = true; break; }
          if (pool.side === 'SSL' && (bars[k].l < lastSweep.sweepExt || bars[k].c < lvl)) { invalidated = true; break; }
        }
        // S3B-03 + LIQ-01: инвалидируем свип при пробое sweepExt тенями/intradayHigh/Low/livePrice или закрытии младших свечей за lvl
        if (!invalidated) {
          if (pool.side === 'BSL' && ((intradayHigh > 0 && intradayHigh > lastSweep.sweepExt) || (intradayCloseHigh > 0 && intradayCloseHigh > lvl) || lp > lastSweep.sweepExt)) {
            invalidated = true;
          } else if (pool.side === 'SSL' && ((intradayLow > 0 && intradayLow < lastSweep.sweepExt) || (intradayCloseLow > 0 && intradayCloseLow < lvl) || lp < lastSweep.sweepExt)) {
            invalidated = true;
          }
        }
        if (!invalidated) {
          lastSweep.barsAgo = barsAgo;
          validSweeps.push(lastSweep);
        }
      }
    }

    if (!pool.forSweepOnly && !broken && !everSwept && !everPierced && !everClosedBeyond) {
      if (pool.side === 'BSL' && lvl >= lp && !(intradayHigh > 0 && intradayHigh > lvl)) {
        untouchedBsl.push({ kind: pool.kind, lvl: lvl, priority: pool.priority, distPct: Number((((lvl - lp) / lp) * 100).toFixed(2)) });
      } else if (pool.side === 'SSL' && lvl <= lp && !(intradayLow > 0 && intradayLow < lvl)) {
        untouchedSsl.push({ kind: pool.kind, lvl: lvl, priority: pool.priority, distPct: Number((((lp - lvl) / lp) * 100).toFixed(2)) });
      }
    }
  }

  validSweeps.sort((a, b) => {
    if (a.barsAgo !== b.barsAgo) return a.barsAgo - b.barsAgo;
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.side === b.side) return (a.side === 'BSL') ? (b.lvl - a.lvl) : (a.lvl - b.lvl);
    const da = Math.abs(a.sweepExt - a.lvl) / Math.max(a.lvl, 1e-12);
    const db = Math.abs(b.sweepExt - b.lvl) / Math.max(b.lvl, 1e-12);
    return db - da;
  });
  const bestSweep = validSweeps.length ? validSweeps[0] : null;

  const dedupePools = (arr, asc) => {
    arr.sort((a, b) => (asc ? (a.lvl - b.lvl) : (b.lvl - a.lvl)) || (b.priority - a.priority));
    const safeAtr = (isFinite(atr) && atr > 0) ? atr : 0;
    const out = [];
    const anchors = [];
    for (let i = 0; i < arr.length; i++) {
      const cur = arr[i];
      let merged = false;
      for (let j = 0; j < out.length; j++) {
        const anchorLvl = anchors[j];
        const safeAnchor = (isFinite(anchorLvl) && anchorLvl > 0) ? anchorLvl : 1e-12;
        const dedupeTol = Math.min(0.003, Math.max(0.0015, (0.08 * safeAtr) / safeAnchor));
        if (Math.abs(anchorLvl - cur.lvl) / safeAnchor <= dedupeTol) {
          if (cur.priority > out[j].priority) {
            out[j] = cur;
            anchors[j] = cur.lvl;
          }
          merged = true;
          break;
        }
      }
      if (!merged) { out.push(cur); anchors.push(cur.lvl); }
    }
    return out;
  };

  const cleanBsl = dedupePools(untouchedBsl, true);
  const cleanSsl = dedupePools(untouchedSsl, false);

  return {
    ok: true,
    tf: tf,
    lookbackBars: lookbackBars,
    swept: Boolean(bestSweep),
    sweep: bestSweep,
    topSweeps: validSweeps.slice(0, 3),
    nearestBsl: cleanBsl.length ? cleanBsl[0] : null,
    nearestSsl: cleanSsl.length ? cleanSsl[0] : null,
    topBsl: cleanBsl.slice(0, 3),
    topSsl: cleanSsl.slice(0, 3),
    untouchedBslCount: cleanBsl.length,
    untouchedSslCount: cleanSsl.length
  };
}

/**
 * Форматирует строку диагностики ликвидности (1D / 4H) простым русским языком для карточек.
 */
function formatLiquidityCardRowV19_(liq, tfLabel) {
  const param = 'Ликвидность ' + tfLabel + ' (стопы и цели)';
  if (!liq || !liq.ok) {
    return {
      param: param,
      val: '⚪ Нет данных (' + tfLabel + ')',
      valBg: '#F1F5F9',
      valFc: '#475569',
      exp: 'Недостаточно закрытых свечей ' + tfLabel + ' для расчёта пулов ликвидности',
      expBg: '#FFFFFF',
      expFc: '#0F172A',
      expSpans: [],
      bslHit: false,
      sslHit: false,
      shortTargets: '—'
    };
  }

  const kindRu = (k) => {
    const map = { PDH: 'макс. дня', PDL: 'мин. дня', EQH: 'равные пики', EQL: 'равные низы', 'Swing H': 'пик', 'Swing L': 'дно' };
    return map[k] || '';
  };
  const fmtKind = (k) => {
    const ru = kindRu(k);
    return ru ? (k + ' · ' + ru) : String(k || '');
  };
  const unitRu = (liq.tf === '1d') ? ' дн.' : ' св.';
  const lbNum = (liq.lookbackBars != null) ? Number(liq.lookbackBars) : NaN;
  const lbSuffix = (isFinite(lbNum) && lbNum > 0) ? (' (посл. ' + lbNum + unitRu + ')') : '';

  let val = '⚪ Стопы не снимали' + lbSuffix;
  let valBg = '#F1F5F9';
  let valFc = '#475569';

  const hasSweepAgo = Boolean(liq.swept && liq.sweep && liq.sweep.barsAgo !== null && liq.sweep.barsAgo !== undefined && isFinite(Number(liq.sweep.barsAgo)));
  if (liq.swept && liq.sweep) {
    const sw = liq.sweep;
    const swRu = kindRu(sw.kind);
    const agoTxt = hasSweepAgo ? (Number(sw.barsAgo) === 0 ? 'посл. свеча' : (Number(sw.barsAgo) + unitRu + ' назад')) : '';
    const detailParts = [];
    if (swRu || sw.kind) detailParts.push(swRu || sw.kind);
    if (agoTxt) detailParts.push(agoTxt);
    const detailStr = detailParts.length ? (' (' + detailParts.join(', ') + ')') : '';
    if (sw.side === 'SSL') {
      val = '✅ ДА — сняли SSL (снизу) · ' + fmtPriceV19_(sw.lvl) + detailStr;
      valBg = '#DCFCE7';
      valFc = '#166534';
    } else {
      val = '✅ ДА — сняли BSL (сверху) · ' + fmtPriceV19_(sw.lvl) + detailStr;
      valBg = '#FEE2E2';
      valFc = '#991B1B';
    }
  }

  const hasDist = (x) => Boolean(x && x.distPct !== null && x.distPct !== undefined && x.distPct !== '' && isFinite(Number(x.distPct)));
  const fmtSignedDist = (x, sign) => {
    if (!hasDist(x)) return sign + '—';
    const raw = Number(x.distPct);
    if (raw < 0) return 'пробит';
    if (raw < 0.05) return '0.0%';
    return sign + raw.toFixed(1) + '%';
  };
  const bslHit = Boolean(hasDist(liq.nearestBsl) && Number(liq.nearestBsl.distPct) >= 0 && Number(liq.nearestBsl.distPct) <= LIQ_CFG_V19.hitDistPct);
  const sslHit = Boolean(hasDist(liq.nearestSsl) && Number(liq.nearestSsl.distPct) >= 0 && Number(liq.nearestSsl.distPct) <= LIQ_CFG_V19.hitDistPct);
  const bslLine = liq.nearestBsl
    ? ((bslHit ? '🎯 ' : '') + '↑ Цель сверху (BSL): ' + fmtPriceV19_(liq.nearestBsl.lvl) + ' (' + fmtSignedDist(liq.nearestBsl, '+') + ', ' + fmtKind(liq.nearestBsl.kind) + (bslHit ? ' · ДОСТИГНУТА' : '') + ')')
    : '↑ Цель сверху (BSL): нет';
  const sslLine = liq.nearestSsl
    ? ((sslHit ? '🎯 ' : '') + '↓ Цель снизу (SSL): ' + fmtPriceV19_(liq.nearestSsl.lvl) + ' (' + fmtSignedDist(liq.nearestSsl, '-') + ', ' + fmtKind(liq.nearestSsl.kind) + (sslHit ? ' · ДОСТИГНУТА' : '') + ')')
    : '↓ Цель снизу (SSL): нет';
  const maxFreshSweepAgo = (liq.tf === '1d') ? LIQ_CFG_V19.fresh1d : LIQ_CFG_V19.fresh4h;
  const isFreshSweep = Boolean(hasSweepAgo && Number(liq.sweep.barsAgo) <= maxFreshSweepAgo);
  const sweptRu = isFreshSweep ? kindRu(liq.sweep.kind) : '';
  const sweptLine = isFreshSweep ? ('✅ Достигнута: ' + liq.sweep.side + ' ' + fmtPriceV19_(liq.sweep.lvl) + (sweptRu ? (' (' + sweptRu + ')') : '')) : '';
  const exp = bslLine + '\n' + sslLine + (sweptLine ? ('\n' + sweptLine) : '');
  const expSpans = [];
  if (bslHit) {
    expSpans.push({ start: 0, end: bslLine.length, color: '#991B1B', bold: true });
  }
  if (sslHit) {
    const s = bslLine.length + 1;
    expSpans.push({ start: s, end: s + sslLine.length, color: '#166534', bold: true });
  }
  if (sweptLine) {
    const s = exp.length - sweptLine.length;
    expSpans.push({ start: s, end: exp.length, color: (liq.sweep.side === 'SSL' ? '#166534' : '#991B1B'), bold: true });
  }
  // Фон ячейки всегда остаётся белым — подсвечивается только конкретная достигнутая цель через RichText (expSpans)
  const expBg = '#FFFFFF';

  const shortTargets = (liq.nearestBsl ? ((bslHit ? '🎯' : '') + '↑ ' + fmtPriceV19_(liq.nearestBsl.lvl) + ' (' + fmtSignedDist(liq.nearestBsl, '+') + ')') : '↑ —') +
    '  |  ' + (liq.nearestSsl ? ((sslHit ? '🎯' : '') + '↓ ' + fmtPriceV19_(liq.nearestSsl.lvl) + ' (' + fmtSignedDist(liq.nearestSsl, '-') + ')') : '↓ —');

  return { param: param, val: val, valBg: valBg, valFc: valFc, exp: exp, expBg: expBg, expFc: '#0F172A', expSpans: expSpans, bslHit: bslHit, sslHit: sslHit, shortTargets: shortTargets };
}

/**
 * Единый форматтер строки MTF (1W → 15m) простым русским языком (7 колонок, без жаргона StructPro / Int LONG).
 * Используется одновременно в «🎯 ПРОВЕРКА ВХОДА» и «₿ BTC 4H (Структура + POI)».
 */
function formatMtfRowHumanV19_(r, idx) {
  const tfLabels = ['1W · Неделя', '1D · День', '4H · 4 часа', '1H · 1 час', '15m · 15 мин'];
  const rowBg = (idx % 2 === 1) ? '#F8FAFC' : '#FFFFFF';
  const bgs = [ '#E2E8F0', '#F1F5F9', rowBg, rowBg, rowBg, rowBg, rowBg ];
  const fcs = [ '#0F172A', '#475569', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A' ];
  const weights = [ 'bold', 'bold', 'normal', 'normal', 'normal', 'normal', 'normal' ];
  const tfLabel = tfLabels[idx] || (r && (r.label || String(r.tf || '').toUpperCase())) || '—';

  if (!r) {
    return { vals: [tfLabel, '—', '—', '—', '—', '—', '—'], bgs: bgs, fcs: fcs, weights: weights };
  }

  // 2. Главный тренд
  let dirTxt = '⚪ Нет тренда';
  if (r.isRange) {
    dirTxt = '📦 Боковик';
    bgs[1] = '#E0E7FF'; fcs[1] = '#3730A3';
  } else if (r.dir === 'LONG') {
    dirTxt = '🟢 Вверх (LONG)';
    bgs[1] = '#DCFCE7'; fcs[1] = '#166534';
  } else if (r.dir === 'SHORT') {
    dirTxt = '🔴 Вниз (SHORT)';
    bgs[1] = '#FEE2E2'; fcs[1] = '#991B1B';
  }

  // 3. Где сейчас цена
  let posTxt = '—';
  if (r.isRange && r.boxLo != null && r.boxHi != null) {
    const rPos = (r.rangePosPct != null && isFinite(Number(r.rangePosPct))) ? Number(r.rangePosPct) : 50;
    const posWord = (rPos >= 75) ? 'у верха' : (rPos <= 25 ? 'у низа' : 'в середине');
    posTxt = 'Коробка ' + fmtPriceV19_(r.boxLo) + ' – ' + fmtPriceV19_(r.boxHi) + ' · ' + posWord + ' (' + rPos + '%)';
  } else if (r.strongLvl != null && r.weakLvl != null) {
    const retP = (r.retracePct != null && isFinite(Number(r.retracePct))) ? Number(r.retracePct) : 0;
    const fMin = (r.fibMin != null && isFinite(Number(r.fibMin))) ? Number(r.fibMin) : 50;
    const fMax = (r.fibMax != null && isFinite(Number(r.fibMax))) ? Number(r.fibMax) : 88;
    const zWord = r.inPoi ? 'в зоне POI' : ((retP >= fMin && retP <= fMax) ? 'зона отката' : (retP < fMin ? ('до зоны ' + fMin + '%') : (retP > 100 ? 'слом пробит' : 'глубокий откат')));
    posTxt = fmtPriceV19_(r.strongLvl) + ' → ' + fmtPriceV19_(r.weakLvl) + ' · откат ' + retP + '% (' + zWord + ')';
  }

  // 4. Что случилось (пробой / боковик)
  let evTxt = '—';
  if (r.isRange) {
    evTxt = 'Стоим в боковике ' + (r.boxAge || 0) + ' св.';
  } else if (r.isFreshBos) {
    const agoTxt = (r.freshBosAgo === 0) ? 'только что!' : (r.freshBosAgo + ' св. назад');
    evTxt = '🔥 Свежий пробой ' + (r.freshBosDir === 'LONG' ? '↑ вверх' : '↓ вниз') + ' за ' + fmtPriceV19_(r.freshBosLvl) + ' (' + agoTxt + ')';
    bgs[3] = (r.freshBosDir === 'LONG') ? '#86EFAC' : '#FCA5A5';
    fcs[3] = (r.freshBosDir === 'LONG') ? '#14532D' : '#7F1D1D';
    weights[3] = 'bold';
  } else if (r.lastEvent && r.lastEvent !== 'NONE') {
    const evWord = (r.lastEvent === 'CHOCH') ? 'Разворот' : 'Пробой';
    const arrow = (r.biasDir === 'LONG') ? '↑' : (r.biasDir === 'SHORT' ? '↓' : '');
    const lvlStr = r.lastEventLvl ? (' ' + fmtPriceV19_(r.lastEventLvl)) : '';
    const agoStr = (r.barsSinceEvent != null) ? (' (' + r.barsSinceEvent + ' св. назад)') : '';
    const qStr = (r.hasDisp && r.hasFvg) ? ' · сильный импульс' : ((!r.hasDisp && !r.hasFvg) ? ' · слабый пробой' : '');
    evTxt = evWord + (arrow ? (' ' + arrow) : '') + lvlStr + agoStr + qStr;
  } else if (r.reason) {
    evTxt = r.reason;
  }
  if (r.sweep && r.sweep.lvl != null) {
    evTxt += ' · ⚡ сняли стопы у ' + fmtPriceV19_(r.sweep.lvl);
  }

  // 5. Куда идёт внутри (понятная замена колонки «Субструктура / Минор»)
  let innerTxt = 'Спокойно (нет слома)';
  if (r.subDir && r.subDir !== 'NONE' && r.subLastTag && r.subLastTag !== 'NONE') {
    const arr = (r.subDir === 'LONG') ? '↑ вверх' : '↓ вниз';
    const tagWord = (r.subLastTag === 'CHOCH') ? 'слом' : 'пробой';
    const lvlPart = r.subLastLvl ? (' ' + fmtPriceV19_(r.subLastLvl)) : '';
    if (r.isRange) {
      innerTxt = 'Внутри боковика: тянет ' + arr + ' (' + tagWord + lvlPart + ')';
    } else if (r.subDir === r.biasDir) {
      innerTxt = 'Идёт по тренду ' + arr + ' (' + tagWord + lvlPart + ')';
    } else {
      innerTxt = 'Откат ' + arr + ' против тренда (' + tagWord + lvlPart + ')';
    }
  }

  // 6. Зоны интереса (OB / FVG)
  const hasOb = Boolean(r.obStr && r.obStr !== 'Нет');
  const hasFvg = Boolean(r.fvgStr && r.fvgStr !== 'Нет');
  const zParts = [];
  if (hasOb) zParts.push('OB: ' + r.obStr);
  if (hasFvg) zParts.push('FVG: ' + r.fvgStr);
  const poiTxt = (r.inPoi ? '✅ Цена в зоне! ' : '') + (zParts.length ? zParts.join(' | ') : 'Нет активных зон');
  if (r.inPoi) {
    bgs[5] = '#DCFCE7'; fcs[5] = '#166534'; weights[5] = 'bold';
  }

  // 7. Что это значит
  const roleTxt = r.roleHuman || r.role || '—';
  const roleTone = r.roleTone || '';
  if (roleTone === 'warn' || (!roleTone && roleTxt.indexOf('⚠️') >= 0)) {
    bgs[6] = '#FEF3C7'; fcs[6] = '#92400E'; weights[6] = 'bold';
  } else if (roleTone === 'range' || (!roleTone && roleTxt.indexOf('📦') >= 0)) {
    bgs[6] = '#E0E7FF'; fcs[6] = '#3730A3'; weights[6] = 'bold';
  } else if (roleTone === 'ok' || (!roleTone && roleTxt.indexOf('✅') >= 0)) {
    bgs[6] = '#DCFCE7'; fcs[6] = '#166534'; weights[6] = 'bold';
  } else if (roleTone === 'muted' || (!roleTone && roleTxt.indexOf('⏸') >= 0)) {
    bgs[6] = '#F1F5F9'; fcs[6] = '#64748B';
  }

  return {
    vals: [tfLabel, dirTxt, posTxt, evTxt, innerTxt, poiTxt, roleTxt],
    bgs: bgs,
    fcs: fcs,
    weights: weights
  };
}

// ===================== ВКЛАДКА №1: «₿ BTC 4H (Структура + POI)» =====================
function renderBtcTabV19_(ss, btcItem, btcRes, btcMtf, cfg, nowStr, sec) {
  let sh = ss.getSheetByName(TAB_BTC_V19);
  if (!sh) sh = ss.insertSheet(TAB_BTC_V19, 0);
  const NCOLS = 7;
  safeClearSheetV19_(sh, 15, NCOLS);

  const price = btcItem ? btcItem.price : 0;
  const chg24 = btcItem ? btcItem.chgPct : 0;
  const vol7 = btcItem ? btcItem.totalVol24 : 0;

  const mtf = btcMtf || {
    masterBadge: '⚪ Нет данных BTC', masterHuman: '⚪ Нет данных BTC',
    masterBg: '#F1F5F9', masterFc: '#475569',
    htfDir: 'NONE', ltfStatus: 'NONE', ltfBadge: '—', ltfHuman: '—', rows: [], byTf: {}
  };

  const mainVerdict = mtf.masterHuman || mtf.masterBadge || '—';
  const ltfVerdict = (mtf.ltfHuman || mtf.ltfBadge || '—') + (mtf.freshBosBadge ? (' | ' + mtf.freshBosBadge) : '');

  const chg24Num = Number(chg24);
  const chg24Clean = (isFinite(chg24Num) && Math.abs(chg24Num) >= 0.005) ? chg24Num : 0;
  const rows = [
    ['₿ BTCUSDT — ПОНЯТНАЯ КАРТИНА ПО ТАЙМФРЕЙМАМ (1W → 15m) И ЗОНЫ 4H (' + VERSION_V19 + ')', '', '', '', '', '', ''],
    ['Обновлено: ' + nowStr + ' (' + sec + 'с) | Цена LIVE: ' + fmtPriceV19_(price) + ' (' + (chg24Clean >= 0 ? '+' : '') + chg24Clean.toFixed(2) + '%) | Объём 24ч (7 бирж): ' + fmtVolV19_(vol7), '', '', '', '', '', ''],
    ['ГЛАВНЫЙ ИТОГ ПО BTC (СТАРШИЕ ТФ)', '', '', 'ЧТО ДЕЛАЮТ МЛАДШИЕ ТФ (1H / 15m)', '', '', ''],
    [mainVerdict, '', '', ltfVerdict, '', '', ''],
    ['📊 КАРТИНА ПО ВСЕМ ТАЙМФРЕЙМАМ BTCUSDT (ОТ НЕДЕЛИ К 15 МИНУТАМ)', '', '', '', '', '', ''],
    ['Таймфрейм', 'Главный тренд', 'Где сейчас цена', 'Что случилось (пробой / боковик)', 'Куда идёт внутри', 'Зоны интереса (OB / FVG)', 'Что это значит']
  ];

  const mtfFormatted = [];
  for (let idx = 0; idx < 5; idx++) {
    const r = (mtf.rows && mtf.rows[idx]) ? mtf.rows[idx] : null;
    const f = formatMtfRowHumanV19_(r, idx);
    mtfFormatted.push(f);
    rows.push(f.vals);
  }

  // Компактный блок 4H (5 свингов) для сверки с воронками альткоинов
  const bRes = (btcRes && typeof btcRes === 'object') ? btcRes : { status: 'NO_DATA', reason: 'Нет данных 4H BTCUSDT' };
  const bEffNum = Number(bRes.eff);
  let luxBadge = '⚪ Боковик / нет 5 свингов';
  if (bRes.status === 'IN_POI') luxBadge = (bRes.dir === 'LONG' ? '🟢 В зоне отката (4H LONG)' : '🔴 В зоне отката (4H SHORT)');
  else if (bRes.status === 'STRUCT_WAIT_POI') luxBadge = '⏳ 4H ' + bRes.dir + ' — ждём откат (' + bRes.retracePct + '%)';
  else if (bRes.status === 'STRUCT_WAIT_BOS') luxBadge = '⏳ 4H ' + bRes.dir + ' — ждём новый пробой (BOS)';
  else if (bRes.status === 'BROKEN') luxBadge = '❌ Слом 4H структуры';

  rows.push(['🔎 СВЕРКА С 4H ВОРОНКОЙ (5 СВИНГОВ + ЗОНЫ ОТКАТА)', '', '', '', '', '', '']);
  rows.push([
    'Статус 4H', luxBadge, 'Пояснение', bRes.reason || '—',
    'Уровень слома 4H', bRes.invLvl ? (fmtPriceV19_(bRes.invLvl) + ' (до слома ' + Number(bRes.distInvPct || 0).toFixed(2) + '%)') : '—',
    'Чистота: ' + (isFinite(bEffNum) && bEffNum > 0 ? bEffNum.toFixed(2) : '—') + ' (≥' + cfg.minEff + ')'
  ]);
  const btcOteDist = fmtZoneWithDistV19_(bRes.oteZoneStr, price, bRes.hitOte);
  const btcObDist = fmtZoneWithDistV19_(bRes.obZoneStr, price, bRes.hitOb);
  const btcFvgDist = fmtZoneWithDistV19_(bRes.fvgZoneStr, price, bRes.hitFvg);
  rows.push([
    'Зона отката Fib', (bRes.oteZoneStr || '—') + (btcOteDist ? (' (' + btcOteDist + ')') : ''),
    '4H OB', (bRes.obZoneStr || 'Нет') + (btcObDist ? (' (' + btcObDist + ')') : ''),
    '4H FVG', (bRes.fvgZoneStr || 'Нет') + (btcFvgDist ? (' (' + btcFvgDist + ')') : ''),
    'Fib ' + cfg.poiFibMin + '–' + cfg.poiFibMax + '% (+OB/FVG 45–92%)'
  ]);
  const l1d = formatLiquidityCardRowV19_(mtf.liq1d, '1D');
  const l4h = formatLiquidityCardRowV19_(mtf.liq4h, '4H');
  rows.push([
    'Ликвидность 1D', l1d.val, 'Ликвидность 4H', l4h.val,
    'Магниты 1D / 4H', '1D: ' + l1d.shortTargets, '4H: ' + l4h.shortTargets
  ]);

  sh.getRange(1, 1, rows.length, NCOLS).setValues(rows)
    .setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(1, 1, 1, NCOLS).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
  sh.getRange(2, 1, 1, 6).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
  const btcLink = SpreadsheetApp.newRichTextValue().setText('📈 График BTCUSDT').setLinkUrl('https://www.bitunix.com/contract-trade/BTCUSDT').build();
  sh.getRange(2, 7).setBackground('#EFF6FF').setHorizontalAlignment('center').setRichTextValue(btcLink);

  // Верхние 2 карточки вердикта (строки 3–4)
  sh.getRange(3, 1, 1, 3).merge(); sh.getRange(3, 4, 1, 4).merge();
  sh.getRange(3, 1, 1, NCOLS).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 1, 1, 3).merge().setBackground(mtf.masterBg || '#F1F5F9').setFontColor(mtf.masterFc || '#475569').setFontWeight('bold').setHorizontalAlignment('center');
  const ltfBg = mtf.ltfStatus === 'ACTIVE_CONFIRMED' ? '#DCFCE7' : (mtf.ltfStatus === 'RANGE_MODE' ? '#E0E7FF' : (mtf.freshBosBadge ? '#FEF08A' : '#F8FAFC'));
  const ltfFc = mtf.ltfStatus === 'ACTIVE_CONFIRMED' ? '#166534' : (mtf.ltfStatus === 'RANGE_MODE' ? '#3730A3' : (mtf.freshBosBadge ? '#854D0E' : '#0F172A'));
  sh.getRange(4, 4, 1, 4).merge().setBackground(ltfBg).setFontColor(ltfFc).setFontWeight('bold').setHorizontalAlignment('center');

  // Матрица 5 ТФ (строки 5–11)
  sh.getRange(5, 1, 1, NCOLS).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
  sh.getRange(6, 1, 1, NCOLS).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

  const tfStartRow = 7;
  sh.getRange(tfStartRow, 1, 5, NCOLS)
    .setBackgrounds(mtfFormatted.map(x => x.bgs))
    .setFontColors(mtfFormatted.map(x => x.fcs))
    .setFontWeights(mtfFormatted.map(x => x.weights));
  sh.getRange(tfStartRow, 1, 5, 2).setHorizontalAlignment('center');

  // Блок сверки 4H (пакетное оформление вместо 11 одиночных RPC — S4-11)
  const luxHdrRow = tfStartRow + 5;
  sh.getRange(luxHdrRow, 1, 1, NCOLS).merge().setBackground('#334155').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(9.5);
  sh.getRange(luxHdrRow + 1, 1, 3, NCOLS)
    .setBackgrounds([
      ['#F8FAFC', '#FFFFFF', '#F8FAFC', '#FFFFFF', '#F8FAFC', '#FEF3C7', '#FFFFFF'],
      ['#F8FAFC', '#FFFFFF', '#F8FAFC', '#FFFFFF', '#F8FAFC', '#FFFFFF', '#FFFFFF'],
      ['#F8FAFC', l1d.valBg, '#F8FAFC', l4h.valBg, '#F8FAFC', '#FFFFFF', '#FFFFFF']
    ])
    .setFontColors([
      ['#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#92400E', '#0F172A'],
      ['#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A'],
      ['#0F172A', l1d.valFc, '#0F172A', l4h.valFc, '#0F172A', '#0F172A', '#0F172A']
    ])
    .setFontWeights([
      ['bold', 'normal', 'bold', 'normal', 'bold', 'bold', 'normal'],
      ['bold', 'normal', 'bold', 'normal', 'bold', 'normal', 'normal'],
      ['bold', 'bold', 'bold', 'bold', 'bold', 'normal', 'normal']
    ]);

  const widths = [118, 128, 225, 220, 235, 220, 310];
  for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
  sh.setRowHeight(1, 32);
  sh.setRowHeight(2, 26);
  sh.setRowHeight(3, 26);
  sh.setRowHeight(4, 46);
  sh.setRowHeight(5, 26);
  sh.setRowHeight(6, 30);
  sh.setRowHeights(tfStartRow, 5, 66);
  sh.setRowHeight(luxHdrRow, 26);
  sh.setRowHeight(luxHdrRow + 1, 36);
  sh.setRowHeight(luxHdrRow + 2, 42);
  sh.setRowHeight(luxHdrRow + 3, 36);
  sh.setFrozenRows(2);

  try {
    const maxC = sh.getMaxColumns();
    if (maxC > NCOLS) sh.deleteColumns(NCOLS + 1, maxC - NCOLS);
    const maxR = sh.getMaxRows();
    if (maxR > rows.length) sh.deleteRows(rows.length + 1, maxR - rows.length);
  } catch (e) {}
}


// ===================== СКАНЕР 4H СТРУКТУРЫ + POI (ВОРОНКИ LONG / SHORT) =====================
function ensurePoiTabV19_(ss, tabName, isLong) {
  let sh = ss.getSheetByName(tabName);
  const needInit = (!sh)
    || (sh.getMaxColumns() < POI_COLS_V19)
    || (String(sh.getRange('D3').getValue() || '').indexOf('Зона POI') < 0)
    || (String(sh.getRange('L3').getValue() || '').indexOf('Время') < 0);
  if (!sh) sh = ss.insertSheet(tabName);

  if (needInit) {
    safeClearSheetV19_(sh, 6, POI_COLS_V19);
    const title = isLong
      ? '🟢 4H LONG (ЗОНА POI) — ТОЛЬКО ЧИСТАЯ СТРУКТУРА LUXALGO (5 СВИНГОВ HH/HL) + ANTI-CHOP'
      : '🔴 4H SHORT (ЗОНА POI) — ТОЛЬКО ЧИСТАЯ СТРУКТУРА LUXALGO (5 СВИНГОВ LH/LL) + ANTI-CHOP';
    const invCol = isLong ? 'Инвалидация (HL)' : 'Инвалидация (LH)';
    const impCol = isLong ? 'Импульс (HL → HH)' : 'Импульс (LH → LL)';
    const hdr = [
      [title, '', '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка...', '', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Рынок', 'Цена LIVE', 'Зона POI (4H)', 'Откат (%)', impCol, invCol, 'Чистота (Anti-Chop)', '5 свингов 4H (LuxAlgo)', 'Объём 24ч (7 бирж)', 'График Bitunix', 'Время появления']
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

    const widths = [125, 74, 102, 185, 86, 158, 138, 112, 310, 126, 125, 134];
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

function renderPoiTabV19_(ss, tabName, isLong, items, metaText, minEff) {
  const effThresh = (isFinite(Number(minEff)) && Number(minEff) > 0) ? Number(minEff) : 0.35;
  const sh = ensurePoiTabV19_(ss, tabName, isLong);
  if (sh.getFilter()) sh.getFilter().remove();
  sh.getRange('A2').setValue(metaText);

  const prevLast = Math.max(sh.getLastRow(), Math.min(sh.getMaxRows(), 4));
  if (prevLast >= 4) {
    try {
      sh.getRange(4, 1, prevLast - 3, sh.getMaxColumns()).breakApart().clear();
    } catch (e) {
      try {
        const merged = sh.getRange(4, 1, prevLast - 3, sh.getMaxColumns()).getMergedRanges();
        for (let mi = 0; mi < merged.length; mi++) {
          const mr = merged[mi];
          sh.getRange(mr.getRow(), 1, mr.getNumRows(), sh.getMaxColumns()).breakApart();
        }
        sh.getRange(4, 1, prevLast - 3, sh.getMaxColumns()).clear();
      } catch (e2) {}
    }
  }

  if (!items.length) {
    sh.getRange(4, 1, 1, POI_COLS_V19).merge()
      .setValue('Сейчас нет инструментов с чистой 4H структурой (5 свингов / BOS→Пик без запила), находящихся в зоне POI.')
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
    fmtPriceV19_(x.invLvl) + ' (' + Number(x.distInvPct || 0).toFixed(2) + '%)',
    x.eff,
    x.chain,
    fmtVolV19_(x.totalVol24),
    '',
    x.firstSeenStr || ''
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
    rb[7] = (it.eff >= effThresh) ? '#E0F2FE' : '#F1F5F9';
    rf[7] = (it.eff >= effThresh) ? '#0369A1' : '#334155';
    if (it.pathMode === 'PATH_A') rb[8] = '#F1F5F9';
    rf[10] = '#1D4ED8';
    rf[11] = '#334155';
    bgs.push(rb);
    fcs.push(rf);
    links.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + it.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + encodeURIComponent(it.sym)).build()]);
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
  sh.getRange(4, 12, rows.length, 1).setNumberFormat('@').setFontSize(9).setHorizontalAlignment('center');
  sh.setRowHeights(4, rows.length, 34);

  try { sh.getRange(3, 1, rows.length + 1, POI_COLS_V19).createFilter(); } catch (fe) {}
  try {
    const mr = sh.getMaxRows();
    if (mr > needRows + 5) sh.deleteRows(needRows + 6, mr - (needRows + 5));
  } catch (de) {}
}

function run4hPoiScanV19_(ss, forceStyleLive, forceExt, forceKlines) {
  const t0 = Date.now();
  const cfg = readSettingsV19_(ss);
  const bx = fetchBitunixTickersV19_();
  const tickers = bx && Array.isArray(bx.tickers) ? bx.tickers : [];
  if (!tickers.length) {
    Logger.log('run4hPoiScanV19_ fail-closed: Bitunix /tickers returned 0 rows — preserving existing tabs');
    return { aborted: true, error: 'Bitunix /tickers пуст — прежние списки сохранены', longCount: 0, shortCount: 0, scanned: 0, liveCount: 0, listed: 0, delisted: 0, sec: ((Date.now() - t0) / 1000).toFixed(1) };
  }
  const ext = fetchExternalVolsV19_(Boolean(forceExt));
  const extMap = ext.map || {};

  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  const listInfo = bx.freshOpenSet
    ? syncListingDelistingV19_(bx.openSyms, nowStr)
    : { listed: [], delisted: [], changed: false, badge: 'Листинг/делистинг: кэш OPEN (API trading_pairs недоступен)' };
  const flushListingEmailOnce = (function () {
    let sent = false;
    return function () {
      if (sent || !cfg.emailEnabled || !listInfo || !listInfo.changed) return;
      sent = true;
      try { notifyListingDelistingEmailV19_(ss, cfg, listInfo, nowStr); } catch (le) { Logger.log('notifyListingDelistingEmailV19_ err: ' + le); }
    };
  })();

  // Проверяем ВСЕ OPEN USDT-фьючерсы Bitunix (только *USDT: Крипто + TradFi, без USDC и Coin-M, с дедупликацией и фильтром openSet)
  const candidates = [];
  const seenSyms = Object.create(null);
  let btcItem = null;
  tickers.forEach(t => {
    if (!t || !t.sym || seenSyms[t.sym] || (bx.openSet && !bx.openSet[t.sym])) return;
    if (!isUsdtFuturesSymV19_(t.sym)) return;
    const last = Number(t.last);
    if (!(isFinite(last) && last > 0)) return;
    seenSyms[t.sym] = 1;
    const rawQv = Number(t.qv);
    const qv = (isFinite(rawQv) && rawQv > 0) ? rawQv : 0;
    const rawExt = Number(calcExtVolMapV19_(t.sym, t.mkt, last, extMap).sum);
    const extSum = (isFinite(rawExt) && rawExt > 0) ? rawExt : 0;
    const totalVol24 = qv + extSum;
    const obj = { sym: t.sym, mkt: t.mkt, price: last, chgPct: t.chgPct, qv: qv, totalVol24: totalVol24 };
    if (t.sym === 'BTCUSDT') btcItem = obj;
    if (t.sym !== 'BTCUSDT' && (totalVol24 < cfg.minVol24 || qv < cfg.minBitunixVol24)) return;
    candidates.push(obj);
  });

  candidates.sort((a, b) => (b.totalVol24 || 0) - (a.totalVol24 || 0));
  // maxScanPairs === 0 означает «проверять ВСЕ подходящие OPEN пары без лимита»
  const scanList = (cfg.maxScanPairs > 0) ? candidates.slice(0, cfg.maxScanPairs) : candidates.slice();
  if (btcItem && !scanList.some(x => x.sym === 'BTCUSDT')) scanList.unshift(btcItem);

  // Кэш закрытых 4H свечей до закрытия текущей 4H свечи + кэш закрытия дневного бара 00:00 UTC (как в TradingView)
  const nowMs = Date.now();
  const cur4hOpen = Math.floor(nowMs / (240 * 60000)) * (240 * 60000);
  const today00Utc = Math.floor(nowMs / 86400000) * 86400000;
  const cacheKey = 'STR4H_V199U_' + VERSION_V19 + '_' + cur4hOpen + '_' + cfg.swingLen + '_' + Math.round(cfg.minEff * 1000) + '_' + cfg.poiFibMin + '_' + cfg.poiFibMax + '_';
  const utcRefKey = 'UTC_DAY_REF_V19_' + today00Utc + '_';
  let cachedStates = (!forceKlines) ? (cacheGetChunkedV19_(cacheKey) || {}) : {};
  let utcRefMap = cacheGetChunkedV19_(utcRefKey) || {};
  let utcRefUpdated = false;
  let stateDelisted = false;

  // Удаляем делистинговые пары из кэша немедленно (cachedStates + utcRefMap)
  if (bx.openSet) {
    Object.keys(cachedStates).forEach(k => { if (!bx.openSet[k]) { delete cachedStates[k]; stateDelisted = true; } });
    Object.keys(utcRefMap).forEach(k => { if (!bx.openSet[k]) { delete utcRefMap[k]; utcRefUpdated = true; } });
  }

  const toFetch = [];
  const fromCache = [];
  scanList.forEach(item => {
    const cSt = cachedStates[item.sym];
    const hasUtc = Boolean(utcRefMap[item.sym] > 0 || (cSt && (cSt.utcRef > 0 || cSt.utcChecked === 1)));
    if (cSt && hasUtc) {
      fromCache.push(item);
      if (!utcRefMap[item.sym] && cSt.utcRef > 0) {
        utcRefMap[item.sym] = cSt.utcRef;
        utcRefUpdated = true;
      }
    } else {
      toFetch.push(item);
    }
  });

  const fetchRes = fetch4hKlinesWithRetryV19_(toFetch, nowMs, t0, cfg, cachedStates, utcRefMap);
  const fetchedOk = fetchRes.fetchedOk;
  const h4TimedOut = fetchRes.h4TimedOut;
  if (fetchRes.utcRefUpdated) utcRefUpdated = true;

  if (fetchedOk > 0 || stateDelisted) {
    const secLeft4h = Math.max(300, Math.min(14400, Math.ceil((cur4hOpen + 240 * 60000 - Date.now()) / 1000) + 60));
    cachePutChunkedV19_(cacheKey, cachedStates, secLeft4h);
  }
  if (utcRefUpdated && Object.keys(utcRefMap).length > 0) {
    const secLeftDay = Math.max(600, Math.min(21600, Math.ceil((today00Utc + 86400000 - Date.now()) / 1000) + 120));
    cachePutChunkedV19_(utcRefKey, utcRefMap, secLeftDay);
  }

  // Пересчитываем дневное % изменение строго от закрытия дневного бара 00:00 UTC (как в TradingView)
  tickers.forEach(t => {
    if (utcRefMap[t.sym] > 0) {
      t.chgPct = calcUtcDayChgPctV19_(t.last, utcRefMap[t.sym], t.chgPct);
    }
  });
  scanList.forEach(item => {
    if (utcRefMap[item.sym] > 0) {
      item.chgPct = calcUtcDayChgPctV19_(item.price, utcRefMap[item.sym], item.chgPct);
    }
  });
  if (btcItem && utcRefMap['BTCUSDT'] > 0) {
    btcItem.chgPct = calcUtcDayChgPctV19_(btcItem.price, utcRefMap['BTCUSDT'], btcItem.chgPct);
  }

  const liveInfo = writeLiveMarketSheetV19_(ss, tickers, ext, Boolean(forceStyleLive) || listInfo.changed, listInfo);
  if (listInfo.changed) {
    try {
      const mSh = ss.getSheetByName(TAB_MANUAL_V19);
      const lSh = ss.getSheetByName(TAB_LIVE_V19);
      if (mSh && lSh) {
        const symRule = SpreadsheetApp.newDataValidation().requireValueInRange(lSh.getRange(4, 1, Math.max(1, lSh.getLastRow() - 3), 1), true).setAllowInvalid(true).build();
        mSh.getRange('B2').setDataValidation(symRule);
      }
    } catch (ve) {}
  }

  const rawPassed = [];
  let btcRes = { status: 'NO_DATA', reason: 'Нет данных BTCUSDT' };
  let btcCtxText = 'BTC 4H: —';
  let scannedOk = 0;

  scanList.forEach(item => {
    const st = cachedStates[item.sym];
    if (!st) return;
    const res = evaluateLivePoiFromStateV19_(st, item.price, cfg);
    scannedOk++;

    if (item.sym === 'BTCUSDT') {
      btcRes = res;
      if (res.status === 'IN_POI') btcCtxText = 'BTC 4H: ' + res.dir + ' (' + res.poiLabel + ', Eff ' + res.eff + ')';
      else if (res.status === 'STRUCT_WAIT_POI') btcCtxText = 'BTC 4H: ' + res.dir + ' (вне POI, откат ' + res.retracePct + '%)';
      else if (res.status === 'STRUCT_WAIT_BOS') btcCtxText = 'BTC 4H: ' + res.dir + ' (ждём новый BOS)';
      else if (res.status === 'BROKEN') btcCtxText = 'BTC 4H: Слом структуры';
      else btcCtxText = 'BTC 4H: Запил / Нет 5 свингов';
    }

    const volOk = (item.totalVol24 >= cfg.minVol24 && item.qv >= cfg.minBitunixVol24);
    if (volOk && (res.status === 'IN_POI' || res.status === 'STRUCT_WAIT_POI' || res.status === 'STRUCT_WAIT_BOS')) {
      rawPassed.push({ item: item, res: res });
    }
  });

  // Top-Down фильтр 1D: проверяем дневной тренд ТОЛЬКО для ~15–50 пар с чистой 4H структурой (кэш на весь день UTC)
  const d1BiasKey = 'D1_BIAS_V19_' + today00Utc + '_';
  let d1BiasMap = (!forceKlines) ? (cacheGetChunkedV19_(d1BiasKey) || {}) : {};
  let d1Delisted = false;
  if (bx.openSet) {
    Object.keys(d1BiasMap).forEach(k => { if (!bx.openSet[k]) { delete d1BiasMap[k]; d1Delisted = true; } });
  }
  const d1ToFetch = rawPassed.filter(x => !d1BiasMap[x.item.sym]);
  let d1Fetched = 0;
  let d1TimedOut = false;
  const d1BatchSize = 25;
  for (let i = 0; i < d1ToFetch.length; i += d1BatchSize) {
    if (Date.now() - t0 > 240000) { d1TimedOut = true; break; }
    const chunk = d1ToFetch.slice(i, i + d1BatchSize);
    const reqs = chunk.map(x => ({
      url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(x.item.sym) + '&interval=1d&limit=120',
      method: 'get',
      muteHttpExceptions: true
    }));
    let resps = [];
    try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { Logger.log('1D batch fetchAll err: ' + e); continue; }
    for (let j = 0; j < resps.length; j++) {
      const r = resps[j];
      if (!r || r.getResponseCode() !== 200) continue;
      const item = chunk[j].item;
      try {
        const d1Bars = parseClosedBarsV19_(r.getContentText(), 1440, nowMs);
        d1BiasMap[item.sym] = analyze1dBiasForScanV19_(d1Bars, item.price);
        d1Fetched++;
      } catch (pe) { Logger.log('1D parse err ' + item.sym + ': ' + pe); }
    }
    if (i + d1BatchSize < d1ToFetch.length) Utilities.sleep(100);
  }
  if (d1Fetched > 0 || d1Delisted) {
    const secLeftDayD1 = Math.max(600, Math.min(21600, Math.ceil((today00Utc + 86400000 - Date.now()) / 1000) + 120));
    cachePutChunkedV19_(d1BiasKey, d1BiasMap, secLeftDayD1);
  }
  const d1MissingCount = rawPassed.filter(x => !d1BiasMap[x.item.sym]).length;

  const longPoi = [];
  const shortPoi = [];
  const waitPoiItems = [];
  const waitBosItems = [];
  let longWaitPoi = 0, longWaitBos = 0, longCounter1d = 0, longApproach38 = 0, longZl2c = 0, longC5 = 0;
  let shortWaitPoi = 0, shortWaitBos = 0, shortCounter1d = 0, shortApproach38 = 0, shortZl2c = 0, shortC5 = 0;

  rawPassed.forEach(entry => {
    const item = entry.item;
    const res = entry.res;
    if (!d1BiasMap[item.sym]) return;
    const d1Info = resolveD1BiasForPriceV19_(d1BiasMap[item.sym], item.price);
    if (isCounterTrend1dV19_(res.dir, d1Info)) {
      if (res.dir === 'LONG') longCounter1d++;
      else if (res.dir === 'SHORT') shortCounter1d++;
      return;
    }
    if (res.status === 'IN_POI') {
      const rowObj = Object.assign({}, res, { sym: item.sym, mkt: item.mkt, price: item.price, chgPct: item.chgPct, totalVol24: item.totalVol24 });
      if (res.dir === 'LONG') {
        longPoi.push(rowObj);
        if (res.pathMode === 'PATH_A') longZl2c++; else longC5++;
      } else if (res.dir === 'SHORT') {
        shortPoi.push(rowObj);
        if (res.pathMode === 'PATH_A') shortZl2c++; else shortC5++;
      }
    } else if (res.status === 'STRUCT_WAIT_POI') {
      if (res.dir === 'LONG') {
        longWaitPoi++;
        if (res.isEarlyApproach38) longApproach38++;
      } else if (res.dir === 'SHORT') {
        shortWaitPoi++;
        if (res.isEarlyApproach38) shortApproach38++;
      }
      waitPoiItems.push({
        sym: item.sym, dir: res.dir, price: item.price, retrace: res.retracePct,
        inv: res.invLvl ? (fmtPriceV19_(res.invLvl) + ' (' + Number(res.distInvPct || 0).toFixed(2) + '%)') : '',
        eff: res.eff || 0, totalVol24: item.totalVol24
      });
    } else if (res.status === 'STRUCT_WAIT_BOS') {
      if (res.dir === 'LONG') longWaitBos++;
      else if (res.dir === 'SHORT') shortWaitBos++;
      waitBosItems.push({
        sym: item.sym, dir: res.dir, price: item.price, retrace: null,
        inv: res.invLvl ? (fmtPriceV19_(res.invLvl) + ' (' + Number(res.distInvPct || 0).toFixed(2) + '%)') : '',
        eff: res.eff || 0, totalVol24: item.totalVol24
      });
    }
  });

  const sorter = (a, b) => ((b.poiCount || 0) - (a.poiCount || 0)) || ((b.eff || 0) - (a.eff || 0)) || ((b.totalVol24 || 0) - (a.totalVol24 || 0));
  longPoi.sort(sorter);
  shortPoi.sort(sorter);
  if (scannedOk === 0 && liveInfo.count > 0) {
    flushListingEmailOnce();
    const abortSec = ((Date.now() - t0) / 1000).toFixed(1);
    Logger.log('run4hPoiScanV19_ fail-closed: 0/' + liveInfo.count + ' 4H klines fetched — preserving existing tabs');
    return { aborted: true, error: 'Bitunix /kline недоступен (0/' + liveInfo.count + ') — прежние списки сохранены', longCount: 0, shortCount: 0, scanned: 0, liveCount: liveInfo.count, listed: listInfo.listed.length, delisted: listInfo.delisted.length, sec: abortSec };
  }
  const partialH4 = Boolean(h4TimedOut || (scanList.length > 0 && scannedOk < Math.ceil(scanList.length * 0.90)));
  const partialD1 = Boolean((d1TimedOut && d1MissingCount > 0) || (rawPassed.length > 0 && d1MissingCount > Math.max(1, Math.floor(rawPassed.length * 0.10))));
  if (partialH4 || partialD1) {
    flushListingEmailOnce();
    const abortSec = ((Date.now() - t0) / 1000).toFixed(1);
    const why = partialH4 ? ('Частичный 4H скан (' + scannedOk + '/' + scanList.length + ') — кэш догрузится на след. запуске') : ('Частичный 1D фильтр (недогружено ' + d1MissingCount + ') — кэш сохранён');
    Logger.log('run4hPoiScanV19_ fail-closed: ' + why + ' — preserving existing POI tabs');
    return { aborted: true, partial: true, error: why + ' — прежние списки сохранены', longCount: 0, shortCount: 0, scanned: scannedOk, liveCount: liveInfo.count, listed: listInfo.listed.length, delisted: listInfo.delisted.length, sec: abortSec };
  }
  const pipeSorter = (a, b) => ((b.eff || 0) - (a.eff || 0)) || ((b.totalVol24 || 0) - (a.totalVol24 || 0));
  waitPoiItems.sort(pipeSorter);
  waitBosItems.sort(pipeSorter);
  saveSidebarPipelineV19_(waitPoiItems, waitBosItems);

  // Полная Top-Down SMC связка BTC (1W → 1D → 4H → 1H → 15m, всего 5 запросов Bitunix)
  let btcMtf = null;
  if (btcItem) {
    try { btcMtf = fetchBtcMtfChainV19_(btcItem.price, cfg); } catch (be) { Logger.log('fetchBtcMtfChainV19_ err: ' + be); }
  }
  if (btcMtf && btcMtf.shortCtx) {
    btcCtxText = btcMtf.shortCtx;
    try { CacheService.getScriptCache().put('BTC_MTF_SHORT_CTX_V19', btcCtxText, 3600); } catch (ce) {}
    try { PropertiesService.getScriptProperties().setProperty('BTC_MTF_SHORT_CTX_V19', btcCtxText); } catch (pe) {}
  }

  if (Date.now() - t0 > 290000) {
    flushListingEmailOnce();
    const abortSec = ((Date.now() - t0) / 1000).toFixed(1);
    Logger.log('run4hPoiScanV19_ fail-closed: timeout guard before sheet render (' + abortSec + 's)');
    return { aborted: true, partial: true, error: 'Таймаут-защита перед записью листов (' + abortSec + 'с) — кэш сохранён', longCount: 0, shortCount: 0, scanned: scannedOk, liveCount: liveInfo.count, listed: listInfo.listed.length, delisted: listInfo.delisted.length, sec: abortSec };
  }

  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const metaCommon = ' | ' + btcCtxText + ' | Проверено 4H: ' + scannedOk + ' из ' + liveInfo.count + ' OPEN (API:' + fetchedOk + '/кэш:' + fromCache.length + ')' +
    ' | Фильтр 1D: ВКЛ | Lux=' + cfg.swingLen + ', Anti-Chop≥' + cfg.minEff + ', Fib ' + cfg.poiFibMin + '–' + cfg.poiFibMax + '% (+OB/FVG 45–92%) | ' + nowStr + ' (' + sec + 'с)';

  const activePoiMap = readActivePoiSeenMapV19_(ss);
  const newHistoryRecs = assignFirstSeenAndCollectHistoryV19_(activePoiMap, longPoi, shortPoi, nowStr, tz);

  try {
    const longPathSuffix = longPoi.length ? (' · BOS→Пик: ' + longZl2c + ' · 5 свингов: ' + longC5) : '';
    const shortPathSuffix = shortPoi.length ? (' · BOS→Пик: ' + shortZl2c + ' · 5 свингов: ' + shortC5) : '';
    appendAndRenderHistoryV19_(ss, newHistoryRecs, nowStr, { deferRender: (Date.now() - t0) > 260000 });
    renderBtcTabV19_(ss, btcItem, btcRes, btcMtf, cfg, nowStr, sec);
    renderPoiTabV19_(ss, TAB_LONG_POI_V19, true, longPoi, 'Найдено LONG в POI: ' + longPoi.length + ' (ждут POI ' + longWaitPoi + ' · подход 38–50%: ' + longApproach38 + ' · ждут BOS ' + longWaitBos + ' · отсеяно против 1D: ' + longCounter1d + longPathSuffix + ')' + metaCommon, cfg.minEff);
    renderPoiTabV19_(ss, TAB_SHORT_POI_V19, false, shortPoi, 'Найдено SHORT в POI: ' + shortPoi.length + ' (ждут POI ' + shortWaitPoi + ' · подход 38–50%: ' + shortApproach38 + ' · ждут BOS ' + shortWaitBos + ' · отсеяно против 1D: ' + shortCounter1d + shortPathSuffix + ')' + metaCommon, cfg.minEff);

    if (cfg.emailEnabled) {
      notifyNewPoiEmailV19_(ss, cfg, longPoi, shortPoi, nowStr, btcCtxText);
    }
  } finally {
    flushListingEmailOnce();
  }

  return { longCount: longPoi.length, shortCount: shortPoi.length, scanned: scannedOk, liveCount: liveInfo.count, listed: listInfo.listed.length, delisted: listInfo.delisted.length, sec: sec };
}

/**
 * Загружает 4H-свечи батчами с 1-кратным безопасным ретраем транзиентных сбоев
 * (исключения UrlFetchApp.fetchAll и HTTP != 200). Ошибки парсинга (parse4hClosedBarsV19_)
 * не ретраятся. Защищено лимитом времени: ретрай запускается только если
 * !h4TimedOut и (Date.now() - t0 < 180000), с меньшим батчем (10) и паузой 400/300 мс.
 */
function fetch4hKlinesWithRetryV19_(toFetch, nowMs, t0, cfg, cachedStates, utcRefMap) {
  let fetchedOk = 0;
  let retriedOk = 0;
  let utcRefUpdated = false;
  let h4TimedOut = false;

  const processResponse = (item, resp) => {
    try {
      const bars = parse4hClosedBarsV19_(resp.getContentText(), nowMs);
      const st = extract4hStructureStateV19_(bars, cfg);
      const utcRef = extractUtcDayRefFromBarsV19_(bars, nowMs);
      if (utcRef > 0) {
        utcRefMap[item.sym] = utcRef;
        utcRefUpdated = true;
      }
      if (item.sym !== 'BTCUSDT' && st.st !== 'ACTIVE' && st.st !== 'WAIT_BOS') {
        const slim = { st: st.st, utcChecked: 1 };
        if (st.reason) slim.reason = st.reason;
        if (st.chain) slim.chain = st.chain;
        if (utcRef > 0) slim.utcRef = utcRef;
        cachedStates[item.sym] = slim;
      } else {
        if (utcRef > 0) st.utcRef = utcRef;
        st.utcChecked = 1;
        cachedStates[item.sym] = st;
      }
      return true;
    } catch (pe) {
      Logger.log('4H parse err ' + item.sym + ': ' + pe);
      return false;
    }
  };

  const makeReqs = (chunk) => chunk.map(c => ({
    url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(c.sym) + '&interval=4h&limit=200',
    method: 'get',
    muteHttpExceptions: true
  }));

  const retryItems = [];
  const retrySeen = {};
  const queueRetry = (item) => {
    if (!item || !item.sym || retrySeen[item.sym]) return;
    retrySeen[item.sym] = true;
    retryItems.push(item);
  };

  const batchSize = 25;
  for (let i = 0; i < toFetch.length; i += batchSize) {
    if (Date.now() - t0 > 220000) { h4TimedOut = true; break; }
    const chunk = toFetch.slice(i, i + batchSize);
    const reqs = makeReqs(chunk);

    let resps = [];
    try {
      resps = UrlFetchApp.fetchAll(reqs);
    } catch (e) {
      Logger.log('4H batch fetchAll err: ' + e);
      for (let k = 0; k < chunk.length; k++) queueRetry(chunk[k]);
      continue;
    }

    for (let j = 0; j < chunk.length; j++) {
      const r = resps && resps[j];
      if (!r || r.getResponseCode() !== 200) {
        queueRetry(chunk[j]);
        continue;
      }
      if (processResponse(chunk[j], r)) fetchedOk++;
    }
    if (i + batchSize < toFetch.length) Utilities.sleep(120);
  }

  // 1-кратный ретрай только для транзиентно упавших 4H-запросов при наличии запаса времени (< 180с)
  if (!h4TimedOut && retryItems.length > 0 && (Date.now() - t0 < 210000)) {
    Utilities.sleep(400);
    const retryBatchSize = 10;
    for (let i = 0; i < retryItems.length; i += retryBatchSize) {
      if (Date.now() - t0 > 210000) break;
      const chunk = retryItems.slice(i, i + retryBatchSize);
      const reqs = makeReqs(chunk);
      let resps = [];
      try {
        resps = UrlFetchApp.fetchAll(reqs);
      } catch (e) {
        Logger.log('4H retry fetchAll err: ' + e);
        continue;
      }
      for (let j = 0; j < chunk.length; j++) {
        const r = resps && resps[j];
        if (!r || r.getResponseCode() !== 200) continue;
        if (processResponse(chunk[j], r)) {
          fetchedOk++;
          retriedOk++;
        }
      }
      if (i + retryBatchSize < retryItems.length) Utilities.sleep(300);
    }
    Logger.log('4H retry: recovered ' + retriedOk + '/' + retryItems.length);
  }

  return {
    fetchedOk,
    retriedOk,
    retryAttempted: retryItems.length,
    utcRefUpdated,
    h4TimedOut
  };
}

function buildPoiEmailPayloadV19_(fresh, nowStr, btcCtxText, sheetUrl) {
  if (!fresh || !fresh.length) return null;
  const subj = '🧭 4H POI (' + fresh.length + '): ' + fresh.slice(0, 4).map(x => (x.dir === 'LONG' ? '🟢' : '🔴') + x.sym).join(', ') + (fresh.length > 4 ? ' +' + (fresh.length - 4) : '');
  const lines = fresh.map(x =>
    (x.dir === 'LONG' ? '🟢 LONG ' : '🔴 SHORT ') + x.sym + ' | Цена: ' + fmtPriceV19_(x.price) +
    ' | POI: ' + x.poiLabel + ' | Инвалидация: ' + fmtPriceV19_(x.invLvl) + ' (' + Number(x.distInvPct || 0).toFixed(2) + '%)' +
    ' | Чистота: ' + x.eff + ' | Объём 24ч: ' + fmtVolV19_(x.totalVol24) +
    ' | https://www.bitunix.com/contract-trade/' + encodeURIComponent(x.sym)
  );
  const body = 'Новые инструменты на листах 4H LONG/SHORT POI (' + nowStr + ')\n' + btcCtxText + '\n\n' + lines.join('\n') + '\n\nТаблица: ' + (sheetUrl || '');
  return { subject: subj, body: body };
}

function buildListingEmailPayloadV19_(listInfo, nowStr, sheetUrl) {
  if (!listInfo || !listInfo.changed) return null;
  const listed = listInfo.listed || [];
  const delisted = listInfo.delisted || [];
  if (!listed.length && !delisted.length) return null;
  const subjParts = [];
  if (listed.length) subjParts.push('🆕 Листинг +' + listed.length + ' (' + listed.slice(0, 3).join(', ') + (listed.length > 3 ? '…' : '') + ')');
  if (delisted.length) subjParts.push('🚫 Делистинг -' + delisted.length + ' (' + delisted.slice(0, 3).join(', ') + (delisted.length > 3 ? '…' : '') + ')');
  const subj = '🔔 Bitunix OPEN USDT: ' + subjParts.join(' · ');
  const sections = ['Изменения списка OPEN *USDT фьючерсов Bitunix (' + nowStr + ')'];
  if (listed.length) {
    sections.push('🆕 НОВЫЙ ЛИСТИНГ (' + listed.length + '):\n' + listed.map(s => '• ' + s + ' — https://www.bitunix.com/contract-trade/' + encodeURIComponent(s)).join('\n'));
  }
  if (delisted.length) {
    sections.push('🚫 ДЕЛИСТИНГ / ЗАКРЫТИЕ (' + delisted.length + '):\n' + delisted.map(s => '• ' + s).join('\n'));
  }
  sections.push('Таблица: ' + (sheetUrl || ''));
  return { subject: subj, body: sections.join('\n\n') };
}

function notifyNewPoiEmailV19_(ss, cfg, longPoi, shortPoi, nowStr, btcCtxText) {
  try {
    const validCustom = (cfg && cfg.emailTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(cfg.emailTo).trim())) ? String(cfg.emailTo).trim() : '';
    const owner = (ss && typeof ss.getOwner === 'function') ? ss.getOwner() : null;
    const recipient = validCustom || Session.getEffectiveUser().getEmail() || (owner ? owner.getEmail() : '');
    if (!recipient) return;

    const props = PropertiesService.getScriptProperties();
    const today = nowStr.slice(0, 10);
    const propKey = 'POI_SENT_V19_' + today;
    let sent = {};
    try { sent = JSON.parse(props.getProperty(propKey) || '{}'); } catch (e) {}

    const fresh = [];
    const newKeys = [];
    const seen = {};
    longPoi.concat(shortPoi).forEach(x => {
      const k = x.dir + '|' + x.sym + '|' + fmtPriceV19_(x.invLvl);
      if (!sent[k] && !seen[k]) {
        seen[k] = 1;
        fresh.push(x);
        newKeys.push(k);
      }
    });
    const payload = buildPoiEmailPayloadV19_(fresh, nowStr, btcCtxText, ss.getUrl());
    if (!payload) return;
    if (MailApp.getRemainingDailyQuota() <= 0) return;

    MailApp.sendEmail({ to: recipient, subject: payload.subject, body: payload.body });

    // Сохраняем ключи дедупликации только ПОСЛЕ успешной отправки письма (лимит 150 записей < 9 КБ)
    newKeys.forEach(k => { sent[k] = 1; });
    const allKeys = Object.keys(sent);
    if (allKeys.length > 150) {
      const trimmed = {};
      allKeys.slice(-150).forEach(k => { trimmed[k] = 1; });
      sent = trimmed;
    }
    props.setProperty(propKey, JSON.stringify(sent));
    Object.keys(props.getProperties()).forEach(pk => {
      if (pk.indexOf('POI_SENT_V19_') === 0 && pk !== propKey) props.deleteProperty(pk);
    });
  } catch (e) {
    Logger.log('notifyNewPoiEmailV19_ err: ' + e);
  }
}

function notifyListingDelistingEmailV19_(ss, cfg, listInfo, nowStr) {
  try {
    const payload = buildListingEmailPayloadV19_(listInfo, nowStr, ss.getUrl());
    if (!payload) return;
    const validCustom = (cfg && cfg.emailTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(cfg.emailTo).trim())) ? String(cfg.emailTo).trim() : '';
    const owner = (ss && typeof ss.getOwner === 'function') ? ss.getOwner() : null;
    const recipient = validCustom || Session.getEffectiveUser().getEmail() || (owner ? owner.getEmail() : '');
    if (!recipient || MailApp.getRemainingDailyQuota() <= 0) return;

    const props = PropertiesService.getScriptProperties();
    const rawSig = 'L:' + (listInfo.listed || []).slice().sort().join(',') + '|D:' + (listInfo.delisted || []).slice().sort().join(',');
    const digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, rawSig);
    const sig = digestBytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
    if (props.getProperty('LAST_LIST_EMAIL_SIG_V19') === sig) return;

    MailApp.sendEmail({ to: recipient, subject: payload.subject, body: payload.body });
    props.setProperty('LAST_LIST_EMAIL_SIG_V19', sig);
  } catch (e) {
    Logger.log('notifyListingDelistingEmailV19_ err: ' + e);
  }
}


// ===================== ВКЛАДКА «🎯 ПРОВЕРКА ВХОДА» (РУЧНАЯ ПРОВЕРКА 4H LUXALGO + POI) =====================
function getOpenSetFailClosedV19_() {
  let openSet = cacheGetChunkedV19_('BITUNIX_OPEN_USDT_V19_');
  if (openSet && Object.keys(openSet).length >= 100) return openSet;
  try {
    const bxFresh = fetchBitunixTickersV19_();
    if (bxFresh && bxFresh.openSet) return bxFresh.openSet;
  } catch (oe) {}
  return loadFallbackOpenSetV19_();
}

function getOpenSetFastV19_() {
  const cached = cacheGetChunkedV19_('BITUNIX_OPEN_USDT_V19_');
  if (cached && Object.keys(cached).length >= 100) return cached;
  const fallback = loadFallbackOpenSetV19_();
  if (fallback && Object.keys(fallback).length >= 100) {
    // S4-05: кэшируем fallback из PropertiesService максимум на 90с (не на 1800с)
    cachePutChunkedV19_('BITUNIX_OPEN_USDT_V19_', fallback, 90);
    return fallback;
  }
  return getOpenSetFailClosedV19_();
}

function getBtcCtxFastV19_() {
  try {
    const c = CacheService.getScriptCache().get('BTC_MTF_SHORT_CTX_V19');
    if (c) return c;
  } catch (e) {}
  try {
    const p = PropertiesService.getScriptProperties().getProperty('BTC_MTF_SHORT_CTX_V19');
    if (p) {
      try { CacheService.getScriptCache().put('BTC_MTF_SHORT_CTX_V19', p, 3600); } catch (ce) {}
      return p;
    }
  } catch (e2) {}
  return '';
}

function getCachedVol7FastV19_(sym) {
  try {
    const volMap = cacheGetChunkedV19_('VOL7_MAP_V19_');
    if (volMap && volMap[sym] > 0) return Number(volMap[sym]);
  } catch (e) {}
  return 0;
}

function buildManualMtfCacheKeyV19_(sym, nowMs, cfg) {
  const cur15mOpen = Math.floor((nowMs || Date.now()) / 900000) * 900000;
  const sw = (cfg && cfg.swingLen) || 5;
  const ef = Math.round(((cfg && cfg.minEff) || 0.35) * 1000);
  const f1 = (cfg && cfg.poiFibMin) || 50;
  const f2 = (cfg && cfg.poiFibMax) || 88;
  return 'MAN_MTF_V19L_' + String(sym || '').toUpperCase() + '_' + cur15mOpen + '_' + sw + '_' + ef + '_' + f1 + '_' + f2;
}

function canReuseManualMtfCacheV19_(cached, livePrice) {
  const lp = Number(livePrice);
  if (!cached || !cached.h4State || !cached.mtf || !(isFinite(lp) && lp > 0)) return false;
  const cp = Number(cached.cachedPrice || 0);
  if (!(isFinite(cp) && cp > 0) || Math.abs(lp - cp) / cp >= 0.008) return false;
  const liqCrossed = (lq) => {
    if (!lq) return false;
    if (lq.nearestBsl && Number(lq.nearestBsl.lvl) > 0 && lp >= Number(lq.nearestBsl.lvl)) return true;
    if (lq.nearestSsl && Number(lq.nearestSsl.lvl) > 0 && lp <= Number(lq.nearestSsl.lvl)) return true;
    if (lq.swept && lq.sweep && lq.sweep.sweepExt != null && lq.sweep.sweepExt !== '') {
      const ext = Number(lq.sweep.sweepExt);
      if (isFinite(ext) && ext > 0) {
        if (lq.sweep.side === 'BSL' && lp > ext) return true;
        if (lq.sweep.side === 'SSL' && lp < ext) return true;
      }
    }
    return false;
  };
  if (liqCrossed(cached.mtf.liq1d) || liqCrossed(cached.mtf.liq4h)) return false;
  return true;
}

/**
 * S4-04: Пересчитывает distPct пулов ликвидности 1D/4H и retracePct/rangePosPct/isRange строк MTF по актуальной livePrice
 * без мутации исходного cachedSnap.
 */
function recomputeMtfForLivePriceV19_(mtf, livePrice) {
  const lp = Number(livePrice);
  if (!mtf || typeof mtf !== 'object' || !(isFinite(lp) && lp > 0)) return mtf;
  const updateLiq = (liq) => {
    if (!liq || typeof liq !== 'object') return liq;
    const copy = Object.assign({}, liq);
    const isSweepAlive = (sw) => {
      if (!sw || !isFinite(Number(sw.sweepExt))) return Boolean(sw);
      const ext = Number(sw.sweepExt);
      if (sw.side === 'BSL' && lp > ext) return false;
      if (sw.side === 'SSL' && lp < ext) return false;
      return true;
    };
    if (Array.isArray(liq.topSweeps) && liq.topSweeps.length) {
      const aliveSweeps = liq.topSweeps.filter(isSweepAlive);
      copy.topSweeps = aliveSweeps;
      copy.sweep = aliveSweeps.length ? aliveSweeps[0] : null;
      copy.swept = Boolean(copy.sweep);
    } else if (copy.swept && copy.sweep && !isSweepAlive(copy.sweep)) {
      copy.swept = false;
      copy.sweep = null;
    }
    if (Array.isArray(liq.topBsl) && liq.topBsl.length) {
      const validBsl = liq.topBsl.filter(p => p && isFinite(Number(p.lvl)) && Number(p.lvl) >= lp);
      const droppedBsl = liq.topBsl.length - validBsl.length;
      copy.topBsl = validBsl.map(p => Object.assign({}, p, { distPct: Number((((Number(p.lvl) - lp) / lp) * 100).toFixed(2)) }));
      copy.nearestBsl = copy.topBsl.length ? copy.topBsl[0] : null;
      if (isFinite(Number(liq.untouchedBslCount))) copy.untouchedBslCount = Math.max(copy.topBsl.length, Number(liq.untouchedBslCount) - droppedBsl);
    } else if (liq.nearestBsl && isFinite(Number(liq.nearestBsl.lvl)) && Number(liq.nearestBsl.lvl) > 0) {
      const bLvl = Number(liq.nearestBsl.lvl);
      copy.nearestBsl = (bLvl >= lp) ? Object.assign({}, liq.nearestBsl, {
        distPct: Number((((bLvl - lp) / lp) * 100).toFixed(2))
      }) : null;
    }
    if (Array.isArray(liq.topSsl) && liq.topSsl.length) {
      const validSsl = liq.topSsl.filter(p => p && isFinite(Number(p.lvl)) && Number(p.lvl) <= lp);
      const droppedSsl = liq.topSsl.length - validSsl.length;
      copy.topSsl = validSsl.map(p => Object.assign({}, p, { distPct: Number((((lp - Number(p.lvl)) / lp) * 100).toFixed(2)) }));
      copy.nearestSsl = copy.topSsl.length ? copy.topSsl[0] : null;
      if (isFinite(Number(liq.untouchedSslCount))) copy.untouchedSslCount = Math.max(copy.topSsl.length, Number(liq.untouchedSslCount) - droppedSsl);
    } else if (liq.nearestSsl && isFinite(Number(liq.nearestSsl.lvl)) && Number(liq.nearestSsl.lvl) > 0) {
      const sLvl = Number(liq.nearestSsl.lvl);
      copy.nearestSsl = (sLvl <= lp) ? Object.assign({}, liq.nearestSsl, {
        distPct: Number((((lp - sLvl) / lp) * 100).toFixed(2))
      }) : null;
    }
    return copy;
  };
  const updateRow = (r) => {
    if (!r || typeof r !== 'object') return r;
    const rc = Object.assign({}, r);
    const boxLo = (rc.boxLo != null) ? Number(rc.boxLo) : NaN;
    const boxHi = (rc.boxHi != null) ? Number(rc.boxHi) : NaN;
    const hasBox = isFinite(boxLo) && isFinite(boxHi) && boxHi > boxLo;
    if (hasBox) {
      rc.rangePosPct = Math.max(0, Math.min(100, Math.round(((lp - boxLo) / (boxHi - boxLo)) * 100)));
      const canToggleRange = (rc.rangeCondMet !== undefined) ? Boolean(rc.rangeCondMet) : (rc.isRange && rc.rangeScore >= 3);
      if (canToggleRange && rc.atr > 0) {
        const inBox = (lp >= boxLo - 0.3 * rc.atr && lp <= boxHi + 0.3 * rc.atr);
        if (rc.isRange !== inBox) {
          rc.isRange = inBox;
          if (rc.biasDir === 'LONG' || rc.biasDir === 'SHORT') {
            rc.dir = inBox ? 'RANGE' : rc.biasDir;
          }
          if (typeof rc.subStatus === 'string' && rc.subStatus !== '—') {
            if (inBox) {
              rc.subStatus = rc.subStatus.replace(/, (по тренду|коррекция)\)$/, ', внутри боковика)');
            } else {
              const syncWord = (rc.subDir === rc.biasDir) ? 'по тренду' : 'коррекция';
              rc.subStatus = rc.subStatus.replace(/, внутри боковика\)$/, ', ' + syncWord + ')');
            }
          }
        }
      }
    }
    const pickBestFvg = (fvgList, impLow, impHigh, impRange, fibMin, fibMax, biasDir) => {
      if (!fvgList || !fvgList.length) return null;
      if (!(isFinite(impRange) && impRange > 0)) return fvgList[fvgList.length - 1];
      const targetRet = (fibMin + fibMax) / 2;
      let best = null;
      let bestScore = Infinity;
      for (let fi = 0; fi < fvgList.length; fi++) {
        const f = fvgList[fi];
        const fMid = (f.lo + f.hi) / 2;
        const fRet = (biasDir === 'LONG') ? (((impHigh - fMid) / impRange) * 100) : (((fMid - impLow) / impRange) * 100);
        const inZone = (fRet >= 45 && fRet <= 92);
        const score = (inZone ? 0 : 1000) + Math.abs(fRet - targetRet);
        if (score < bestScore) { bestScore = score; best = f; }
      }
      return best;
    };
    const atr = Number(rc.atr || 0);
    const baseObLo = (rc.rawObLo !== undefined) ? rc.rawObLo : rc.obLo;
    const baseObHi = (rc.rawObHi !== undefined) ? rc.rawObHi : rc.obHi;
    if (baseObLo !== undefined || baseObHi !== undefined) {
      const nLo = (baseObLo != null && baseObLo !== '') ? Number(baseObLo) : NaN;
      const nHi = (baseObHi != null && baseObHi !== '') ? Number(baseObHi) : NaN;
      rc.rawObLo = (isFinite(nLo) && nLo > 0) ? nLo : null;
      rc.rawObHi = (isFinite(nHi) && nHi > 0) ? nHi : null;
    }
    const hasBaseOb = (rc.rawObLo != null && rc.rawObHi != null);
    const obBrokenLive = hasBaseOb && (rc.biasDir === 'LONG' ? lp < rc.rawObLo : (rc.biasDir === 'SHORT' && lp > rc.rawObHi));
    if (hasBaseOb && !obBrokenLive) {
      rc.obLo = rc.rawObLo; rc.obHi = rc.rawObHi;
      rc.obStr = fmtPriceV19_(rc.obLo) + ' – ' + fmtPriceV19_(rc.obHi);
    } else if (hasBaseOb || obBrokenLive) {
      rc.obLo = null; rc.obHi = null; rc.obStr = 'Нет';
    }
    if (rc.isRange && hasBox) {
      rc.retracePct = rc.rangePosPct;
      rc.zone = (rc.rangePosPct >= 75) ? 'Верх боковика (RH)' : (rc.rangePosPct <= 25 ? 'Низ боковика (RL)' : 'Середина боковика (EQ)');
      rc.rangeStr = '[' + fmtPriceV19_(boxLo) + ' – ' + fmtPriceV19_(boxHi) + '] · EQ ' + fmtPriceV19_((boxLo + boxHi) / 2);
      rc.inOte = false; rc.hitOb = false; rc.hitFvg = false; rc.inPoi = false;
      rc.status = 'RANGE';
      if (Array.isArray(rc.fvgs)) {
        const liveFvgsRng = rc.fvgs.filter(f => f && (rc.biasDir === 'LONG' ? lp > f.lo : lp < f.hi));
        const impLow = (rc.strongLvl != null && rc.weakLvl != null) ? Math.min(Number(rc.strongLvl), Number(rc.weakLvl)) : 0;
        const impHigh = (rc.strongLvl != null && rc.weakLvl != null) ? Math.max(Number(rc.strongLvl), Number(rc.weakLvl)) : 0;
        const bestFvg = pickBestFvg(liveFvgsRng, impLow, impHigh, impHigh - impLow, rc.fibMin || 50, rc.fibMax || 88, rc.biasDir);
        rc.fvgLo = bestFvg ? bestFvg.lo : null;
        rc.fvgHi = bestFvg ? bestFvg.hi : null;
        rc.fvgStr = bestFvg ? (fmtPriceV19_(bestFvg.lo) + ' – ' + fmtPriceV19_(bestFvg.hi)) : 'Нет';
      }
    } else if (rc.strongLvl != null && rc.weakLvl != null && (rc.biasDir === 'LONG' || rc.biasDir === 'SHORT')) {
      rc.rangeStr = fmtPriceV19_(rc.strongLvl) + ' → ' + fmtPriceV19_(rc.weakLvl);
      const impLow = Math.min(Number(rc.strongLvl), Number(rc.weakLvl));
      const impHigh = Math.max(Number(rc.strongLvl), Number(rc.weakLvl));
      const impRange = impHigh - impLow;
      if (isFinite(impRange) && impRange > 0) {
        const rawRetracePct = (rc.biasDir === 'LONG') ? (((impHigh - lp) / impRange) * 100) : (((lp - impLow) / impRange) * 100);
        rc.retracePct = Math.round(rawRetracePct);
        rc.zone = (rc.biasDir === 'LONG') ? (rawRetracePct >= 50 ? 'Discount' : 'Premium') : (rawRetracePct >= 50 ? 'Premium' : 'Discount');
        const fibMin = rc.fibMin || 50;
        const fibMax = rc.fibMax || 88;
        const notInvalidated = (rc.biasDir === 'LONG' ? lp > Number(rc.strongLvl) : lp < Number(rc.strongLvl));
        rc.inOte = Boolean(notInvalidated && lp > impLow && lp < impHigh && rawRetracePct >= fibMin && rawRetracePct <= fibMax);
        rc.hitOb = (rc.obLo != null && rc.obHi != null) ? Boolean(notInvalidated && lp >= rc.obLo - 0.15 * atr && lp <= rc.obHi + 0.15 * atr) : false;
        let hitFvg = false;
        let matchedFvg = null;
        const fvgList = Array.isArray(rc.fvgs) ? rc.fvgs.filter(f => f && (rc.biasDir === 'LONG' ? lp > f.lo : lp < f.hi)) : [];
        if (notInvalidated) {
          for (let fi = 0; fi < fvgList.length; fi++) {
            if (lp >= fvgList[fi].lo - 0.10 * atr && lp <= fvgList[fi].hi + 0.10 * atr) { hitFvg = true; matchedFvg = fvgList[fi]; break; }
          }
        }
        rc.hitFvg = hitFvg;
        if (Array.isArray(rc.fvgs)) {
          const dispFvg = matchedFvg || pickBestFvg(fvgList, impLow, impHigh, impRange, fibMin, fibMax, rc.biasDir);
          rc.fvgLo = dispFvg ? dispFvg.lo : null;
          rc.fvgHi = dispFvg ? dispFvg.hi : null;
          rc.fvgStr = dispFvg ? (fmtPriceV19_(dispFvg.lo) + ' – ' + fmtPriceV19_(dispFvg.hi)) : 'Нет';
        }
        rc.inPoi = Boolean(notInvalidated && (rc.inOte || (rawRetracePct >= 45 && rawRetracePct <= 92 && (rc.hitOb || rc.hitFvg))));
        rc.status = rc.inPoi ? 'IN_POI' : 'OK';
      }
    }
    const freshMax = (rc.freshBosMaxBars != null) ? Number(rc.freshBosMaxBars) : 2;
    const freshHeld = (rc.lastEventLvl == null) || (rc.biasDir === 'LONG' ? lp >= Number(rc.lastEventLvl) - 0.25 * Number(rc.atr || 0) : lp <= Number(rc.lastEventLvl) + 0.25 * Number(rc.atr || 0));
    const freshOk = Boolean(!rc.isRange && rc.lastEvent === 'BOS' && rc.barsSinceEvent != null && rc.barsSinceEvent <= freshMax && freshHeld);
    rc.isFreshBos = freshOk;
    rc.freshBosDir = freshOk ? rc.biasDir : null;
    rc.freshBosLvl = freshOk ? rc.lastEventLvl : null;
    rc.freshBosAgo = freshOk ? rc.barsSinceEvent : null;
    const baseSweep = (rc.rawSweep !== undefined) ? rc.rawSweep : (rc.sweep || null);
    rc.rawSweep = baseSweep;
    if (baseSweep && baseSweep.type) {
      const ext = (baseSweep.ext != null && baseSweep.ext !== '' && isFinite(Number(baseSweep.ext))) ? Number(baseSweep.ext) : Number(baseSweep.lvl);
      if (baseSweep.type.indexOf('BSL') === 0 && isFinite(ext) && lp > ext) rc.sweep = null;
      else if (baseSweep.type.indexOf('SSL') === 0 && isFinite(ext) && lp < ext) rc.sweep = null;
      else rc.sweep = baseSweep;
    } else {
      rc.sweep = baseSweep;
    }
    return rc;
  };
  const out = Object.assign({}, mtf, { priceUsed: lp });
  out.liq1d = updateLiq(mtf.liq1d);
  out.liq4h = updateLiq(mtf.liq4h);
  const tfLabelMap = { '1w': '1W', '1d': '1D', '4h': '4H', '1h': '1H', '15m': '15m' };
  const normRow = (r, fallbackKey) => {
    const rc = updateRow(r);
    if (rc && typeof rc === 'object') {
      const k = String(rc.tf || fallbackKey || '').toLowerCase();
      if (k) {
        rc.tf = k;
        if (!rc.label) rc.label = tfLabelMap[k] || k.toUpperCase();
      }
    }
    return rc;
  };
  const newRows = Array.isArray(mtf.rows) ? mtf.rows.map(r => normRow(r)) : [];
  out.rows = newRows;
  const newByTf = {};
  if (mtf.byTf && typeof mtf.byTf === 'object') {
    Object.keys(mtf.byTf).forEach(k => {
      const nk = String(k).toLowerCase();
      newByTf[nk] = normRow(mtf.byTf[k], nk);
    });
  }
  newRows.forEach(r => { if (r && r.tf) newByTf[String(r.tf).toLowerCase()] = r; });
  if (newByTf['1d'] && out.liq1d) newByTf['1d'].sweep = (out.liq1d.swept && out.liq1d.sweep) ? { type: out.liq1d.sweep.side + '_SWEEP', lvl: out.liq1d.sweep.lvl, idx: out.liq1d.sweep.sweepBarIdx, ext: out.liq1d.sweep.sweepExt } : null;
  if (newByTf['4h'] && out.liq4h) newByTf['4h'].sweep = (out.liq4h.swept && out.liq4h.sweep) ? { type: out.liq4h.sweep.side + '_SWEEP', lvl: out.liq4h.sweep.lvl, idx: out.liq4h.sweep.sweepBarIdx, ext: out.liq4h.sweep.sweepExt } : null;
  out.byTf = newByTf;
  const orderedRows = ['1w', '1d', '4h', '1h', '15m'].map(k => newByTf[k]).filter(Boolean);
  if (orderedRows.length === 5 || !newRows.length) out.rows = orderedRows;

  // Полная 100% синхронизация ролей, roleHuman, ctRoom и сводных полей через единый helper
  const summary = populateMtfRolesAndRoomV19_(newByTf, lp, mtf.symLabel || 'BTC');
  if (summary) Object.assign(out, summary);
  return out;
}

function ensureManualTabV19_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_MANUAL_V19);
  const isNew = !sh;
  let isNewLayout = false;
  if (!isNew && sh.getMaxColumns() >= MANUAL_COLS_V19 && sh.getMaxRows() >= MANUAL_CARD_ROWS_V19) {
    const a13 = sh.getRange('A1:A3').getValues();
    isNewLayout =
      String(a13[1][0] || '') === 'Тикер:' &&
      String(a13[0][0] || '').indexOf(VERSION_V19) >= 0 &&
      String(a13[2][0] || '').indexOf('ГЛАВНОЕ ПО ИНСТРУМЕНТУ') >= 0;
  }
  const needInit = isNew || forceStyle || !isNewLayout;
  if (!sh) sh = ss.insertSheet(TAB_MANUAL_V19);

  if (needInit) {
    let savedSym = '';
    let savedDir = 'LONG';
    if (!isNew) {
      try {
        if (String(sh.getRange('A2').getValue() || '') === 'Тикер:') {
          savedSym = String(sh.getRange('B2').getValue() || '').trim();
          const d = String(sh.getRange('D2').getValue() || '').trim().toUpperCase();
          if (d === 'LONG' || d === 'SHORT') savedDir = d;
        } else if (sh.getLastRow() >= 5 && sh.getMaxColumns() >= 2) {
          const nRows = Math.min(30, sh.getLastRow() - 4);
          const rawAB = sh.getRange(5, 1, nRows, 2).getValues();
          let nonEmptyCount = 0;
          for (let i = 0; i < rawAB.length; i++) {
            const s = String(rawAB[i][0] || '').trim();
            if (s) {
              nonEmptyCount++;
              if (!savedSym) {
                savedSym = s;
                const d = String(rawAB[i][1] || '').trim().toUpperCase();
                if (d === 'LONG' || d === 'SHORT') savedDir = d;
              }
            }
          }
          if (nonEmptyCount > 1) {
            try { Logger.log('ensureManualTabV19_: legacy migration kept 1st symbol (' + savedSym + '), dropped ' + (nonEmptyCount - 1) + ' row(s) from A5:B34'); } catch (le) {}
          }
        }
      } catch (e) {}
    }

    safeClearSheetV19_(sh, MANUAL_CARD_ROWS_V19, MANUAL_COLS_V19);
    const skeleton = [
      ['🎯 ПРОВЕРКА ИНСТРУМЕНТА (' + VERSION_V19 + ') — ПОНЯТНАЯ КАРТОЧКА 4H + ОБЗОР 1W → 15m', '', '', '', '', '', ''],
      ['Тикер:', savedSym, 'Направление:', savedDir, 'Введи тикер в жёлтую ячейку B2 (например, ETH или ETHUSDT) и выбери LONG/SHORT в D2', '', '—'],
      ['🔎 ГЛАВНОЕ ПО ИНСТРУМЕНТУ (4H СТРУКТУРА И ЗОНЫ ИНТЕРЕСА)', '', '', '', '', '', ''],
      ['Что проверяем', '', 'Результат', '', 'Пояснение простыми словами', '', ''],
      ['Итог по 4H', '', '—', '', 'Введи тикер в жёлтую ячейку B2 для мгновенного анализа', '', ''],
      ['Цена LIVE / Изм. день UTC', '', '—', '', 'Объём торгов за 24ч (7 бирж): —', '', ''],
      ['Тренд 4H и чистота', '', '—', '', 'Насколько ровный тренд (без запила): —', '', ''],
      ['Уровень слома (инвалидация 4H)', '', '—', '', 'Если 4H свеча закроется за этим уровнем — тренд сломан', '', ''],
      ['Зона отката (Fib 50–88% / OB·FVG 45–92%)', '', '—', '', 'Зона выгодного отката после последнего импульса 4H', '', ''],
      ['Зоны интереса (4H OB и FVG)', '', '—', '', 'Уровни крупных ордеров и дисбалансов на 4H', '', ''],
      ['Ликвидность 1D (снятие / магниты)', '', '—', '', 'Ближайшие цели (BSL сверху / SSL снизу): —', '', ''],
      ['Ликвидность 4H (снятие / магниты)', '', '—', '', 'Ближайшие цели (BSL сверху / SSL снизу): —', '', ''],
      ['📊 КАРТИНА ПО ВСЕМ ТАЙМФРЕЙМАМ (ОТ НЕДЕЛИ К 15 МИНУТАМ)', '', '', '', '', '', ''],
      ['⚪ Введи тикер в ячейку B2', '', '', 'Главное по старшим и младшим таймфреймам появится здесь', '', '', ''],
      ['Таймфрейм', 'Главный тренд', 'Где сейчас цена', 'Что случилось (пробой / боковик)', 'Куда идёт внутри', 'Зоны интереса (OB / FVG)', 'Что это значит'],
      ['1W · Неделя', '—', '—', '—', '—', '—', '—'],
      ['1D · День', '—', '—', '—', '—', '—', '—'],
      ['4H · 4 часа', '—', '—', '—', '—', '—', '—'],
      ['1H · 1 час', '—', '—', '—', '—', '—', '—'],
      ['15m · 15 мин', '—', '—', '—', '—', '—', '—']
    ];

    sh.getRange(1, 1, MANUAL_CARD_ROWS_V19, MANUAL_COLS_V19).setValues(skeleton)
      .setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    // Строка 1: шапка
    sh.getRange(1, 1, 1, MANUAL_COLS_V19).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);

    // Строка 2: интерактивная панель выбора тикера и направления
    sh.getRange('A2').setBackground('#B45309').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange('B2').setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setFontSize(10.5).setHorizontalAlignment('center');
    sh.getRange('C2').setBackground('#B45309').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange('D2').setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setFontSize(10.5).setHorizontalAlignment('center');
    sh.getRange('E2:F2').merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange('G2').setBackground('#EFF6FF').setHorizontalAlignment('center').setFontWeight('bold');

    // Блок 1 (строки 3–12): компактная понятная карточка 4H + Ликвидность 1D/4H (8 строк)
    sh.getRange(3, 1, 1, MANUAL_COLS_V19).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
    sh.getRange('A4:B4').merge(); sh.getRange('C4:D4').merge(); sh.getRange('E4:G4').merge();
    sh.getRange(4, 1, 1, MANUAL_COLS_V19).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    for (let r = 5; r <= 12; r++) {
      sh.getRange(r, 1, 1, 2).merge().setBackground('#F8FAFC').setFontWeight('bold').setHorizontalAlignment('left');
      sh.getRange(r, 3, 1, 2).merge().setBackground('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(r, 5, 1, 3).merge().setBackground('#FFFFFF').setHorizontalAlignment('left');
    }
    sh.getRange('C8:D8').setBackground('#FEF3C7').setFontColor('#92400E');

    // Блок 2 (строки 13–20): понятная 7-колоночная матрица 1W → 15m
    sh.getRange(13, 1, 1, MANUAL_COLS_V19).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
    sh.getRange('A14:C14').merge().setBackground('#F1F5F9').setFontColor('#475569').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange('D14:G14').merge().setBackground('#F8FAFC').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(15, 1, 1, MANUAL_COLS_V19).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(16, 1, 5, 1).setBackground('#E2E8F0').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(16, 2, 5, 1).setFontWeight('bold').setHorizontalAlignment('center');

    // Валидация выпадающих списков в B2 и D2
    const dirRule = SpreadsheetApp.newDataValidation().requireValueInList(['LONG', 'SHORT'], true).setAllowInvalid(false).build();
    sh.getRange('D2').setDataValidation(dirRule);
    const liveSh = ss.getSheetByName(TAB_LIVE_V19);
    if (liveSh) {
      const symRule = SpreadsheetApp.newDataValidation().requireValueInRange(liveSh.getRange(4, 1, Math.max(1, liveSh.getLastRow() - 3), 1), true).setAllowInvalid(true).build();
      sh.getRange('B2').setDataValidation(symRule);
    }

    const widths = [118, 128, 225, 220, 235, 220, 310];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 32);
    sh.setRowHeight(2, 30);
    sh.setRowHeight(3, 26);
    sh.setRowHeight(4, 28);
    sh.setRowHeights(5, 8, 44);
    sh.setRowHeight(13, 26);
    sh.setRowHeight(14, 46);
    sh.setRowHeight(15, 30);
    sh.setRowHeights(16, 5, 66);
    sh.setFrozenRows(2);

    try {
      const maxC2 = sh.getMaxColumns();
      if (maxC2 > MANUAL_COLS_V19) sh.deleteColumns(MANUAL_COLS_V19 + 1, maxC2 - MANUAL_COLS_V19);
      const maxR2 = sh.getMaxRows();
      if (maxR2 > MANUAL_CARD_ROWS_V19) sh.deleteRows(MANUAL_CARD_ROWS_V19 + 1, maxR2 - MANUAL_CARD_ROWS_V19);
    } catch (ce) {}
  }
  return sh;
}

/**
 * Чистый тестируемый билдер упрощённой карточки инструмента для «🎯 ПРОВЕРКА ВХОДА».
 * Возвращает блок 1 (6 понятных строк) + блок 2 (5-TF матрица 1W → 15m).
 */
function buildManualCardDataV19_(sym, dir, tickInfo, barsByTf, cfg, extMap, btcCtxText, errOverride) {
  const cleanSym = String(sym || '').toUpperCase().trim();
  const cleanDir = (String(dir || '').toUpperCase().trim() === 'SHORT') ? 'SHORT' : 'LONG';
  const fibMin = cfg.poiFibMin || 50;
  const fibMax = cfg.poiFibMax || 88;
  const minEff = cfg.minEff || 0.35;
  const btcCtx = btcCtxText || 'BTC LuxAlgo: —';

  if (errOverride) {
    return {
      sym: cleanSym,
      dir: cleanDir,
      btcCtx: btcCtx,
      cfg: cfg,
      hasLink: isUsdtFuturesSymV19_(cleanSym),
      cardRows: [
        { param: 'Итог по 4H (подходит под ' + cleanDir + '?)', val: errOverride.verdict, valBg: errOverride.vBg || '#FEE2E2', valFc: errOverride.vFc || '#991B1B', exp: errOverride.reason || '—' },
        { param: 'Цена LIVE / Изм. день UTC', val: '—', valBg: '#FFFFFF', valFc: '#0F172A', exp: 'Объём торгов за 24ч (7 бирж): —' },
        { param: 'Тренд 4H и чистота', val: '—', valBg: '#FFFFFF', valFc: '#0F172A', exp: 'Чистота тренда: — (нужно ≥ ' + minEff + ')' },
        { param: 'Уровень слома (инвалидация 4H)', val: '—', valBg: '#FEF3C7', valFc: '#92400E', exp: 'Если 4H свеча закроется за этим уровнем — тренд сломан' },
        { param: 'Зона отката (Fib ' + fibMin + '–' + fibMax + '%)', val: '—', valBg: '#FFFFFF', valFc: '#0F172A', exp: 'Вне зоны отката' },
        { param: 'Зоны интереса (4H OB и FVG)', val: '—', valBg: '#FFFFFF', valFc: '#0F172A', exp: 'Вне зон 4H OB и FVG' },
        formatLiquidityCardRowV19_(null, '1D'),
        formatLiquidityCardRowV19_(null, '4H')
      ],
      mtf: {
        masterBadge: errOverride.verdict, masterHuman: errOverride.verdict,
        masterBg: errOverride.vBg || '#FEE2E2', masterFc: errOverride.vFc || '#991B1B',
        htfDir: 'NONE', ltfStatus: 'NONE', ltfBadge: errOverride.reason || '—', ltfHuman: errOverride.reason || '—', rows: []
      }
    };
  }

  const rawLp = tickInfo ? Number(tickInfo.price) : 0;
  const livePrice = (isFinite(rawLp) && rawLp > 0) ? rawLp : 0;
  const rawChgPct = tickInfo ? Number(tickInfo.chgPct) : 0;
  const chgPct = isFinite(rawChgPct) ? rawChgPct : 0;
  const bv24 = tickInfo ? Number(tickInfo.bv24 || 0) : 0;
  const mkt = isTradfiV19_(cleanSym, tickInfo && tickInfo.tradfiApiSet) ? 'TradFi' : 'Крипто';
  const vol7Override = (tickInfo && Number(tickInfo.vol7Override || 0) > 0) ? Number(tickInfo.vol7Override) : 0;
  const hasExtVol = (tickInfo && tickInfo.hasExtVol !== undefined)
    ? Boolean(tickInfo.hasExtVol)
    : Boolean(vol7Override > 0 || (extMap && Object.keys(extMap).length > 0));
  const extSum = vol7Override > 0 ? 0 : calcExtVolMapV19_(cleanSym, mkt, livePrice, extMap).sum;
  const totalVol24 = vol7Override > 0 ? Math.round(Math.max(bv24, vol7Override)) : Math.round(bv24 + extSum);

  const pre = (tickInfo && tickInfo.precomputed) ? tickInfo.precomputed : null;
  const h4Bars = (barsByTf && barsByTf['4h']) ? barsByTf['4h'] : [];
  const a = (pre && pre.h4Res)
    ? pre.h4Res
    : (h4Bars.length ? analyze4hLuxAlgoV19_(h4Bars, livePrice, cfg) : { status: 'NO_DATA', reason: 'Пара OPEN на Bitunix, но история 4H свечей ещё не накопилась' });
  const mtf = (pre && pre.mtf) ? pre.mtf : buildBtcMtfChainV19_(barsByTf || {}, livePrice, cfg, cleanSym);
  const d1Mtf = mtf && mtf.byTf ? mtf.byTf['1d'] : null;
  const h4Mtf = mtf && mtf.byTf ? mtf.byTf['4h'] : null;
  const has4hStruct = (a.status === 'IN_POI' || a.status === 'STRUCT_WAIT_POI' || a.status === 'STRUCT_WAIT_BOS');
  const counter1d = has4hStruct && isCounterTrend1dV19_(a.dir, d1Mtf);

  let verdict, vBg, vFc, statusExp;
  if (counter1d && a.dir === cleanDir) {
    verdict = '⚠️ ПРОТИВ 1D (4H ' + a.dir + ', НО ДЕНЬ 1D ' + d1Mtf.dir + ')';
    vBg = '#FEE2E2'; vFc = '#991B1B';
    statusExp = 'Осторожно: на 4H идёт отскок в ' + a.dir + ', но старший дневной тренд (1D) направлен в ' + d1Mtf.dir + ' — это контр-тренд (риск ложного пробоя)';
  } else if (counter1d && d1Mtf.dir === cleanDir) {
    verdict = '⏳ 1D ' + d1Mtf.dir + ', НО 4H В ОТКАТЕ (' + a.dir + ')';
    vBg = '#FEF3C7'; vFc = '#92400E';
    statusExp = 'Дневной тренд совпадает с ' + cleanDir + ', но на 4H ещё идёт коррекция в ' + a.dir + ' — ждём слом 4H в сторону 1D';
  } else if (a.status === 'IN_POI' && a.dir === cleanDir) {
    verdict = (cleanDir === 'LONG' ? '🟢 ' : '🔴 ') + 'В ЗОНЕ POI (ЧИСТАЯ 4H ' + cleanDir + ')';
    vBg = '#DCFCE7'; vFc = '#166534';
    statusExp = 'Цена пришла в зону отката 4H — направление совпадает с ' + cleanDir;
  } else if ((a.status === 'STRUCT_WAIT_POI' || a.status === 'STRUCT_WAIT_BOS') && a.dir === cleanDir) {
    verdict = (a.status === 'STRUCT_WAIT_BOS')
      ? ('⏳ 4H ' + cleanDir + ' — УЖЕ ОТСКОЧИЛА, ЖДЁМ НОВЫЙ ПРОБОЙ (BOS)')
      : ('⏳ 4H ' + cleanDir + ' — ТРЕНД ЕСТЬ, ЖДЁМ ОТКАТ В ЗОНУ (' + a.retracePct + '%)');
    vBg = '#FEF3C7'; vFc = '#92400E';
    statusExp = (a.status === 'STRUCT_WAIT_BOS')
      ? 'Отбой от зоны уже произошёл — ждём новый пробой по тренду'
      : ('Тренд чистый, но цена ещё не откатила в зону ' + fibMin + '–' + fibMax + '%');
  } else if (has4hStruct && a.dir !== cleanDir) {
    verdict = '❌ ПРОТИВ 4H (СТРУКТУРА ' + a.dir + ')';
    vBg = '#FEE2E2'; vFc = '#991B1B';
    statusExp = 'Выбран ' + cleanDir + ', но 4H тренд сейчас направлен в ' + a.dir;
  } else if (a.status === 'BROKEN') {
    verdict = '❌ СЛОМ 4H СТРУКТУРЫ';
    vBg = '#FEE2E2'; vFc = '#991B1B';
    statusExp = a.reason || 'Цена пробила уровень слома на 4H';
  } else if (a.status === 'NO_DATA') {
    verdict = '⏳ МАЛО 4H СВЕЧЕЙ (НОВЫЙ ЛИСТИНГ)';
    vBg = '#FEF3C7'; vFc = '#92400E';
    statusExp = a.reason || 'Недостаточно закрытых 4H свечей';
  } else {
    verdict = '⚪ БОКОВИК / НЕТ ЧИСТОГО 4H ТРЕНДА';
    vBg = '#F1F5F9'; vFc = '#475569';
    statusExp = a.reason || 'Нет ровной 4H структуры (идёт запил)';
  }

  // Явное пояснение, если 5-свинговая воронка 4H видит тренд, а MTF 4H фиксирует локальный боковик
  if (h4Mtf && h4Mtf.isRange && has4hStruct) {
    statusExp += ' · (внутри 4H сейчас боковик)';
  }
  const d1RoomObj = d1Mtf ? (d1Mtf.ctRoom || computeCounterTrendRoomV19_(d1Mtf, livePrice)) : null;
  if (counter1d && d1Mtf && !d1Mtf.isRange) {
    const d1DirectRoom = computeCounterTrendRoomV19_(d1Mtf, livePrice);
    if (d1DirectRoom && d1DirectRoom.shortText) statusExp += ' · ' + d1DirectRoom.shortText;
  }

  const chgPctClean = Math.abs(chgPct) < 0.005 ? 0 : chgPct;
  const priceLine = fmtPriceV19_(livePrice) + '  (' + (chgPctClean >= 0 ? '+' : '') + chgPctClean.toFixed(2) + '%)';
  const volExp = hasExtVol
    ? ('Объём за 24ч (7 бирж): ' + fmtVolV19_(totalVol24) + (bv24 > 0 ? (' (Bitunix: ' + fmtVolV19_(bv24) + ')') : ''))
    : ('Объём за 24ч (Bitunix, кэш 7 бирж устарел): ' + fmtVolV19_(bv24));
  const effStr = (a.eff != null && a.eff > 0) ? a.eff.toFixed(2) : '—';
  const trendVal = a.dir
    ? ((a.dir === 'LONG' ? '🟢 ВВЕРХ (LONG)' : '🔴 ВНИЗ (SHORT)') + (a.eff > 0 ? (' · чистота ' + effStr) : ''))
    : '⚪ Нет тренда';
  let trendExp = (a.impBoundsStr && a.impBoundsStr !== '—')
    ? ('Последний импульс: ' + a.impBoundsStr + (a.retracePct != null ? (' · откат ' + a.retracePct + '%') : '') + ' (порог чистоты ≥ ' + minEff + ')')
    : ('Чистота тренда: ' + effStr + ' (нужно ≥ ' + minEff + ')');
  const w1Mtf = mtf && mtf.byTf ? mtf.byTf['1w'] : null;
  const d1VsW1Card = Boolean(d1Mtf && !d1Mtf.isRange && d1Mtf.dir !== 'NONE' && w1Mtf && !w1Mtf.isRange && w1Mtf.dir !== 'NONE' && d1Mtf.dir !== w1Mtf.dir);
  if (d1VsW1Card && d1RoomObj && d1RoomObj.shortText) {
    trendExp += ' · 1D против 1W: ' + d1RoomObj.shortText;
  }
  const invStr = (a.invLvl != null) ? (fmtPriceV19_(a.invLvl) + (a.distInvPct != null ? (' (до слома ' + Number(a.distInvPct).toFixed(2) + '%)') : '')) : '—';

  const oteDist = fmtZoneWithDistV19_(a.oteZoneStr, livePrice, a.hitOte);
  const oteExp = a.hitOte
    ? '✅ Цена в зоне выгодного отката'
    : (oteDist ? ('Цена вне зоны отката (' + oteDist + ')') : 'Цена пока вне зоны отката');

  const hasOb = Boolean(a.obZoneStr && a.obZoneStr !== '—' && a.obZoneStr !== 'Нет');
  const hasFvg = Boolean(a.fvgZoneStr && a.fvgZoneStr !== '—' && a.fvgZoneStr !== 'Нет');
  const poiParts = [];
  if (hasOb) poiParts.push('OB: ' + a.obZoneStr);
  if (hasFvg) poiParts.push('FVG: ' + a.fvgZoneStr);
  const obFvgVal = poiParts.length ? poiParts.join(' | ') : 'Нет активных зон';
  const obFvgHit = Boolean(a.hitOb || a.hitFvg);
  let obFvgExp = 'Цена сейчас вне 4H OB и FVG';
  if (a.hitOb && a.hitFvg) obFvgExp = '✅ Цена прямо в 4H OB и FVG';
  else if (a.hitOb) obFvgExp = '✅ Цена прямо в 4H Order Block';
  else if (a.hitFvg) obFvgExp = '✅ Цена прямо в 4H FVG';
  else if (!poiParts.length) obFvgExp = 'На текущем импульсе нет свободных OB/FVG';
  else {
    const distParts = [];
    if (hasOb) {
      const obD = fmtZoneWithDistV19_(a.obZoneStr, livePrice, a.hitOb);
      if (obD) distParts.push('OB: ' + obD);
    }
    if (hasFvg) {
      const fvgD = fmtZoneWithDistV19_(a.fvgZoneStr, livePrice, a.hitFvg);
      if (fvgD) distParts.push('FVG: ' + fvgD);
    }
    if (distParts.length) obFvgExp = 'Вне 4H OB/FVG · ' + distParts.join(' · ');
  }

  const cardRows = [
    { param: 'Итог по 4H (подходит под ' + cleanDir + '?)', val: verdict, valBg: vBg, valFc: vFc, exp: statusExp },
    { param: 'Цена LIVE / Изм. день UTC', val: priceLine, valBg: '#FFFFFF', valFc: '#0F172A', exp: volExp },
    { param: 'Тренд 4H и чистота', val: trendVal, valBg: '#FFFFFF', valFc: a.dir === 'LONG' ? '#166534' : (a.dir === 'SHORT' ? '#991B1B' : '#475569'), exp: trendExp },
    { param: 'Уровень слома (инвалидация 4H)', val: invStr, valBg: '#FEF3C7', valFc: '#92400E', exp: 'Если 4H свеча закроется за этим уровнем — тренд сломан' },
    { param: 'Зона отката (Fib ' + fibMin + '–' + fibMax + '%)', val: a.oteZoneStr || '—', valBg: a.hitOte ? '#DCFCE7' : '#FFFFFF', valFc: a.hitOte ? '#166534' : '#0F172A', exp: oteExp },
    { param: 'Зоны интереса (4H OB и FVG)', val: obFvgVal, valBg: obFvgHit ? '#DCFCE7' : '#FFFFFF', valFc: obFvgHit ? '#166534' : '#0F172A', exp: obFvgExp },
    formatLiquidityCardRowV19_(mtf ? mtf.liq1d : null, '1D'),
    formatLiquidityCardRowV19_(mtf ? mtf.liq4h : null, '4H')
  ];

  return { sym: cleanSym, dir: cleanDir, btcCtx: btcCtx, cfg: cfg, hasLink: true, cardRows: cardRows, mtf: mtf, funnelInPoi: Boolean(a.status === 'IN_POI'), funnelRetracePct: a.retracePct };
}

function renderManualCardV19_(sh, card, nowStr) {
  const sym = card.sym || 'ИНСТРУМЕНТ';
  const mtf = card.mtf || { masterBadge: '—', masterHuman: '—', masterBg: '#F1F5F9', masterFc: '#475569', htfDir: 'NONE', ltfBadge: '—', ltfHuman: '—', rows: [] };

  const metaStr = 'Обновлено: ' + nowStr + ' | ' + (card.btcCtx || 'BTC: —');
  sh.getRange('E2').setValue(metaStr);

  const url = card.hasLink ? ('https://www.bitunix.com/contract-trade/' + encodeURIComponent(sym)) : null;
  if (url) {
    sh.getRange('G2').setRichTextValue(SpreadsheetApp.newRichTextValue().setText('📈 График ' + sym).setLinkUrl(url).build());
  } else {
    sh.getRange('G2').setValue('—');
  }

  // Блок 1 (строки 3–12): 8 главных строк (4H + Ликвидность 1D / 4H) — пакетные RPC (S4-11)
  sh.getRange('A3:A4').setValues([
    ['🔎 ГЛАВНОЕ ПО ИНСТРУМЕНТУ — ' + sym + ' (' + card.dir + ')'],
    ['Что проверяем по ' + sym]
  ]);

  const block1Vals = [];
  const block1Bgs = [];
  const block1Fcs = [];
  for (let i = 0; i < 8; i++) {
    const cr = card.cardRows[i];
    const eBg = cr.expBg || '#FFFFFF';
    const eFc = cr.expFc || '#0F172A';
    block1Vals.push([cr.param, '', cr.val, '', cr.exp, '', '']);
    block1Bgs.push(['#F8FAFC', '#F8FAFC', cr.valBg || '#FFFFFF', cr.valBg || '#FFFFFF', eBg, eBg, eBg]);
    block1Fcs.push(['#0F172A', '#0F172A', cr.valFc || '#0F172A', cr.valFc || '#0F172A', eFc, eFc, eFc]);
  }
  sh.getRange(5, 1, 8, MANUAL_COLS_V19).setValues(block1Vals).setBackgrounds(block1Bgs).setFontColors(block1Fcs);
  for (let i = 0; i < 8; i++) {
    const cr = card.cardRows[i];
    if (cr && Array.isArray(cr.expSpans) && cr.expSpans.length && cr.exp) {
      try {
        const b = SpreadsheetApp.newRichTextValue().setText(cr.exp);
        cr.expSpans.forEach(sp => {
          if (sp && sp.end > sp.start && sp.end <= cr.exp.length) {
            const st = SpreadsheetApp.newTextStyle().setBold(Boolean(sp.bold)).setForegroundColor(sp.color || '#0F172A').build();
            b.setTextStyle(sp.start, sp.end, st);
          }
        });
        sh.getRange(5 + i, 5).setRichTextValue(b.build());
      } catch (rte) {}
    }
    if (i >= 6 && cr && cr.exp) {
      const lineCnt = String(cr.exp).split('\n').length;
      try { sh.setRowHeight(5 + i, lineCnt >= 3 ? 52 : (lineCnt === 2 ? 40 : 30)); } catch (he) {}
    }
  }

  // Блок 2 (строки 13–20): понятная 7-колоночная матрица 1W → 15m
  const d14Text = (mtf.ltfHuman || mtf.ltfBadge || '—') + (mtf.freshBosBadge ? (' | ' + mtf.freshBosBadge) : '');
  const d14Bg = mtf.ltfStatus === 'ACTIVE_CONFIRMED' ? '#DCFCE7' : (mtf.ltfStatus === 'RANGE_MODE' ? '#E0E7FF' : (mtf.freshBosBadge ? '#FEF08A' : '#F8FAFC'));
  const d14Fc = mtf.ltfStatus === 'ACTIVE_CONFIRMED' ? '#166534' : (mtf.ltfStatus === 'RANGE_MODE' ? '#3730A3' : (mtf.freshBosBadge ? '#854D0E' : '#0F172A'));
  const mBg = mtf.masterBg || '#F1F5F9';
  const mFc = mtf.masterFc || '#475569';
  let mtfBannerTxt = mtf.masterHuman || mtf.masterBadge || '—';
  if (card.funnelInPoi && !mtf.inHtfPoi && mtf.masterCode !== 'RANGE_1D') {
    const fRetTxt = (card.funnelRetracePct != null) ? (' (' + card.funnelRetracePct + '%)') : '';
    mtfBannerTxt += ' · ℹ️ Воронка 4H (5 свингов) уже в POI' + fRetTxt + ', MTF 4H смотрит макроволну';
  }
  sh.getRange(13, 1, 2, MANUAL_COLS_V19)
    .setValues([
      ['📊 КАРТИНА ПО ВСЕМ ТАЙМФРЕЙМАМ (' + sym + '): ОТ НЕДЕЛИ К 15 МИНУТАМ', '', '', '', '', '', ''],
      [mtfBannerTxt, '', '', d14Text, '', '', '']
    ])
    .setBackgrounds([
      ['#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A', '#0F172A'],
      [mBg, mBg, mBg, d14Bg, d14Bg, d14Bg, d14Bg]
    ])
    .setFontColors([
      ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'],
      [mFc, mFc, mFc, d14Fc, d14Fc, d14Fc, d14Fc]
    ]);

  const mtfRows = (mtf.rows && mtf.rows.length === 5) ? mtf.rows : null;
  const mtfVals = [];
  const mtfBgs = [];
  const mtfFcs = [];
  const mtfWeights = [];
  for (let idx = 0; idx < 5; idx++) {
    const f = formatMtfRowHumanV19_(mtfRows ? mtfRows[idx] : null, idx);
    mtfVals.push(f.vals);
    mtfBgs.push(f.bgs);
    mtfFcs.push(f.fcs);
    mtfWeights.push(f.weights);
  }
  sh.getRange(16, 1, 5, MANUAL_COLS_V19).setValues(mtfVals).setBackgrounds(mtfBgs).setFontColors(mtfFcs).setFontWeights(mtfWeights);
  sh.setColumnWidth(7, 310);
  sh.setRowHeight(14, 46);
  sh.setRowHeights(16, 5, 66);
}

function runManualCheckV19_(ss, sh, silent, override) {
  let rawSym, rawDir;
  if (override && override.sym) {
    rawSym = String(override.sym || '').trim();
    rawDir = String(override.dir || '').trim().toUpperCase();
    if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
      rawDir = String(sh.getRange('D2').getValue() || '').trim().toUpperCase();
    }
  } else {
    const bd = sh.getRange('B2:D2').getValues()[0];
    rawSym = String(bd[0] || '').trim();
    rawDir = String(bd[2] || '').trim().toUpperCase();
  }
  if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
    rawDir = 'LONG';
    sh.getRange('D2').setValue('LONG');
  }

  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowMs = Date.now();
  const nowStr = Utilities.formatDate(new Date(nowMs), tz, 'yyyy-MM-dd HH:mm');
  const cfg = readSettingsFastV19_(ss);

  if (!rawSym) {
    ensureManualTabV19_(ss, true);
    if (!silent) ss.toast('Введи тикер в жёлтую ячейку B2 (например, ETHUSDT).', '🎯 ПРОВЕРКА ВХОДА', 5);
    return '|' + rawDir;
  }

  const openSet = getOpenSetFastV19_();
  const sym = normalizeSymV19_(rawSym, openSet);
  if (sym && sym !== rawSym) sh.getRange('B2').setValue(sym);
  const handledKey = (sym || rawSym.toUpperCase()) + '|' + rawDir;

  let btcCtxText = getBtcCtxFastV19_();

  if (!isUsdtFuturesSymV19_(sym)) {
    const card = buildManualCardDataV19_(sym, rawDir, null, null, cfg, {}, btcCtxText, {
      verdict: '❌ ТОЛЬКО USDT-ФЬЮЧЕРСЫ', vBg: '#FEE2E2', vFc: '#991B1B',
      reason: 'Сканер работает только с фьючерсами к USDT на Bitunix (USDC / Coin-M отключены)'
    });
    renderManualCardV19_(sh, card, nowStr);
    return handledKey;
  }
  if (!openSet) {
    const card = buildManualCardDataV19_(sym, rawDir, null, null, cfg, {}, btcCtxText, {
      verdict: '⚠️ НЕТ СПИСКА OPEN BITUNIX', vBg: '#FEF3C7', vFc: '#92400E',
      reason: 'API Bitunix trading_pairs временно недоступен — повтори через минуту'
    });
    renderManualCardV19_(sh, card, nowStr);
    return handledKey;
  }
  let effectiveOpenSet = openSet;
  if (!effectiveOpenSet[sym]) {
    try {
      const bxFresh = fetchBitunixTickersV19_();
      if (bxFresh && bxFresh.openSet) effectiveOpenSet = bxFresh.openSet;
    } catch (fe) {}
  }
  if (!effectiveOpenSet[sym]) {
    const card = buildManualCardDataV19_(sym, rawDir, null, null, cfg, {}, btcCtxText, {
      verdict: '🚫 ДЕЛИСТИНГ / НЕ ТОРГУЕТСЯ', vBg: '#FEE2E2', vFc: '#991B1B',
      reason: 'Пара не в статусе OPEN на Bitunix (делистинг или неверный тикер)'
    });
    renderManualCardV19_(sh, card, nowStr);
    return handledKey;
  }

  const cacheKey = buildManualMtfCacheKeyV19_(sym, nowMs, cfg);
  let cachedSnap = null;
  try {
    const rawCached = CacheService.getScriptCache().get(cacheKey);
    if (rawCached) cachedSnap = JSON.parse(rawCached);
  } catch (ce) {}

  const parseTickerResp = (resp) => {
    let lp = 0, chg = 0, bv = 0;
    try {
      if (resp && resp.getResponseCode() === 200) {
        const tj = JSON.parse(resp.getContentText());
        const codeOk = (tj.code === undefined) || (tj.code !== null && typeof tj.code !== 'boolean' && String(tj.code).trim() !== '' && Number(tj.code) === 0);
        const arr = codeOk && Array.isArray(tj.data) ? tj.data : [];
        const t0 = arr.find(x => String(x.symbol || '').toUpperCase() === sym);
        if (t0) {
          lp = firstPosNumV19_(t0.lastPrice, t0.last, t0.markPrice);
          const openP = Number(t0.open || 0);
          chg = openP > 0 ? ((lp - openP) / openP) * 100 : 0;
          bv = Number(t0.quoteVol || 0) || Number(t0.baseVol || 0) * lp;
        }
      }
    } catch (e) {}
    return { livePrice: lp, chgPct: chg, bv24: bv };
  };

  const tfs = [['1w', 10080], ['1d', 1440], ['4h', 240], ['1h', 60], ['15m', 15]];
  const tickerUrl = 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + encodeURIComponent(sym);
  let livePrice = 0, chgPct = 0, bv24 = 0;
  let barsByTf = null;
  let precomputed = null;
  let utcRefManual = 0;

  if (cachedSnap && cachedSnap.h4State && cachedSnap.mtf) {
    // Быстрый путь (1 лёгкий HTTP-запрос цены): пересчитываем 4H POI вживую, а MTF берём из 15m-кэша
    try {
      const tResp = UrlFetchApp.fetch(tickerUrl, { muteHttpExceptions: true });
      const tk = parseTickerResp(tResp);
      livePrice = tk.livePrice; chgPct = tk.chgPct; bv24 = tk.bv24;
    } catch (e) {}
    if (livePrice > 0 && canReuseManualMtfCacheV19_(cachedSnap, livePrice)) {
      utcRefManual = Number(cachedSnap.utcRef || 0);
      precomputed = {
        h4Res: evaluateLivePoiFromStateV19_(cachedSnap.h4State, livePrice, cfg),
        mtf: recomputeMtfForLivePriceV19_(cachedSnap.mtf, livePrice)
      };
    }
  }

  if (!precomputed) {
    const reqs = [];
    const needTicker = !(livePrice > 0);
    if (needTicker) reqs.push({ url: tickerUrl, method: 'get', muteHttpExceptions: true });
    tfs.forEach(x => {
      reqs.push({
        url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=' + x[0] + '&limit=200',
        method: 'get', muteHttpExceptions: true
      });
    });
    let resps = [];
    try {
      resps = UrlFetchApp.fetchAll(reqs);
    } catch (e) {
      Logger.log('runManualCheckV19_ fetchAll err (' + sym + '): ' + e);
      resps = reqs.map(r => { try { return UrlFetchApp.fetch(r.url, r); } catch (fe) { return null; } });
    }

    if (needTicker) {
      const tk = parseTickerResp(resps[0]);
      livePrice = tk.livePrice; chgPct = tk.chgPct; bv24 = tk.bv24;
    }
    if (!(livePrice > 0)) {
      const card = buildManualCardDataV19_(sym, rawDir, null, null, cfg, {}, btcCtxText, {
        verdict: '❌ НЕТ ДАННЫХ НА BITUNIX', vBg: '#F1F5F9', vFc: '#475569',
        reason: 'Проверь тикер (например, ETHUSDT или SOLUSDT)'
      });
      renderManualCardV19_(sh, card, nowStr);
      return handledKey;
    }

    barsByTf = {};
    const kOffset = needTicker ? 1 : 0;
    for (let i = 0; i < tfs.length; i++) {
      const r = resps[i + kOffset];
      if (!r || r.getResponseCode() !== 200) continue;
      try { barsByTf[tfs[i][0]] = parseClosedBarsV19_(r.getContentText(), tfs[i][1], nowMs); } catch (pe) {}
    }
    utcRefManual = extractUtcDayRefFromBarsV19_(barsByTf['1d'] || [], nowMs) || extractUtcDayRefFromBarsV19_(barsByTf['4h'] || [], nowMs);

    const h4Bars = barsByTf['4h'] || [];
    const h4State = h4Bars.length ? extract4hStructureStateV19_(h4Bars, cfg) : { st: 'NO_DATA', reason: 'Пара OPEN на Bitunix, но история 4H свечей ещё не накопилась' };
    const h4Res = evaluateLivePoiFromStateV19_(h4State, livePrice, cfg);
    const mtf = buildBtcMtfChainV19_(barsByTf, livePrice, cfg, sym);
    precomputed = { h4Res: h4Res, mtf: mtf };

    if (sym === 'BTCUSDT' && mtf && mtf.shortCtx) {
      btcCtxText = mtf.shortCtx;
      try { CacheService.getScriptCache().put('BTC_MTF_SHORT_CTX_V19', btcCtxText, 3600); } catch (ce) {}
      try { PropertiesService.getScriptProperties().setProperty('BTC_MTF_SHORT_CTX_V19', btcCtxText); } catch (pe) {}
    }

    if (h4Bars.length >= 20) {
      try {
        const next15m = (Math.floor(nowMs / 900000) + 1) * 900000;
        const secLeft15m = Math.max(60, Math.min(900, Math.ceil((next15m - Date.now()) / 1000) + 10));
        const snapStr = JSON.stringify({ h4State: h4State, mtf: mtf, utcRef: utcRefManual, cachedPrice: livePrice });
        if (utf8ByteLenV19_(snapStr) < 95000) CacheService.getScriptCache().put(cacheKey, snapStr, secLeft15m);
      } catch (ce) {}
    }
  }

  if (!(livePrice > 0)) {
    const card = buildManualCardDataV19_(sym, rawDir, null, null, cfg, {}, btcCtxText, {
      verdict: '❌ НЕТ ДАННЫХ НА BITUNIX', vBg: '#F1F5F9', vFc: '#475569',
      reason: 'Проверь тикер (например, ETHUSDT или SOLUSDT)'
    });
    renderManualCardV19_(sh, card, nowStr);
    return handledKey;
  }

  if (utcRefManual > 0) chgPct = calcUtcDayChgPctV19_(livePrice, utcRefManual, chgPct);

  // Объём 7 бирж берём мгновенно из фонового кэша (без синхронного опроса 6 внешних бирж на клик)
  const vol7Cached = getCachedVol7FastV19_(sym);
  const extCached = vol7Cached > 0 ? null : cacheGetChunkedV19_('EXT_VOL7_V195_');
  const extMapManual = (extCached && extCached.map) ? extCached.map : {};
  const hasExtVol = Boolean(vol7Cached > 0 || Object.keys(extMapManual).length > 0);
  const tradfiApiCached = cacheGetChunkedV19_('BITUNIX_TRADFI_API_V19_');
  const card = buildManualCardDataV19_(
    sym, rawDir,
    { price: livePrice, chgPct: chgPct, bv24: bv24, vol7Override: vol7Cached, hasExtVol: hasExtVol, tradfiApiSet: tradfiApiCached, precomputed: precomputed },
    barsByTf || {}, cfg, extMapManual, btcCtxText || 'BTC LuxAlgo: —', null
  );
  renderManualCardV19_(sh, card, nowStr);
  if (!silent) ss.toast('Карточка ' + sym + ' (' + rawDir + ') обновлена.', '✅ ПРОВЕРКА ВХОДА', 5);
  return handledKey;
}


// ===================== ВКЛАДКА «📡 РЫНОК LIVE (ВСЕ ПАРЫ)» =====================
function ensureLiveTabV19_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_LIVE_V19);
  const needInit = (!sh) || forceStyle || (sh.getMaxColumns() < LIVE_COLS_V19) || (String(sh.getRange('G3').getValue() || '').indexOf('Реал. объём') < 0);
  if (!sh) sh = ss.insertSheet(TAB_LIVE_V19);

  if (needInit) {
    safeClearSheetV19_(sh, 4, LIVE_COLS_V19);
    const hdr = [
      ['📡 РЫНОК BITUNIX LIVE — ВСЕ OPEN USDT-ФЬЮЧЕРСЫ + РЕАЛЬНЫЙ ОБЪЁМ 24Ч (7 БИРЖ: Bitunix, OKX, Gate, Bitget, MEXC, KuCoin, Hyperliquid)', '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка...', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Рынок', 'Цена (Live)', 'Изм. день UTC (%)', 'Макс 24ч', 'Мин 24ч', 'Реал. объём 24ч (7 бирж, $)', 'Объём 24ч Bitunix ($)', 'Доля Bitunix (%)', 'Биржи (Реальный объём 24ч)', 'График Bitunix']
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

function writeLiveMarketSheetV19_(ss, tickers, ext, forceStyle, listInfo) {
  const extMap = (ext && ext.map) ? ext.map : {};
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
  const exLabels = [['okx', 'OKX'], ['bg', 'Bitget'], ['gate', 'Gate'], ['hl', 'HL'], ['mexc', 'MEXC'], ['kc', 'KuCoin']];

  let totalRealAll = 0, totalBitunix = 0;
  const rowsObj = tickers.map(t => {
    const exData = calcExtVolMapV19_(t.sym, t.mkt, t.last, extMap);
    const parts = [];
    exLabels.forEach(p => {
      const v = Number(exData.byEx[p[0]] || 0);
      if (v > 0) parts.push({ name: p[1], v: v });
    });
    const qv = (isFinite(Number(t.qv)) && Number(t.qv) > 0) ? Number(t.qv) : 0;
    const chgNum = isFinite(Number(t.chgPct)) ? Number(Number(t.chgPct).toFixed(2)) : 0;
    if (qv > 0) parts.push({ name: 'Bitunix', v: qv });
    parts.sort((a, b) => b.v - a.v);
    const totalReal = qv + exData.sum;
    const sharePct = totalReal > 0 ? (qv / totalReal) * 100 : 0;
    totalRealAll += totalReal;
    totalBitunix += qv;
    return {
      totalReal: totalReal,
      row: [
        t.sym, t.mkt, t.last, chgNum, t.high, t.low,
        totalReal, qv, Number(sharePct.toFixed(1)),
        parts.length ? parts.map(p => p.name + ' ' + fmtVolV19_(p.v)).join(' · ') : '—',
        'https://www.bitunix.com/contract-trade/' + encodeURIComponent(t.sym)
      ]
    };
  });

  rowsObj.sort((a, b) => b.totalReal - a.totalReal);
  const vals = rowsObj.map(x => x.row);
  try {
    const vol7Map = {};
    for (let i = 0; i < rowsObj.length; i++) {
      const r0 = rowsObj[i].row;
      if (r0 && r0[0] && rowsObj[i].totalReal > 0) vol7Map[r0[0]] = Math.round(rowsObj[i].totalReal);
    }
    cachePutChunkedV19_('VOL7_MAP_V19_', vol7Map, 2400);
  } catch (ve) {}

  const initInfo = ensureLiveTabV19_(ss, Boolean(forceStyle));
  const sh = initInfo.sh;
  const listBadge = (listInfo && listInfo.badge) ? (' | ' + listInfo.badge) : '';
  sh.getRange('A2').setValue(
    'Активно (OPEN USDT): ' + vals.length + listBadge + ' | Объём 24ч (7 бирж): ' + fmtVolV19_(totalRealAll) +
    ' | Bitunix: ' + fmtVolV19_(totalBitunix) + ' | Биржи: ' + (ext ? ext.okCount : 0) + '/6 | Обновлено: ' + nowStr
  );

  if (vals.length) {
    const prevLast = sh.getLastRow();
    const needRows = vals.length + 3;
    if (sh.getMaxRows() < needRows) sh.insertRowsAfter(sh.getMaxRows(), needRows - sh.getMaxRows());
    sh.getRange(4, 1, vals.length, LIVE_COLS_V19).setValues(vals);
    if (prevLast > needRows) sh.getRange(needRows + 1, 1, prevLast - needRows, LIVE_COLS_V19).clearContent();
    try { const mr = sh.getMaxRows(); if (mr > needRows) sh.deleteRows(needRows + 1, mr - needRows); } catch (de) {}

    if (initInfo.didInit || forceStyle || needRows !== prevLast) {
      sh.getRange(4, 1, vals.length, LIVE_COLS_V19).setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle');
      sh.getRange(4, 1, vals.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
      sh.getRange(4, 2, vals.length, 1).setHorizontalAlignment('center');
      sh.getRange(4, 3, vals.length, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 4, vals.length, 1).setNumberFormat('+0.00"%";-0.00"%";0.00"%"').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 5, vals.length, 2).setNumberFormat('General').setHorizontalAlignment('right');
      sh.getRange(4, 7, vals.length, 2).setNumberFormat('$#,##0').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 9, vals.length, 1).setNumberFormat('0.0"%"').setHorizontalAlignment('center');
      sh.getRange(4, 10, vals.length, 2).setFontSize(8.5).setHorizontalAlignment('left');

      const dColRange = sh.getRange(4, 4, vals.length, 1);
      const rules = [
        SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0).setBackground('#DCFCE7').setFontColor('#166534').setRanges([dColRange]).build(),
        SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setBackground('#FEE2E2').setFontColor('#991B1B').setRanges([dColRange]).build()
      ];
      sh.setConditionalFormatRules(rules);
      try {
        if (sh.getFilter()) sh.getFilter().remove();
        sh.getRange(3, 1, vals.length + 1, LIVE_COLS_V19).createFilter();
      } catch (fe) {}
    }
  } else {
    const prevLast = sh.getLastRow();
    if (prevLast >= 4) sh.getRange(4, 1, prevLast - 3, LIVE_COLS_V19).clearContent();
    try { sh.clearConditionalFormatRules(); } catch (ce) {}
    try { if (sh.getFilter()) sh.getFilter().remove(); } catch (fe) {}
  }
  return { count: vals.length };
}


// ===================== УПРАВЛЕНИЕ ВКЛАДКАМИ, ТРИГГЕРАМИ И КОМАНДАМИ МЕНЮ =====================
function cleanupAndOrderTabsV19_(ss) {
  // 1. Гарантируем наличие вкладки BTC, затем СРАЗУ удаляем все лишние старые вкладки
  if (!ss.getSheetByName(TAB_BTC_V19)) ss.insertSheet(TAB_BTC_V19, 0);

  // 1a. Безопасная миграция временных вкладок истории до удаления лишних листов (AUD-01)
  if (ss.getSheetByName('🟢 ИСТОРИЯ LONG') || ss.getSheetByName('🔴 ИСТОРИЯ SHORT')) {
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
    appendAndRenderHistoryV19_(ss, [], Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm'));
  }

  let removed = 0;
  const allSheets = ss.getSheets();
  let remaining = allSheets.length;
  allSheets.forEach(sh => {
    if (KEEP_TABS_V19.indexOf(sh.getName()) < 0 && remaining > 1) {
      try { ss.deleteSheet(sh); removed++; remaining--; } catch (e) {}
    }
  });

  // 2. Инициализируем все 7 рабочих вкладок (без конфликта объединённых ячеек)
  ensurePoiTabV19_(ss, TAB_LONG_POI_V19, true);
  ensurePoiTabV19_(ss, TAB_SHORT_POI_V19, false);
  ensureHistoryTabV19_(ss);
  ensureManualTabV19_(ss, false);
  ensureLiveTabV19_(ss, false);
  ensureSettingsTabV19_(ss, false);

  // 3. Выставляем строгий порядок вкладок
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

function setupAndRunV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    ss.toast('Сканер уже выполняется в фоне — подожди 15–30 секунд и повтори.', '⏳ Занято', 6);
    return;
  }
  try {
    const t0 = Date.now();
    ss.toast('Настраиваю ' + VERSION_V19 + ' (ВСЕ ~800+ OPEN пар + листинг/делистинг + кэш 4H) и запускаю скан...', '🚀 Запуск ' + VERSION_V19, 10);

    // Пересоздаём собственные триггеры ДО длинного холодного скана, чтобы авто-скан и onEdit гарантированно установились
    ScriptApp.getProjectTriggers().forEach(t => {
      const fn = t.getHandlerFunction();
      if (fn === 'tickScan4hPoi30mV195' || fn === 'onEditV195') {
        ScriptApp.deleteTrigger(t);
      }
    });
    ScriptApp.newTrigger('tickScan4hPoi30mV195').timeBased().everyMinutes(30).create();
    ScriptApp.newTrigger('onEditV195').forSpreadsheet(ss).onEdit().create();

    const removed = cleanupAndOrderTabsV19_(ss);
    const res = run4hPoiScanV19_(ss, true, true, true);

    // Привязываем выпадающий список тикеров из обновлённого РЫНОК LIVE и пересчитываем сохранённые тикеры при наличии бюджета времени
    ensureManualTabV19_(ss, true);
    if ((Date.now() - t0) < 300000) {
      try { checkManualEntriesMenuV195(true, true); } catch (me) {}
    }

    const btcSh = ss.getSheetByName(TAB_BTC_V19);
    if (btcSh) ss.setActiveSheet(btcSh);
    try { openWatchlistSidebarV195(); } catch (se) {}

    if (res && res.aborted) {
      ss.toast(
        'Скан прерван: ' + (res.error || res.reason || 'ошибка API') + ' | OPEN пар: ' + (res.liveCount || 0) +
        ' | Удалено лишних вкладок: ' + removed + ' | Авто-скан 30 мин ВКЛ.',
        '⚠️ Структура 4H ' + VERSION_V19,
        10
      );
    } else {
      ss.toast(
        'Готово за ' + res.sec + 'с! OPEN пар: ' + res.liveCount + ' (проверено 4H: ' + res.scanned + ')' +
        ' | 🟢 LONG POI: ' + res.longCount + ' · 🔴 SHORT POI: ' + res.shortCount +
        ' | Удалено лишних вкладок: ' + removed + ' | Авто-скан 30 мин ВКЛ.',
        '✅ Структура 4H ' + VERSION_V19,
        10
      );
    }
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function scan4hPoiMenuV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    ss.toast('Авто-скан уже идёт в фоне — подожди 15–30 секунд.', '⏳ Занято', 6);
    return;
  }
  try {
    ss.toast('Сканирую ВСЕ OPEN пары Bitunix + листинг/делистинг + свежий вход в POI (50–88%)...', '🔄 Скан 4H POI', 8);
    const res = run4hPoiScanV19_(ss, false, true, false);
    if (res && res.aborted) {
      ss.toast('Скан прерван: ' + (res.error || res.reason || 'ошибка API') + ' | OPEN: ' + (res.liveCount || 0) + ' · 4H проверено: ' + (res.scanned || 0), '⚠️ Скан 4H прерван', 10);
    } else {
      ss.toast('Готово за ' + res.sec + 'с! OPEN: ' + res.liveCount + ' · 4H проверено: ' + res.scanned + ' | 🟢 LONG: ' + res.longCount + ' · 🔴 SHORT: ' + res.shortCount, '✅ Скан 4H завершён', 8);
    }
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function refreshLiveMarketMenuV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    ss.toast('Сканер сейчас занят — повтори через 15 секунд.', '⏳ Занято', 5);
    return;
  }
  try {
    ss.toast('Обновляю все OPEN пары Bitunix + трекер листинга/делистинга + объём 7 бирж...', '📡 РЫНОК LIVE', 6);
    const bx = fetchBitunixTickersV19_();
    if (!bx || !Array.isArray(bx.tickers) || !bx.tickers.length) {
      ss.toast('Bitunix /tickers вернул 0 строк — прежние данные сохранены.', '⚠️ РЫНОК LIVE', 6);
      return;
    }
    const today00Utc = Math.floor(Date.now() / 86400000) * 86400000;
    const utcRefMap = cacheGetChunkedV19_('UTC_DAY_REF_V19_' + today00Utc + '_') || {};
    bx.tickers.forEach(t => {
      if (utcRefMap[t.sym] > 0) t.chgPct = calcUtcDayChgPctV19_(t.last, utcRefMap[t.sym], t.chgPct);
    });
    const ext = fetchExternalVolsV19_(true);
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
    const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const cfg = readSettingsV19_(ss);
    const listInfo = bx.freshOpenSet
      ? syncListingDelistingV19_(bx.openSyms, nowStr)
      : { listed: [], delisted: [], changed: false, badge: 'Листинг/делистинг: кэш OPEN' };
    const res = writeLiveMarketSheetV19_(ss, bx.tickers, ext, true, listInfo);
    if (cfg.emailEnabled && listInfo.changed) {
      notifyListingDelistingEmailV19_(ss, cfg, listInfo, nowStr);
    }
    ss.toast('Обновлено ' + res.count + ' OPEN пар | ' + listInfo.badge, '✅ РЫНОК LIVE готов', 6);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function testEmailNotificationMenuV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = readSettingsV19_(ss);
  const effUser = (typeof Session !== 'undefined' && Session && typeof Session.getEffectiveUser === 'function') ? Session.getEffectiveUser() : null;
  const effEmail = (effUser && typeof effUser.getEmail === 'function') ? effUser.getEmail() : '';
  const ownerObj = (typeof ss.getOwner === 'function') ? ss.getOwner() : null;
  const ownerEmail = (ownerObj && typeof ownerObj.getEmail === 'function') ? ownerObj.getEmail() : '';
  const recipient = String(cfg.emailTo || effEmail || ownerEmail || '').trim();
  if (!recipient) {
    ss.toast('Не найден email получателя — укажи свой адрес в ⚙️ НАСТРОЙКИ (B11).', '⚠️ Нет email', 7);
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    ss.toast('Некорректный формат email (' + recipient + ') — проверь ячейку B11 в ⚙️ НАСТРОЙКИ.', '⚠️ Ошибка email', 7);
    return;
  }
  const quota = MailApp.getRemainingDailyQuota();
  if (quota <= 0) {
    ss.toast('Суточная квота Gmail (MailApp) исчерпана — повтори завтра.', '⚠️ Квота 0', 7);
    return;
  }
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  try {
    MailApp.sendEmail({
      to: recipient,
      subject: '✅ Тест уведомлений Bitunix LuxAlgo ' + VERSION_V19,
      body: 'Уведомления работают корректно (' + nowStr + ').\n\nТы будешь получать письма при:\n• появлении новой пары на листах 🟢 4H LONG / 🔴 4H SHORT (Зона POI)\n• листинге или делистинге OPEN *USDT фьючерсов на Bitunix\n\nСтатус B10 (вкл/выкл): ' + (cfg.emailEnabled ? 'ДА' : 'НЕТ') + '\nОстаток дневной квоты MailApp: ' + (quota - 1) + '\nТаблица: ' + ss.getUrl()
    });
    ss.toast('Тестовое письмо отправлено на ' + recipient + ' (остаток квоты: ' + (quota - 1) + ').', '✉️ Письмо отправлено', 7);
  } catch (e) {
    Logger.log('testEmailNotificationMenuV195 err: ' + e);
    ss.toast('Ошибка отправки письма: ' + (e && e.message ? e.message : e), '❌ Ошибка MailApp', 8);
  }
}

function resetSettingsMenuV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    ss.toast('Сканер сейчас занят — повтори через 10–15 секунд.', '⏳ Занято', 5);
    return;
  }
  try {
    ensureSettingsTabV19_(ss, true);
    invalidateSettingsCacheV19_();
    ss.toast('Вкладка ⚙️ НАСТРОЙКИ сброшена к проверенным значениям по умолчанию (0 = ВСЕ OPEN пары).', '✅ Готово', 5);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function checkManualEntriesMenuV195(silent, skipLock) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let lock = null;
  if (!skipLock) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      if (!silent) ss.toast('Сканер сейчас занят — повтори через 10–15 секунд.', '⏳ Занято', 5);
      return;
    }
  }
  try {
    const sh = ensureManualTabV19_(ss, false);
    if (!silent) ss.setActiveSheet(sh);
    runManualCheckV19_(ss, sh, Boolean(silent));
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (le) {}
    }
  }
}

function clearManualEntriesMenuV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    ss.toast('Сканер сейчас занят — повтори через 10–15 секунд.', '⏳ Занято', 5);
    return;
  }
  try {
    const sh = ensureManualTabV19_(ss, false);
    sh.getRange('B2').clearContent();
    sh.getRange('D2').setValue('LONG');
    ensureManualTabV19_(ss, true);
    ss.toast('Карточка проверки очищена.', '🗑 Готово', 4);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function stopAllTriggersV195() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(t => {
    const fn = t.getHandlerFunction();
    if (fn === 'tickScan4hPoi30mV195' || fn === 'onEditV195') {
      ScriptApp.deleteTrigger(t);
      n++;
    }
  });
  SpreadsheetApp.getUi().alert('Авто-триггеры сканера остановлены (удалено: ' + n + ').');
}

function tickScan4hPoi30mV195() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    run4hPoiScanV19_(ss, false, false, false);
  } catch (e) {
    Logger.log('tickScan4hPoi30mV195 err: ' + e);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function onEditV195(e) {
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet();
    const shName = sh.getName();
    if (shName === TAB_SETTINGS_V19) {
      invalidateSettingsCacheV19_();
      return;
    }
    if (shName !== TAB_MANUAL_V19) return;
    const rStart = e.range.getRow();
    const rEnd = rStart + e.range.getNumRows() - 1;
    const cStart = e.range.getColumn();
    const cEnd = cStart + e.range.getNumColumns() - 1;
    const hitsRow2 = (rStart <= 2 && rEnd >= 2);
    const hitsB2 = (cStart <= 2 && cEnd >= 2);
    const hitsD2 = (cStart <= 4 && cEnd >= 4);
    if (!hitsRow2 || (!hitsB2 && !hitsD2)) return;

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      try { sh.getParent().toast('Сканер сейчас занят — повтори выбор через 15 секунд.', '⏳ ПРОВЕРКА ВХОДА', 5); } catch (te) {}
      return;
    }
    try {
      const ss = sh.getParent();
      ensureManualTabV19_(ss, false);
      const handledKey = runManualCheckV19_(ss, sh, true);
      const afterBD = sh.getRange('B2:D2').getValues()[0];
      const rawAfterDir = String(afterBD[2] || '').trim().toUpperCase();
      const normAfterDir = (rawAfterDir === 'LONG' || rawAfterDir === 'SHORT') ? rawAfterDir : 'LONG';
      const afterKey = String(afterBD[0] || '').trim().toUpperCase() + '|' + normAfterDir;
      if (typeof handledKey === 'string' && afterKey !== handledKey) {
        runManualCheckV19_(ss, sh, true);
      }
    } finally {
      try { lock.releaseLock(); } catch (le) {}
    }
  } catch (err) {
    Logger.log('onEditV195 err: ' + err);
  }
}


// ===================== БОКОВАЯ ПАНЕЛЬ В СТИЛЕ TRADINGVIEW (ЛОНГ / ШОРТ / ПОСМОТРЕТЬ / ВСЕ) =====================
/** @legacy Оставлено для обратной совместимости с тестом 34 (мультикорзины — setSidebarBucketMapV19_). */
function toggleWatchlistListV19_(list, sym) {
  const s = String(sym || '').toUpperCase().trim();
  const clean = [];
  const seen = {};
  (list || []).forEach(x => {
    const u = String(x || '').toUpperCase().trim();
    if (isUsdtFuturesSymV19_(u) && !seen[u]) {
      seen[u] = true;
      clean.push(u);
    }
  });
  if (!isUsdtFuturesSymV19_(s)) return clean;
  const idx = clean.indexOf(s);
  if (idx >= 0) clean.splice(idx, 1);
  else clean.unshift(s);
  return clean;
}

function setSidebarBucketMapV19_(rawMap, sym, bucket, explicit) {
  const isExplicit = (explicit && typeof explicit === 'object') ? Boolean(explicit.explicit) : Boolean(explicit);
  const allowed = { long: 1, short: 1, watch: 1 };
  const out = {};
  if (rawMap && typeof rawMap === 'object') {
    Object.keys(rawMap).forEach(k => {
      const u = String(k || '').toUpperCase().trim();
      const v = String(rawMap[k] || '').toLowerCase().trim();
      if (isUsdtFuturesSymV19_(u) && allowed[v]) {
        out[u] = v;
      }
    });
  }

  const s = String(sym || '').toUpperCase().trim();
  if (isUsdtFuturesSymV19_(s)) {
    const b = String(bucket || '').toLowerCase().trim();
    if (!b || b === 'none' || !allowed[b]) {
      delete out[s];
    } else if (!isExplicit && out[s] === b) {
      delete out[s];
    } else {
      out[s] = b;
    }
  }

  return out;
}

function readSidebarBucketsV19_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const chunkCnt = Number(props.getProperty('SIDEBAR_BUCKETS_V19_N') || 0);
    if (Number.isInteger(chunkCnt) && chunkCnt > 0 && chunkCnt <= 50) {
      let joined = '';
      for (let i = 0; i < chunkCnt; i++) {
        const part = props.getProperty('SIDEBAR_BUCKETS_V19_' + i);
        if (part == null) { joined = ''; break; }
        joined += part;
      }
      if (joined) {
        return setSidebarBucketMapV19_(JSON.parse(joined), '', '');
      }
    }
    const raw = props.getProperty('SIDEBAR_BUCKETS_V19') || '';
    if (raw) {
      const parsed = JSON.parse(raw);
      return setSidebarBucketMapV19_(parsed, '', '');
    }
    const legacy = props.getProperty('WATCHLIST_V19') || '';
    if (legacy) {
      const migrated = {};
      legacy.split(',').forEach(x => {
        const u = String(x || '').toUpperCase().trim();
        if (isUsdtFuturesSymV19_(u)) migrated[u] = 'watch';
      });
      return setSidebarBucketMapV19_(migrated, '', '');
    }
  } catch (e) {}
  return {};
}

function saveSidebarBucketsV19_(bucketsMap) {
  try {
    const clean = setSidebarBucketMapV19_(bucketsMap, '', '');
    const props = PropertiesService.getScriptProperties();
    const raw = JSON.stringify(clean);
    const prevChunks = Number(props.getProperty('SIDEBAR_BUCKETS_V19_N') || 0);
    if (utf8ByteLenV19_(raw) <= 8000) {
      props.setProperty('SIDEBAR_BUCKETS_V19', raw);
      if (prevChunks > 0) {
        try { props.deleteProperty('SIDEBAR_BUCKETS_V19_N'); } catch (de) {}
        for (let i = 0; i < prevChunks; i++) { try { props.deleteProperty('SIDEBAR_BUCKETS_V19_' + i); } catch (de) {} }
      }
    } else {
      const chunkSize = 7500;
      const chunks = [];
      for (let i = 0; i < raw.length; i += chunkSize) chunks.push(raw.slice(i, i + chunkSize));
      const chunkMap = { SIDEBAR_BUCKETS_V19_N: String(chunks.length) };
      for (let i = 0; i < chunks.length; i++) chunkMap['SIDEBAR_BUCKETS_V19_' + i] = chunks[i];
      props.setProperties(chunkMap, false);
      try { props.deleteProperty('SIDEBAR_BUCKETS_V19'); } catch (de) {}
      for (let i = chunks.length; i < prevChunks; i++) { try { props.deleteProperty('SIDEBAR_BUCKETS_V19_' + i); } catch (de) {} }
    }
    const watchOnly = Object.keys(clean).filter(k => clean[k] === 'watch');
    let wStr = watchOnly.join(',');
    if (utf8ByteLenV19_(wStr) > 8000) wStr = wStr.slice(0, 7900).replace(/,[^,]*$/, '');
    props.setProperty('WATCHLIST_V19', wStr);
    return clean;
  } catch (e) {
    Logger.log('saveSidebarBucketsV19_ err: ' + e);
    throw e;
  }
}

function setSidebarBucketV195(sym, bucket, explicit) {
  const lock = LockService.getScriptLock();
  const locked = lock.tryLock(5000);
  if (!locked) {
    throw new Error('Список корзин занят другим обновлением — повтори через пару секунд');
  }
  try {
    const next = setSidebarBucketMapV19_(readSidebarBucketsV19_(), sym, bucket, explicit);
    return saveSidebarBucketsV19_(next);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function openWatchlistSidebarV195() {
  const html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('📊 Воронка Bitunix (TradingView)')
    .setWidth(320);
  SpreadsheetApp.getUi().showSidebar(html);
}

function utf8ByteLenV19_(str) {
  const s = String(str || '');
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.newBlob === 'function') {
    try { return Utilities.newBlob(s).getBytes().length; } catch (e) {}
  }
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

function packSidebarPipelineV19_(waitPoiList, waitBosList) {
  const pack = (arr) => {
    const sorted = (arr || []).slice().sort((a, b) =>
      ((Number(b && b.eff) || 0) - (Number(a && a.eff) || 0)) ||
      ((Number(b && b.totalVol24) || 0) - (Number(a && a.totalVol24) || 0))
    );
    const out = [];
    const seen = {};
    sorted.forEach(x => {
      const s = String(x && x.sym || '').toUpperCase().trim();
      const d = (x && x.dir === 'SHORT') ? 'S' : (x && x.dir === 'LONG' ? 'L' : '');
      if (!isUsdtFuturesSymV19_(s) || !d || seen[s]) return;
      seen[s] = true;
      out.push({
        s: s,
        d: d,
        p: Number(x.price || 0),
        r: (x.retrace != null && isFinite(Number(x.retrace))) ? Math.round(Number(x.retrace)) : null,
        i: String(x.inv || ''),
        e: Number(x.eff || 0)
      });
    });
    return out;
  };
  return { wp: pack(waitPoiList), wb: pack(waitBosList) };
}

function unpackSidebarPipelineV19_(packed) {
  const unpack = (arr) => {
    const out = [];
    (arr || []).forEach(x => {
      const sym = String(x && x.s || '').toUpperCase().trim();
      if (!isUsdtFuturesSymV19_(sym)) return;
      out.push({
        sym: sym,
        dir: (x.d === 'S') ? 'SHORT' : 'LONG',
        price: Number(x.p || 0),
        retrace: (x.r != null) ? Number(x.r) : null,
        inv: String(x.i || ''),
        eff: Number(x.e || 0)
      });
    });
    return out;
  };
  return {
    waitPoi: unpack(packed && packed.wp),
    waitBos: unpack(packed && packed.wb)
  };
}

function saveSidebarPipelineV19_(waitPoiList, waitBosList) {
  try {
    const packed = packSidebarPipelineV19_(waitPoiList, waitBosList);
    cachePutChunkedV19_('SIDEBAR_PIPE_V19_', packed, 14400);
    // Компактная резервная копия в PropertiesService (строго <= 8000 байт UTF-8)
    let propObj = { wp: packed.wp.slice(), wb: packed.wb.slice() };
    let raw = JSON.stringify(propObj);
    while (utf8ByteLenV19_(raw) > 8000 && (propObj.wp.length > 0 || propObj.wb.length > 0)) {
      if (propObj.wp.length >= propObj.wb.length) propObj.wp.pop();
      else propObj.wb.pop();
      raw = JSON.stringify(propObj);
    }
    if (utf8ByteLenV19_(raw) <= 8000) {
      PropertiesService.getScriptProperties().setProperty('SIDEBAR_PIPE_V19', raw);
    } else {
      PropertiesService.getScriptProperties().setProperty('SIDEBAR_PIPE_V19', '{"wp":[],"wb":[]}');
    }
  } catch (e) {
    Logger.log('saveSidebarPipelineV19_ err: ' + e);
  }
}

function readSidebarPipelineV19_() {
  try {
    const cached = cacheGetChunkedV19_('SIDEBAR_PIPE_V19_');
    if (cached && (Array.isArray(cached.wp) || Array.isArray(cached.wb))) {
      return unpackSidebarPipelineV19_(cached);
    }
    const raw = PropertiesService.getScriptProperties().getProperty('SIDEBAR_PIPE_V19') || '';
    if (raw) {
      return unpackSidebarPipelineV19_(JSON.parse(raw));
    }
  } catch (e) {}
  return { waitPoi: [], waitBos: [] };
}

function getSidebarDataV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const all = [];
  const liveSh = ss.getSheetByName(TAB_LIVE_V19);
  if (liveSh && liveSh.getLastRow() >= 4) {
    const vals = liveSh.getRange(4, 1, liveSh.getLastRow() - 3, 7).getValues();
    for (let i = 0; i < vals.length; i++) {
      const r = vals[i];
      const sym = String(r[0] || '').toUpperCase().trim();
      if (!isUsdtFuturesSymV19_(sym)) continue;
      all.push({
        sym: sym,
        mkt: String(r[1] || 'Крипто'),
        price: Number(r[2] || 0),
        chg: Number(r[3] || 0),
        vol: Number(r[6] || 0)
      });
    }
  }

  // Подтягиваем реальные LIVE-цены напрямую с Bitunix (1 быстрый запрос) и считаем % строго от 00:00 UTC
  let livePriceMap = null;
  try {
    const rLive = UrlFetchApp.fetch('https://fapi.bitunix.com/api/v1/futures/market/tickers', { muteHttpExceptions: true });
    if (rLive && rLive.getResponseCode() === 200) {
      const jLive = JSON.parse(rLive.getContentText());
      const codeOk = (jLive.code === undefined) || (jLive.code !== null && typeof jLive.code !== 'boolean' && String(jLive.code).trim() !== '' && Number(jLive.code) === 0);
      if (codeOk && Array.isArray(jLive.data)) {
        const tmpMap = {};
        let liveCount = 0;
        for (let i = 0; i < jLive.data.length; i++) {
          const t = jLive.data[i];
          if (!t || typeof t !== 'object') continue;
          const s = String(t.symbol || '').toUpperCase().trim();
          if (!isUsdtFuturesSymV19_(s)) continue;
          const lp = firstPosNumV19_(t.lastPrice, t.last, t.markPrice);
          if (lp > 0) {
            tmpMap[s] = lp;
            liveCount++;
          }
        }
        if (liveCount > 0) livePriceMap = tmpMap;
      }
    }
  } catch (le) {
    Logger.log('getSidebarDataV195 live fetch err: ' + le);
  }

  const today00Utc = Math.floor(Date.now() / 86400000) * 86400000;
  const utcRefMap = cacheGetChunkedV19_('UTC_DAY_REF_V19_' + today00Utc + '_') || {};
  let utcSyncedCount = 0;
  for (let i = 0; i < all.length; i++) {
    const item = all[i];
    if (livePriceMap && livePriceMap[item.sym] > 0) {
      item.price = livePriceMap[item.sym];
    }
    if (utcRefMap[item.sym] > 0 && item.price > 0) {
      item.chg = Number(calcUtcDayChgPctV19_(item.price, utcRefMap[item.sym], item.chg).toFixed(2));
      utcSyncedCount++;
    }
  }

  const readPoiList = (tabName) => {
    const out = [];
    const sh = ss.getSheetByName(tabName);
    if (!sh || sh.getLastRow() < 4) return out;
    const readCols = Math.min(POI_COLS_V19, sh.getLastColumn());
    if (readCols < 8) return out;
    const tz = ss.getSpreadsheetTimeZone() || 'UTC';
    const vals = sh.getRange(4, 1, sh.getLastRow() - 3, readCols).getValues();
    for (let i = 0; i < vals.length; i++) {
      const r = vals[i];
      const sym = String(r[0] || '').toUpperCase().trim();
      if (!isUsdtFuturesSymV19_(sym)) continue;
      out.push({
        sym: sym,
        price: (livePriceMap && livePriceMap[sym] > 0) ? livePriceMap[sym] : Number(r[2] || 0),
        poiLabel: String(r[3] || ''),
        retrace: Number(r[4] || 0),
        inv: String(r[6] || ''),
        eff: Number(r[7] || 0),
        firstSeen: readCols >= 12 ? formatHistoryTsV19_(r[11], tz) : ''
      });
    }
    return out;
  };

  let scanMeta = '';
  try {
    const lSh = ss.getSheetByName(TAB_LONG_POI_V19) || ss.getSheetByName(TAB_SHORT_POI_V19);
    if (lSh) {
      const a2 = String(lSh.getRange('A2').getValue() || '');
      const mTs = a2.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
      if (mTs) scanMeta = mTs[1];
    }
  } catch (me) {}

  const buckets = readSidebarBucketsV19_();
  const pipe = readSidebarPipelineV19_();
  return {
    all: all,
    longs: readPoiList(TAB_LONG_POI_V19),
    shorts: readPoiList(TAB_SHORT_POI_V19),
    waitPoi: pipe.waitPoi,
    waitBos: pipe.waitBos,
    buckets: buckets,
    watchlist: Object.keys(buckets).filter(k => buckets[k] === 'watch'),
    livePricesOk: Boolean(livePriceMap),
    utcSyncedCount: utcSyncedCount,
    scanMeta: scanMeta
  };
}

function selectSidebarSymbolV195(sym, dirHint) {
  const cleanSym = String(sym || '').toUpperCase().trim();
  if (!isUsdtFuturesSymV19_(cleanSym)) {
    throw new Error('Поддерживаются только Bitunix OPEN *USDT фьючерсы');
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) {
    throw new Error('Таблица занята обновлением — попробуй ещё раз');
  }
  try {
    const sh = ensureManualTabV19_(ss, false);
    try {
      if (ss.getActiveSheet().getName() !== TAB_MANUAL_V19) ss.setActiveSheet(sh);
    } catch (ae) { ss.setActiveSheet(sh); }
    const dh = String(dirHint || '').toUpperCase().trim();
    if (dh === 'LONG' || dh === 'SHORT') {
      sh.getRange('B2').setValue(cleanSym);
      sh.getRange('D2').setValue(dh);
    } else {
      sh.getRange('B2').setValue(cleanSym);
    }
    runManualCheckV19_(ss, sh, true, { sym: cleanSym, dir: dh });
    return { ok: true, sym: cleanSym };
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function refreshAllFromSidebarV195() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    throw new Error('Сканер уже обновляется — подожди 15–30 секунд');
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const res = run4hPoiScanV19_(ss, false, true, false);
    const mSh = ss.getSheetByName(TAB_MANUAL_V19);
    if (mSh && String(mSh.getRange('B2').getValue() || '').trim()) {
      try { runManualCheckV19_(ss, mSh, true); } catch (me) {}
    }
    return Object.assign(getSidebarDataV195(), { scanSummary: res });
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}


// ===================== ИСТОРИЯ POI (СВОРАЧИВАНИЕ ПО МЕСЯЦАМ / НЕДЕЛЯМ / ДНЯМ, БЕЗ ЛИМИТОВ) =====================
function formatHistoryTsV19_(val, tz) {
  if (val == null || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
      try { return Utilities.formatDate(val, tz || 'UTC', 'yyyy-MM-dd HH:mm'); } catch (e) {}
    }
    const p2 = (n) => (n < 10 ? '0' + n : String(n));
    return val.getUTCFullYear() + '-' + p2(val.getUTCMonth() + 1) + '-' + p2(val.getUTCDate()) + ' ' + p2(val.getUTCHours()) + ':' + p2(val.getUTCMinutes());
  }
  const s = String(val).trim();
  let y, mo, d, hh, mm;
  const isoM = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (isoM) {
    y = Number(isoM[1]); mo = Number(isoM[2]); d = Number(isoM[3]); hh = Number(isoM[4]); mm = Number(isoM[5]);
  } else {
    const ruM = s.match(/^(\d{2})\.(\d{2})\.(\d{4})[ T](\d{2}):(\d{2})/);
    if (!ruM) return '';
    d = Number(ruM[1]); mo = Number(ruM[2]); y = Number(ruM[3]); hh = Number(ruM[4]); mm = Number(ruM[5]);
  }
  if (!(y >= 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59)) return '';
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== (mo - 1) || check.getUTCDate() !== d) return '';
  const p2 = (n) => (n < 10 ? '0' + n : String(n));
  return String(y) + '-' + p2(mo) + '-' + p2(d) + ' ' + p2(hh) + ':' + p2(mm);
}

function extractInvPrefixV19_(invStr) {
  const s = String(invStr || '').trim();
  const idx = s.indexOf(' (');
  return (idx >= 0 ? s.slice(0, idx) : s).trim();
}

function parseHistoryNumV19_(val, stripPct) {
  if (val === '' || val == null || typeof val === 'boolean') return '';
  if (typeof val === 'number') return isFinite(val) ? val : '';
  let s = String(val).replace(/[\u00A0\u202F\s]+/g, '');
  if (!s || s === '—' || s === '-' || s.toUpperCase() === 'N/A') return '';
  if (stripPct && s.endsWith('%')) s = s.slice(0, -1);
  s = s.replace(/,/g, '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return '';
  const n = Number(s);
  return isFinite(n) ? n : '';
}

function normalizeInvPrefixV19_(val) {
  let s = extractInvPrefixV19_(val).replace(/[\u00A0\u202F\s]+/g, '').replace(/,/g, '.');
  if (!s || s === '—' || s === '-' || s.toUpperCase() === 'N/A') return '';
  const n = parseHistoryNumV19_(s, false);
  if (n !== '' && isFinite(Number(n))) {
    const numVal = Number(n) === 0 ? 0 : Number(n);
    return numVal.toPrecision(8).replace(/(?:\.0+|(\.\d+?)0+)(e[+-]?\d+)?$/i, '$1$2');
  }
  return s;
}

function parseHistoryTsV19_(tsStr) {
  const clean = formatHistoryTsV19_(tsStr, 'UTC');
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), hh = Number(m[4]), mm = Number(m[5]);
  if (!(y >= 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59)) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== (mo - 1) || dt.getUTCDate() !== d) return null;
  const dow = dt.getUTCDay() || 7; // 1=Пн .. 7=Вс
  const thu = new Date(Date.UTC(y, mo - 1, d + 4 - dow));
  const isoYear = thu.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNum = Math.ceil((((thu - yearStart) / 86400000) + 1) / 7);
  const p2 = (n) => (n < 10 ? '0' + n : String(n));
  const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const wdNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const monthKey = m[1] + '-' + m[2];
  const weekKey = monthKey + '|' + isoYear + '-W' + p2(weekNum);
  const dateKey = m[1] + '-' + m[2] + '-' + m[3];
  const monDt = new Date(Date.UTC(y, mo - 1, d - (dow - 1)));
  const sunDt = new Date(Date.UTC(y, mo - 1, d + (7 - dow)));
  const fmtDm = (x) => p2(x.getUTCDate()) + '.' + p2(x.getUTCMonth() + 1);
  return {
    tsStr: m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5],
    y: y, mo: mo, d: d, hh: hh, mm: mm,
    isoYear: isoYear,
    monthKey: monthKey,
    monthLabel: monthNames[mo - 1] + ' ' + y,
    weekKey: weekKey,
    weekNum: weekNum,
    weekRangeStr: fmtDm(monDt) + '–' + fmtDm(sunDt),
    dateKey: dateKey,
    dateLabel: p2(d) + '.' + p2(mo) + '.' + y + ' (' + wdNames[dow - 1] + ')'
  };
}

function readActivePoiSeenMapV19_(ss, existingHistoryRecs, pendingHistoryRecs) {
  const map = Object.create(null);
  const tz = (ss && typeof ss.getSpreadsheetTimeZone === 'function') ? (ss.getSpreadsheetTimeZone() || 'UTC') : 'UTC';
  const tabs = [
    { name: TAB_LONG_POI_V19, dir: 'LONG' },
    { name: TAB_SHORT_POI_V19, dir: 'SHORT' }
  ];
  tabs.forEach(t => {
    try {
      const sh = ss.getSheetByName(t.name);
      if (!sh || sh.getLastRow() < 4) return;
      const cols = Math.min(POI_COLS_V19, sh.getLastColumn());
      if (cols < 7) return;
      const vals = sh.getRange(4, 1, sh.getLastRow() - 3, cols).getValues();
      for (let i = 0; i < vals.length; i++) {
        const r = vals[i];
        const sym = String(r[0] || '').toUpperCase().trim();
        if (!isUsdtFuturesSymV19_(sym)) continue;
        const tsStr = (cols >= 12) ? formatHistoryTsV19_(r[11], tz) : '';
        if (!tsStr) continue;
        map[t.dir + '|' + sym] = {
          firstSeenStr: tsStr,
          invPrefix: extractInvPrefixV19_(r[6]),
          historyByInv: []
        };
      }
    } catch (e) {}
  });
  // Защита от дублей при мерцании (flicker re-entry): подтягиваем историю импульсов с 📜 ИСТОРИЯ POI + отложенный буфер PENDING_HISTORY_RECS_V19
  let histRecs = Array.isArray(existingHistoryRecs) ? existingHistoryRecs.slice() : null;
  if (!histRecs && ss && typeof ss.getSheetByName === 'function') {
    try {
      histRecs = readHistoryRecordsFromSheetV19_(ss.getSheetByName(TAB_HISTORY_V19), tz);
    } catch (he) {
      histRecs = [];
    }
  }
  let pendRecs = Array.isArray(pendingHistoryRecs) ? pendingHistoryRecs : null;
  if (!pendRecs && !Array.isArray(existingHistoryRecs)) {
    try {
      if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
        pendRecs = loadPendingHistoryV19_(PropertiesService.getScriptProperties(), 'PENDING_HISTORY_RECS_V19');
      }
    } catch (pe) {
      pendRecs = [];
    }
  }
  if (pendRecs && pendRecs.length) {
    histRecs = (histRecs || []).concat(pendRecs);
  }
  (histRecs || []).forEach(rec => {
    if (!rec || !rec.dir || !rec.sym || !rec.tsStr) return;
    const sym = String(rec.sym).toUpperCase().trim();
    const dir = (String(rec.dir).toUpperCase().indexOf('SHORT') >= 0) ? 'SHORT' : ((String(rec.dir).toUpperCase().indexOf('LONG') >= 0) ? 'LONG' : '');
    const tsStr = formatHistoryTsV19_(rec.tsStr, tz);
    const invPrefix = rec.invPrefix ? String(rec.invPrefix).trim() : extractInvPrefixV19_(rec.invStr);
    if (!dir || !sym || !tsStr || !invPrefix) return;
    const key = dir + '|' + sym;
    if (!map[key]) {
      map[key] = {
        firstSeenStr: tsStr,
        invPrefix: invPrefix,
        historyByInv: [{ firstSeenStr: tsStr, invPrefix: invPrefix }]
      };
    } else {
      if (!Array.isArray(map[key].historyByInv)) map[key].historyByInv = [];
      const hit = map[key].historyByInv.find(e => sameInvPrefixV19_(e.invPrefix, invPrefix));
      if (hit) {
        if (tsStr < hit.firstSeenStr) hit.firstSeenStr = tsStr;
      } else {
        map[key].historyByInv.push({ firstSeenStr: tsStr, invPrefix: invPrefix });
      }
      if (sameInvPrefixV19_(map[key].invPrefix, invPrefix) && tsStr < map[key].firstSeenStr) {
        map[key].firstSeenStr = tsStr;
      }
    }
  });
  return map;
}

function sameInvPrefixV19_(a, b) {
  const sa = extractInvPrefixV19_(a).replace(/[\u00A0\u202F\s]+/g, '').replace(/,/g, '.');
  const sb = extractInvPrefixV19_(b).replace(/[\u00A0\u202F\s]+/g, '').replace(/,/g, '.');
  const isBlank = (s) => !s || s === '—' || s === '-' || s.toUpperCase() === 'N/A';
  if (isBlank(sa) || isBlank(sb)) return false;
  if (sa === sb) return true;
  const na = parseHistoryNumV19_(sa, false);
  const nb = parseHistoryNumV19_(sb, false);
  if (na !== '' && nb !== '') {
    const scale = Math.max(Math.abs(na), Math.abs(nb));
    if (scale === 0) return true;
    return (Math.abs(na - nb) / scale) <= 1e-6;
  }
  return false;
}

function assignFirstSeenAndCollectHistoryV19_(activeMap, longPoi, shortPoi, nowStr, tz) {
  const aMap = activeMap || {};
  const effTz = tz || 'UTC';
  const cleanNow = formatHistoryTsV19_(nowStr, effTz) || formatHistoryTsV19_(new Date(), effTz);
  const freshRecords = [];
  const processList = (list, dir) => {
    (list || []).forEach(item => {
      const sym = String(item.sym || '').toUpperCase().trim();
      const invPrefix = fmtPriceV19_(item.invLvl);
      const prev = aMap[dir + '|' + sym];
      let matchedFirstSeen = '';
      if (prev && prev.firstSeenStr && sameInvPrefixV19_(prev.invPrefix, invPrefix)) {
        matchedFirstSeen = prev.firstSeenStr;
      } else if (prev && Array.isArray(prev.historyByInv)) {
        const hit = prev.historyByInv.find(h => h && h.firstSeenStr && sameInvPrefixV19_(h.invPrefix, invPrefix));
        if (hit) matchedFirstSeen = hit.firstSeenStr;
      }
      if (matchedFirstSeen) {
        item.firstSeenStr = matchedFirstSeen;
      } else {
        item.firstSeenStr = cleanNow;
        const distNum = parseHistoryNumV19_(item.distInvPct, true);
        const distTxt = (distNum !== '') ? (' (' + Number(distNum).toFixed(2) + '%)') : '';
        let poiLbl = String(item.poiLabel || '');
        if (item.pathMode === 'PATH_A' && poiLbl.indexOf('BOS→Пик') < 0) poiLbl = poiLbl ? (poiLbl + ' · ⚡ BOS→Пик') : '⚡ BOS→Пик';
        else if (item.pathMode === 'PATH_B' && poiLbl.indexOf('C5') < 0) poiLbl = poiLbl ? (poiLbl + ' · ✓ C5') : '✓ C5';
        freshRecords.push({
          tsStr: cleanNow,
          dir: dir,
          sym: sym,
          mkt: item.mkt || 'Крипто',
          price: parseHistoryNumV19_(item.price, false),
          poiLabel: poiLbl,
          retracePct: parseHistoryNumV19_(item.retracePct, true),
          impBoundsStr: String(item.impBoundsStr || ''),
          invStr: invPrefix + distTxt,
          invPrefix: invPrefix,
          eff: parseHistoryNumV19_(item.eff, false),
          volStr: fmtVolV19_(item.totalVol24)
        });
      }
    });
  };
  processList(longPoi, 'LONG');
  processList(shortPoi, 'SHORT');
  return freshRecords;
}

function mergeHistoryRecordsV19_(existingRecords, newRecords, tz) {
  const byKey = Object.create(null);
  const effTz = tz || 'UTC';
  const normBounds = (s) => String(s || '').replace(/\s+/g, '').replace(/,/g, '.').toLowerCase();
  const add = (r) => {
    if (!r || typeof r !== 'object') return;
    const tsStr = formatHistoryTsV19_(r.tsStr, effTz);
    const sym = String(r.sym || '').toUpperCase().trim();
    const dir = (String(r.dir || '').toUpperCase().indexOf('SHORT') >= 0) ? 'SHORT' : ((String(r.dir || '').toUpperCase().indexOf('LONG') >= 0) ? 'LONG' : '');
    if (!tsStr || !parseHistoryTsV19_(tsStr) || !isUsdtFuturesSymV19_(sym) || !dir) return;
    const invPrefix = r.invPrefix ? String(r.invPrefix).trim() : extractInvPrefixV19_(r.invStr);
    const normInv = normalizeInvPrefixV19_(invPrefix);
    const impBoundsStr = String(r.impBoundsStr || '').trim();
    const nb = normBounds(impBoundsStr);
    const nbRawBase = nb ? nb.split('→')[0] : '';
    const nbBase = nbRawBase ? (normalizeInvPrefixV19_(nbRawBase) || nbRawBase) : '';
    // Если заданы границы импульса (HL → HH / LH → LL), дедуплицируем по нормализованному основанию импульса (до →), чтобы продление HH/LL и хвостовые нули не создавали дубль.
    const key = nbBase ? (dir + '|' + sym + '|' + normInv + '|' + nbBase) : (tsStr + '|' + dir + '|' + sym + '|' + normInv);
    const rec = {
      tsStr: tsStr,
      dir: dir,
      sym: sym,
      mkt: String(r.mkt || 'Крипто'),
      price: parseHistoryNumV19_(r.price, false),
      poiLabel: String(r.poiLabel || ''),
      retracePct: parseHistoryNumV19_(r.retracePct, true),
      impBoundsStr: impBoundsStr,
      invStr: String(r.invStr || ''),
      invPrefix: invPrefix,
      eff: parseHistoryNumV19_(r.eff, false),
      volStr: String(r.volStr || '')
    };
    if (!byKey[key] || (nbBase && rec.tsStr < byKey[key].tsStr)) {
      byKey[key] = rec;
    }
  };
  (existingRecords || []).forEach(add);
  (newRecords || []).forEach(add);
  const out = Object.keys(byKey).map(k => byKey[k]);
  out.sort((a, b) => {
    if (a.tsStr !== b.tsStr) return (a.tsStr < b.tsStr) ? 1 : -1;
    if (a.dir !== b.dir) return (a.dir < b.dir) ? -1 : 1;
    if (a.sym !== b.sym) return (a.sym < b.sym) ? -1 : 1;
    const ia = String(a.invPrefix || ''), ib = String(b.invPrefix || '');
    return (ia < ib) ? -1 : ((ia > ib) ? 1 : 0);
  });
  return out;
}

function buildHistoryGroupedModelV19_(records) {
  const sorted = mergeHistoryRecordsV19_(records, []);
  const monthsMap = {};
  const monthsOrder = [];
  let totalLong = 0, totalShort = 0;

  sorted.forEach(rec => {
    const p = parseHistoryTsV19_(rec.tsStr);
    if (!p) return;
    if (rec.dir === 'LONG') totalLong++;
    else totalShort++;

    let mObj = monthsMap[p.monthKey];
    if (!mObj) {
      mObj = { key: p.monthKey, label: p.monthLabel, weeksMap: {}, weeksOrder: [], count: 0, longCnt: 0, shortCnt: 0 };
      monthsMap[p.monthKey] = mObj;
      monthsOrder.push(mObj);
    }
    mObj.count++;
    if (rec.dir === 'LONG') mObj.longCnt++; else mObj.shortCnt++;

    let wObj = mObj.weeksMap[p.weekKey];
    if (!wObj) {
      wObj = { key: p.weekKey, weekNum: p.weekNum, rangeStr: p.weekRangeStr, daysMap: {}, daysOrder: [], count: 0, longCnt: 0, shortCnt: 0 };
      mObj.weeksMap[p.weekKey] = wObj;
      mObj.weeksOrder.push(wObj);
    }
    wObj.count++;
    if (rec.dir === 'LONG') wObj.longCnt++; else wObj.shortCnt++;

    let dObj = wObj.daysMap[p.dateKey];
    if (!dObj) {
      dObj = { key: p.dateKey, label: p.dateLabel, items: [], count: 0, longCnt: 0, shortCnt: 0 };
      wObj.daysMap[p.dateKey] = dObj;
      wObj.daysOrder.push(dObj);
    }
    dObj.count++;
    if (rec.dir === 'LONG') dObj.longCnt++; else dObj.shortCnt++;
    dObj.items.push(rec);
  });

  const rows = [];
  const monthGroups = [];
  const weekGroups = [];
  const dayGroups = [];
  let curRow = 4; // Строки 1-3 — закреплённая шапка

  monthsOrder.forEach(mObj => {
    const mHeaderRow = curRow;
    const mTitle = '📅 МЕСЯЦ: ' + mObj.label + ' (' + mObj.key + ')  ·  Всего: ' + mObj.count + '  (🟢 LONG: ' + mObj.longCnt + ' · 🔴 SHORT: ' + mObj.shortCnt + ')';
    rows.push({ kind: 'MONTH', rowNum: curRow, cells: [mTitle, '', '', '', '', '', '', '', '', '', '', ''] });
    curRow++;
    const mChildStart = curRow;

    mObj.weeksOrder.forEach(wObj => {
      const wHeaderRow = curRow;
      const wTitle = '  📆 Неделя ' + wObj.weekNum + ' (' + wObj.rangeStr + ')  ·  Всего: ' + wObj.count + '  (🟢 ' + wObj.longCnt + ' · 🔴 ' + wObj.shortCnt + ')';
      rows.push({ kind: 'WEEK', rowNum: curRow, cells: [wTitle, '', '', '', '', '', '', '', '', '', '', ''] });
      curRow++;
      const wChildStart = curRow;

      wObj.daysOrder.forEach(dObj => {
        const dHeaderRow = curRow;
        const dTitle = '    🗓 ' + dObj.label + '  ·  Всего: ' + dObj.count + '  (🟢 ' + dObj.longCnt + ' · 🔴 ' + dObj.shortCnt + ')';
        rows.push({ kind: 'DAY', rowNum: curRow, cells: [dTitle, '', '', '', '', '', '', '', '', '', '', ''] });
        curRow++;
        const dChildStart = curRow;

        dObj.items.forEach(rec => {
          rows.push({
            kind: 'EVENT',
            rowNum: curRow,
            rec: rec,
            cells: [
              rec.tsStr,
              rec.dir === 'LONG' ? '🟢 LONG' : '🔴 SHORT',
              rec.sym,
              rec.mkt,
              rec.price,
              rec.poiLabel,
              rec.retracePct,
              rec.impBoundsStr,
              rec.invStr,
              rec.eff,
              rec.volStr,
              ''
            ]
          });
          curRow++;
        });

        const dChildEnd = curRow - 1;
        if (dChildEnd >= dChildStart) {
          dayGroups.push({ headerRow: dHeaderRow, startRow: dChildStart, endRow: dChildEnd, key: dObj.key, monthKey: mObj.key, weekKey: wObj.key });
        }
      });

      const wChildEnd = curRow - 1;
      if (wChildEnd >= wChildStart) {
        weekGroups.push({ headerRow: wHeaderRow, startRow: wChildStart, endRow: wChildEnd, key: wObj.key, monthKey: mObj.key });
      }
    });

    const mChildEnd = curRow - 1;
    if (mChildEnd >= mChildStart) {
      monthGroups.push({ headerRow: mHeaderRow, startRow: mChildStart, endRow: mChildEnd, key: mObj.key });
    }
  });

  return {
    rows: rows,
    monthGroups: monthGroups,
    weekGroups: weekGroups,
    dayGroups: dayGroups,
    totalCount: totalLong + totalShort,
    longCount: totalLong,
    shortCount: totalShort,
    monthsCount: monthsOrder.length
  };
}

function ensureHistoryTabV19_(ss) {
  let sh = ss.getSheetByName(TAB_HISTORY_V19);
  const needInit = (!sh)
    || (sh.getMaxColumns() < HISTORY_COLS_V19)
    || (String(sh.getRange('A3').getValue() || '').indexOf('Дата и время') < 0);
  if (!sh) sh = ss.insertSheet(TAB_HISTORY_V19, Math.min(3, ss.getSheets().length));

  if (needInit) {
    safeClearSheetV19_(sh, 6, HISTORY_COLS_V19);
    const hdr = [
      ['📜 ИСТОРИЯ ПОЯВЛЕНИЙ В ЗОНЕ 4H POI (БЕЗ ЛИМИТОВ · СВОРАЧИВАНИЕ ПО МЕСЯЦАМ / НЕДЕЛЯМ / ДНЯМ)', '', '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка истории...', '', '', '', '', '', '', '', '', '', '', ''],
      ['Дата и время', 'Направление', 'Тикер', 'Рынок', 'Цена появления', 'Зона POI (4H)', 'Откат (%)', 'Импульс (4H)', 'Инвалидация', 'Чистота (Anti-Chop)', 'Объём 24ч (7 бирж)', 'График Bitunix']
    ];
    sh.getRange(1, 1, 3, HISTORY_COLS_V19).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, HISTORY_COLS_V19).merge()
      .setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, HISTORY_COLS_V19).merge()
      .setBackground('#F1F5F9').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, HISTORY_COLS_V19)
      .setBackground('#334155').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const widths = [138, 100, 120, 74, 110, 185, 86, 158, 142, 112, 126, 125];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 32);
    sh.setRowHeight(2, 28);
    sh.setRowHeight(3, 30);
    sh.setFrozenRows(3);
    try {
      const maxC = sh.getMaxColumns();
      if (maxC > HISTORY_COLS_V19) sh.deleteColumns(HISTORY_COLS_V19 + 1, maxC - HISTORY_COLS_V19);
    } catch (e) {}
  }
  return sh;
}

function readHistoryRecordsFromSheetV19_(sh, tz, fallbackDir) {
  const out = [];
  if (!sh || sh.getLastRow() < 4) return out;
  const cols = Math.min(HISTORY_COLS_V19, sh.getLastColumn());
  if (cols < 6) return out;
  const vals = sh.getRange(4, 1, sh.getLastRow() - 3, cols).getValues();
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    const tsStr = formatHistoryTsV19_(r[0], tz);
    if (!tsStr) continue; // Пропускаем строки-заголовки месяцев/недель/дней
    const dirRaw = String(r[1] || '').toUpperCase();
    let dir = (dirRaw.indexOf('SHORT') >= 0) ? 'SHORT' : ((dirRaw.indexOf('LONG') >= 0) ? 'LONG' : '');
    if (!dir && (fallbackDir === 'LONG' || fallbackDir === 'SHORT')) dir = fallbackDir;
    const sym = String(r[2] || '').toUpperCase().trim();
    if (!dir || !isUsdtFuturesSymV19_(sym)) continue;
    const invStr = cols >= 9 ? String(r[8] || '') : '';
    out.push({
      tsStr: tsStr,
      dir: dir,
      sym: sym,
      mkt: cols >= 4 ? String(r[3] || 'Крипто') : 'Крипто',
      price: cols >= 5 ? parseHistoryNumV19_(r[4], false) : '',
      poiLabel: cols >= 6 ? String(r[5] || '') : '',
      retracePct: cols >= 7 ? parseHistoryNumV19_(r[6], true) : '',
      impBoundsStr: cols >= 8 ? String(r[7] || '') : '',
      invStr: invStr,
      invPrefix: extractInvPrefixV19_(invStr),
      eff: cols >= 10 ? parseHistoryNumV19_(r[9], false) : '',
      volStr: cols >= 11 ? String(r[10] || '') : ''
    });
  }
  return out;
}

function readHistoryRecordsSafeV19_(ss) {
  const tz = (ss && typeof ss.getSpreadsheetTimeZone === 'function') ? (ss.getSpreadsheetTimeZone() || 'UTC') : 'UTC';
  let out = [];
  let ok = true;
  try {
    out = readHistoryRecordsFromSheetV19_(ss.getSheetByName(TAB_HISTORY_V19), tz);
  } catch (e) {
    ok = false;
    if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('readHistoryRecordsV19_ main err: ' + e);
  }
  // Если в таблице успели появиться временные вкладки 🟢 ИСТОРИЯ LONG / 🔴 ИСТОРИЯ SHORT — собираем записи и оттуда без потерь
  [{ name: '🟢 ИСТОРИЯ LONG', dir: 'LONG' }, { name: '🔴 ИСТОРИЯ SHORT', dir: 'SHORT' }].forEach(tmp => {
    try {
      const tmpSh = ss.getSheetByName(tmp.name);
      if (tmpSh) out = out.concat(readHistoryRecordsFromSheetV19_(tmpSh, tz, tmp.dir));
    } catch (te) {
      ok = false;
      if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('readHistoryRecordsV19_ tmp err (' + tmp.name + '): ' + te);
    }
  });
  return { records: out, ok: ok };
}

function readHistoryRecordsV19_(ss) {
  return readHistoryRecordsSafeV19_(ss).records;
}

function loadPendingHistoryV19_(props, baseKey) {
  const out = [];
  if (!props) return out;
  const parseOne = (raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) parsed.forEach(x => out.push(x));
    } catch (pe) {}
  };
  try { parseOne(props.getProperty(baseKey)); } catch (e) {}
  for (let idx = 1; idx <= 20; idx++) {
    let raw = null;
    try { raw = props.getProperty(baseKey + '__' + idx); } catch (e) { break; }
    if (!raw) break;
    parseOne(raw);
  }
  return out;
}

function clearPendingHistoryV19_(props, baseKey) {
  if (!props) return;
  try { props.deleteProperty(baseKey); } catch (e) {}
  for (let idx = 1; idx <= 20; idx++) {
    try {
      const k = baseKey + '__' + idx;
      if (props.getProperty(k) == null) break;
      props.deleteProperty(k);
    } catch (e) { break; }
  }
}

function savePendingHistoryV19_(props, baseKey, records) {
  if (!props || !Array.isArray(records) || !records.length) return false;
  const sanitizeRec = (r) => {
    if (utf8ByteLenV19_(JSON.stringify([r])) <= 8000) return r;
    const copy = Object.assign({}, r);
    ['poiLabel', 'impBoundsStr', 'invStr', 'invPrefix', 'volStr', 'sym', 'tsStr', 'poi', 'imp', 'inv', 'ts'].forEach(k => {
      if (typeof copy[k] === 'string' && copy[k].length > 180) copy[k] = copy[k].slice(0, 180);
    });
    return copy;
  };
  const chunks = [];
  let cur = [];
  for (let i = 0; i < records.length; i++) {
    const rec = sanitizeRec(records[i]);
    if (utf8ByteLenV19_(JSON.stringify([rec])) > 8000) { if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('savePendingHistoryV19_ skip oversized rec'); continue; }
    const next = cur.concat([rec]);
    if (cur.length > 0 && utf8ByteLenV19_(JSON.stringify(next)) > 8000) {
      chunks.push(cur);
      cur = [rec];
    } else {
      cur = next;
    }
  }
  if (cur.length) chunks.push(cur);
  if (!chunks.length) return false;
  const overflow = chunks.length > 21;
  if (overflow) {
    if (typeof Logger !== 'undefined' && Logger && Logger.log) {
      Logger.log('savePendingHistoryV19_ overflow: ' + chunks.length + ' chunks (>21 limit)');
    }
    return false;
  }
  const maxChunks = chunks.length;
  try {
    for (let c = 0; c < maxChunks; c++) {
      const key = (c === 0) ? baseKey : (baseKey + '__' + c);
      props.setProperty(key, JSON.stringify(chunks[c]));
    }
    for (let idx = maxChunks; idx <= 20; idx++) {
      try {
        const k = baseKey + '__' + idx;
        if (props.getProperty(k) == null) break;
        props.deleteProperty(k);
      } catch (de) { break; }
    }
    return true;
  } catch (se) {
    if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('savePendingHistoryV19_ err: ' + se);
    return false;
  }
}

function renderHistoryTabV19_(ss, allRecords, nowStr) {
  // 1) Сначала полностью собираем модель и массивы отрисовки в памяти ДО любых изменений листа
  const model = buildHistoryGroupedModelV19_(allRecords);
  const metaText = 'Всего в истории: ' + model.totalCount + ' (🟢 LONG: ' + model.longCount + ' · 🔴 SHORT: ' + model.shortCount +
    ' · Месяцев: ' + model.monthsCount + ' · Дней: ' + model.dayGroups.length + ') | Без лимитов | Клик по [−]/[+] слева сворачивает Месяц → Неделю → День | Обновлено: ' + nowStr;

  const values = [];
  const bgs = [];
  const fcs = [];
  const fws = [];
  const fss = [];
  const links = [];
  const mergeRows = [];

  if (model.rows.length) {
    const emptyRt = SpreadsheetApp.newRichTextValue().setText('').build();
    let eventParity = 0;

    for (let i = 0; i < model.rows.length; i++) {
      const rowObj = model.rows[i];
      values.push(rowObj.cells);
      const rb = new Array(HISTORY_COLS_V19);
      const rf = new Array(HISTORY_COLS_V19);
      const rw = new Array(HISTORY_COLS_V19);
      const rfs = new Array(HISTORY_COLS_V19).fill(9.5);

      if (rowObj.kind === 'MONTH') {
        rb.fill('#1E3A5F');
        rf.fill('#FFFFFF');
        rw.fill('bold');
        rfs.fill(10.5);
        links.push([emptyRt]);
        mergeRows.push({ r: rowObj.rowNum, h: 30 });
        eventParity = 0;
      } else if (rowObj.kind === 'WEEK') {
        rb.fill('#DBEAFE');
        rf.fill('#1E3A8A');
        rw.fill('bold');
        links.push([emptyRt]);
        mergeRows.push({ r: rowObj.rowNum, h: 27 });
        eventParity = 0;
      } else if (rowObj.kind === 'DAY') {
        rb.fill('#F1F5F9');
        rf.fill('#0F172A');
        rw.fill('bold');
        links.push([emptyRt]);
        mergeRows.push({ r: rowObj.rowNum, h: 25 });
        eventParity = 0;
      } else {
        const rec = rowObj.rec;
        const isLong = rec.dir === 'LONG';
        const baseBg = (eventParity % 2 === 1) ? '#F8FAFC' : '#FFFFFF';
        eventParity++;
        rb.fill(baseBg);
        rf.fill('#0F172A');
        rw.fill('normal');
        rb[1] = isLong ? '#DCFCE7' : '#FEE2E2';
        rf[1] = isLong ? '#166534' : '#991B1B';
        rw[1] = 'bold';
        rw[2] = 'bold';
        rw[4] = 'bold';
        rb[5] = isLong ? '#ECFDF5' : '#FEF2F2';
        rf[5] = isLong ? '#14532D' : '#7F1D1D';
        rw[5] = 'bold';
        rw[6] = 'bold';
        rb[8] = '#FEF3C7';
        rf[8] = '#92400E';
        rb[9] = '#E0F2FE';
        rf[9] = '#0369A1';
        rw[9] = 'bold';
        rw[10] = 'bold';
        rf[11] = '#1D4ED8';
        links.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + rec.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + encodeURIComponent(rec.sym)).build()]);
      }
      bgs.push(rb);
      fcs.push(rf);
      fws.push(rw);
      fss.push(rfs);
    }
  }

  // 2) Только после успешной подготовки всех данных в памяти очищаем и записываем лист
  const sh = ensureHistoryTabV19_(ss);
  try { if (sh.getFilter()) sh.getFilter().remove(); } catch (e) {}

  try {
    const lastR = sh.getLastRow();
    if (lastR >= 5) {
      const maxR = sh.getMaxRows();
      if (maxR <= lastR) sh.insertRowsAfter(maxR, 10);
      sh.deleteRows(5, lastR - 4);
    }
  } catch (e) {
    try {
      const lastR = sh.getLastRow();
      if (lastR >= 5) sh.getRange(5, 1, lastR - 4, sh.getMaxColumns()).breakApart().clear();
    } catch (e2) {}
  }
  try {
    const r4Depth = (typeof sh.getRowGroupDepth === 'function') ? sh.getRowGroupDepth(4) : 0;
    if (r4Depth > 0) sh.getRange(4, 1, 1, 1).shiftRowGroupDepth(-r4Depth);
  } catch (e) {}
  try {
    sh.getRange(4, 1, 1, sh.getMaxColumns()).breakApart().clear();
  } catch (e) {}

  sh.getRange('A2').setValue(metaText);

  if (!model.rows.length) {
    sh.getRange(4, 1, 1, HISTORY_COLS_V19).merge()
      .setValue('История пока пуста — как только инструмент войдёт в зону 4H POI, запись с точным временем появится здесь автоматически.')
      .setFontFamily('Arial').setFontSize(10).setFontStyle('italic').setFontColor('#64748B')
      .setHorizontalAlignment('center').setBackground('#F8FAFC');
    sh.setRowHeight(4, 34);
    return model;
  }

  const totalDataRows = model.rows.length;
  // Оставляем +10 свободных строк внизу листа, чтобы сворачивание групп Google Sheets (BEFORE) всегда имело запас места
  const needRows = 3 + totalDataRows + 10;
  const curMaxRows = sh.getMaxRows();
  if (curMaxRows < needRows) {
    sh.insertRowsAfter(curMaxRows, needRows - curMaxRows);
  }

  // Задаём текстовый формат '@' для колонки A ДО setValues, чтобы Google Sheets не превращал YYYY-MM-DD HH:mm в Date
  sh.getRange(4, 1, totalDataRows, 1).setNumberFormat('@').setHorizontalAlignment('left');
  const rng = sh.getRange(4, 1, totalDataRows, HISTORY_COLS_V19);
  rng.setValues(values)
    .setBackgrounds(bgs)
    .setFontColors(fcs)
    .setFontWeights(fws)
    .setFontSizes(fss)
    .setFontFamily('Arial').setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

  sh.getRange(4, 2, totalDataRows, 1).setHorizontalAlignment('center');
  sh.getRange(4, 3, totalDataRows, 1).setHorizontalAlignment('left');
  sh.getRange(4, 4, totalDataRows, 1).setHorizontalAlignment('center');
  sh.getRange(4, 5, totalDataRows, 1).setNumberFormat('General').setHorizontalAlignment('right');
  sh.getRange(4, 6, totalDataRows, 1).setHorizontalAlignment('center');
  sh.getRange(4, 7, totalDataRows, 1).setNumberFormat('0"%"').setHorizontalAlignment('center');
  sh.getRange(4, 8, totalDataRows, 2).setHorizontalAlignment('center');
  sh.getRange(4, 10, totalDataRows, 1).setNumberFormat('0.00').setHorizontalAlignment('center');
  sh.getRange(4, 11, totalDataRows, 1).setHorizontalAlignment('right');
  sh.getRange(4, 12, totalDataRows, 1).setHorizontalAlignment('center').setRichTextValues(links);
  sh.setRowHeights(4, totalDataRows, 28);

  mergeRows.forEach(m => {
    try {
      sh.getRange(m.r, 1, 1, HISTORY_COLS_V19).merge();
      sh.setRowHeight(m.r, m.h);
    } catch (me) {}
  });

  // Вложенные сворачиваемые группы Google Sheets: Уровень 1 (Месяц) → Уровень 2 (Неделя) → Уровень 3 (День)
  try {
    sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE);
  } catch (ge) {}

  model.monthGroups.forEach(g => {
    try { sh.getRange(g.startRow, 1, g.endRow - g.startRow + 1, 1).shiftRowGroupDepth(1); } catch (e) {}
  });
  model.weekGroups.forEach(g => {
    try { sh.getRange(g.startRow, 1, g.endRow - g.startRow + 1, 1).shiftRowGroupDepth(1); } catch (e) {}
  });
  model.dayGroups.forEach(g => {
    try { sh.getRange(g.startRow, 1, g.endRow - g.startRow + 1, 1).shiftRowGroupDepth(1); } catch (e) {}
  });

  // По умолчанию держим открытым самый свежий День (внутри свежей Недели и Месяца): O(1) = 4 RPC вместо O(N) (AUD-06)
  try { sh.collapseAllRowGroups(); } catch (e) {}
  if (model.monthGroups.length) { try { const g = sh.getRowGroup(model.monthGroups[0].startRow, 1); if (g) g.expand(); } catch (e) {} }
  if (model.weekGroups.length)  { try { const g = sh.getRowGroup(model.weekGroups[0].startRow, 2); if (g) g.expand(); } catch (e) {} }
  if (model.dayGroups.length)   { try { const g = sh.getRowGroup(model.dayGroups[0].startRow, 3); if (g) g.expand(); } catch (e) {} }

  return model;
}

function appendAndRenderHistoryV19_(ss, newRecords, nowStr, opts) {
  const PENDING_KEY = 'PENDING_HISTORY_RECS_V19';
  let props = null;
  let combinedNew = [];
  try {
    try { props = PropertiesService.getScriptProperties(); } catch (pe) { props = null; }
    const tz = (ss && typeof ss.getSpreadsheetTimeZone === 'function') ? (ss.getSpreadsheetTimeZone() || 'UTC') : 'UTC';
    const pending = loadPendingHistoryV19_(props, PENDING_KEY);
    combinedNew = mergeHistoryRecordsV19_(pending, newRecords || [], tz);
    const sh = ss.getSheetByName(TAB_HISTORY_V19);
    const hasTmpSplitTabs = !!(ss.getSheetByName('🟢 ИСТОРИЯ LONG') || ss.getSheetByName('🔴 ИСТОРИЯ SHORT'));
    // Защита от таймаута 360с на холодном скане: если времени осталось мало и вкладка уже существует, сохраняем новые записи в буфер (с чанкингом и очисткой старых чанков) до следующего горячего запуска
    if (opts && opts.deferRender && sh && !hasTmpSplitTabs) {
      if (combinedNew.length === 0) return { deferred: true, pendingCount: 0 };
      if (savePendingHistoryV19_(props, PENDING_KEY, combinedNew)) {
        return { deferred: true, pendingCount: combinedNew.length };
      }
    }
    const readRes = readHistoryRecordsSafeV19_(ss);
    if (!readRes || !readRes.ok) {
      if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('appendAndRenderHistoryV19_ abort: history read failed — preserving sheet');
      if (combinedNew.length > 0) savePendingHistoryV19_(props, PENDING_KEY, combinedNew);
      return null;
    }
    const existing = readRes.records;
    const merged = mergeHistoryRecordsV19_(existing, combinedNew, tz);
    // Перерисовываем при первом создании вкладки, при появлении новых записей, если история пуста, не хватает буферных строк или есть временные вкладки
    let res = null;
    let renderOk = true;
    const needRedraw = (!sh || hasTmpSplitTabs || combinedNew.length > 0 || !existing.length || sh.getMaxRows() <= sh.getLastRow());
    if (needRedraw) {
      try {
        res = renderHistoryTabV19_(ss, merged, nowStr);
        renderOk = Boolean(res);
      } catch (re) {
        if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('appendAndRenderHistoryV19_ render err: ' + re);
        renderOk = false;
        res = null;
      }
    } else if (sh && typeof sh.getRange === 'function') {
      // Актуализируем метку «Обновлено:» в A2 даже когда новых записей нет, чтобы шапка не отставала от последнего скана
      try {
        const a2 = sh.getRange('A2');
        const prevMeta = String(a2.getValue() || '');
        if (prevMeta.indexOf('Обновлено:') >= 0) {
          a2.setValue(prevMeta.replace(/Обновлено:\s*.*$/, 'Обновлено: ' + nowStr));
        }
      } catch (me) {}
    }
    if (renderOk) {
      if (pending.length > 0) clearPendingHistoryV19_(props, PENDING_KEY);
    } else if (combinedNew.length > 0) {
      savePendingHistoryV19_(props, PENDING_KEY, combinedNew);
    }
    if (hasTmpSplitTabs && renderOk) {
      const histSh = ss.getSheetByName(TAB_HISTORY_V19);
      const active = ss.getActiveSheet();
      if (histSh && active && (active.getName() === '🟢 ИСТОРИЯ LONG' || active.getName() === '🔴 ИСТОРИЯ SHORT')) {
        ss.setActiveSheet(histSh);
      }
      SpreadsheetApp.flush();
      ['🟢 ИСТОРИЯ LONG', '🔴 ИСТОРИЯ SHORT'].forEach(tmpName => {
        const tmpSh = ss.getSheetByName(tmpName);
        if (tmpSh) { try { ss.deleteSheet(tmpSh); } catch (de) {} }
      });
    }
    return res;
  } catch (e) {
    if (typeof Logger !== 'undefined' && Logger && Logger.log) Logger.log('appendAndRenderHistoryV19_ err: ' + e);
    if (combinedNew.length > 0) savePendingHistoryV19_(props, PENDING_KEY, combinedNew);
    return null;
  }
}

function collapseHistoryMonthsV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { ss.toast('Таблица занята обновлением — повтори через пару секунд.', '⏳ История', 4); return; }
  try {
    const sh = ss.getSheetByName(TAB_HISTORY_V19);
    if (!sh) { ss.toast('Вкладка «' + TAB_HISTORY_V19 + '» ещё не создана — сначала запусти скан.', 'ℹ️ История', 5); return; }
    ss.setActiveSheet(sh);
    try { sh.collapseAllRowGroups(); } catch (e) {}
    ss.toast('История свёрнута по месяцам. Нажми [+] слева, чтобы раскрыть нужный месяц, неделю или день.', '📜 История POI', 5);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function expandHistoryAllV195() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { ss.toast('Таблица занята обновлением — повтори через пару секунд.', '⏳ История', 4); return; }
  try {
    const sh = ss.getSheetByName(TAB_HISTORY_V19);
    if (!sh) { ss.toast('Вкладка «' + TAB_HISTORY_V19 + '» ещё не создана — сначала запусти скан.', 'ℹ️ История', 5); return; }
    ss.setActiveSheet(sh);
    try { sh.expandAllRowGroups(); } catch (e) {}
    ss.toast('Все месяцы, недели и дни в истории развёрнуты.', '📜 История POI', 5);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

