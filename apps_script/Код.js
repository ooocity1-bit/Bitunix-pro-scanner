/**
 * ЧЕК-ЛИСТ ВХОДОВ BITUNIX PRO v18.36 (РЕЖИМ ЧЕК-ЛИСТ + 7 БИРЖ + СТРУКТУРА D1/4H/1H/15M/5M + BTC/SPY)
 *
 * Главные улучшения v16.0 (проверено на 3-ступенчатом слепом тесте Train 50% / Val 25% / Blind 25%):
 * 1. Встроены зоны коррекции Фибоначчи по 4H (Fib 0.236–0.786 / 0.382–0.618 / <=0.50 / >=0.50).
 * 2. Учтена анатомия зарождения сильных импульсов >=5R (BTC 1H/4H, ATR<50%, база 1H для SHORT, без климакса).
 * 3. Разблокирована 4-я воронка TradFi SHORT (ПРОБОЙ 1H PF 8.78 + ПРОБОЙ 15M PF 3.03 + ЛП 1H PF 3.52).
 * 4. Исключены все нерабочие схемы, не прошедшие слепой 25% тест (1M, Крипто LONG 4H Пробой, 15M/5M ЛП).
 * 5. Расширен список TradFi (добавлены QCOM, ASML, SNOW, CIEN, UVXY, OPENAI, TTWO, *STOCKUSDT и др.).
 * 6. Сохранены: ячейка мин. объёма B3, встроенный фильтр, прямые ссылки Bitunix, защита от незакрытых свечей.
 */


const TAB7_BTC = '0. BTC PRO (Спец-воронка)';
const TAB7_CL = '1. Крипто LONG';
const TAB7_CS = '2. Крипто SHORT';
const TAB7_TL = '3. TradFi LONG';
const TAB7_TS = '4. TradFi SHORT';
const TAB7_SL = '5. Акции LONG';
const TAB7_SS = '6. Акции SHORT';


const OBSOLETE_TABS_V7 = [
  'Лист1', 'Sheet1', 'Тест воронки (сделки)', 'Перспектива (Живой сканер)',
  'Перспектива — Крипто', 'Перспектива — TradFi', 'Тест воронки (Bitunix)',
  '_Данные_бэктеста_v4', '_Данные_бэктеста_v5'
];


// v18.27: TRADFI_SET_V7 удалён (единый источник истины — TRADFI_SET в scanner_v148.py)


const SPECS_V7 = {
  BTC: {
    tab: TAB7_BTC,
    title: 'ВОРОНКА №0: BTCUSDT PRO — v26.1 MTF [АКТИВНА · 0A/0B SHORT 1.0R + 0C LONG 0.5R]',
    stats: 'Аудит v26.1 (180d, 15m SL-First, Net после 0.08%): N=35 · WR 46% · PF 3.14 (+22.8R) · DD 3.4R · IS +4.2R · OOS60 +18.6R · 30d +5.2R',
    rules: [
      ['0A. BTC 4H Свинг-пробой SHORT', '1D Lux(5) ↓ + ВЕТО LONG_LIQ + стоп 0.8–4.5% · RR 1:2.0 · БУ +1.2R · TTL 96ч [Риск 1.0R]'],
      ['0B. BTC 1H FVG SHORT (MTF)', 'D1_EMA DN ≥2д + 4H Lux(25) ↓ + 1H Bearish FVG(50) Premium ≥50% + стоп 0.5–3.0% · RR 1:3.5 · БУ +1.5R · TTL 72ч [Риск 1.0R]'],
      ['0C. BTC 4H FVG LONG (MTF)', 'D1_EMA UP + 4H Bullish FVG(20) Discount ≤55% + стоп 0.5–4.0% · RR 1:3.0 · БЕЗ БУ · TTL 144ч [Риск 0.5R · Тест]'],
      ['Фильтры риска', 'Чистый 5D ATR ≤ 85% · 15M и 1H LONG отключены по аудиту · ВХОД (dist=0.0) · 9 бирж · 24/7']
    ]
  },
  CL: {
    tab: TAB7_CL,
    title: 'ВОРОНКА №1: КРИПТО LONG — v26.2 ADAPTIVE DUAL-REGIME [АКТИВНА · 1A Bull + 1B/1C Bear · Риск 0.5R]',
    stats: 'Аудит v26.2 (All-44 × 180d, PortCap=3, 15m SL-First, Net): N=68 · WR 38.2% · PF 2.12 (+38.3R @1R / +26.4R @0.5R) · OOS-20 PF 2.37 (+15.9R, DD 3.1R) · 35d крах: 23 сд / +16.8R',
    rules: [
      ['1A. E1_LONG_BASE 1H (BTC D1_UP)', 'Бычий режим: BTC D1 UP + 1H≠DN + монета D1 UP + ATR≤70% + 6б база ≤0.45*ATR_D1 + пробой 24ч + Vol≥1.5x + RS≥+1% · RR 1:3.0 · БЕЗ БУ · TTL 96ч [0.5R]'],
      ['1B. BEAR_SNAP 1H (BTC D1_DN)', 'Медвежий отскок: BTC D1 DN + падение 24ч ≤−8% + ниже EMA20 ≤−1.5% + зелёный бар (закр. ≥65%, тень ≥20%) + Vol≥1.8x · стоп 0.8–4.5% · RR 1:2.5 · БЕЗ БУ · TTL 48ч [0.5R]'],
      ['1C. BEAR_SWEEP 4H (BTC D1_DN)', 'Медвежий вынос стопов: BTC D1 DN + снятие 24б лоу 4H + возврат (c≥o, тень ≥40%) + падение 24ч ≤−4% + Vol≥1.5x · стоп 0.6–4.0% · RR 1:2.5 · БУ +1.2R · TTL 96ч [0.5R]'],
      ['Режим риска', 'Половинный риск 0.5R (контртренд 1B/1C) · PortCap ТОП-3 лидера за скан · Устойчивость сетки 11/12 в плюсе на Train и OOS']
    ]
  },
  CS: {
    tab: TAB7_CS,
    title: 'ВОРОНКА №2: КРИПТО SHORT — v26.0 DUAL-FUNNEL MTF [ЛОКОМОТИВ · Риск 1.0R · S2_4H_SWING (D1+4H+1H FVG)]',
    stats: 'Аудит v26.0 (All-45 × 180d, PortCap=3, Net после 0.08%): N=89 · WR 31.5% · PF 2.14 (+59.4R) · DD 8.5R · OOS-20 PF 3.29 (+43.5R, DD 3.2R, MCL 3)',
    rules: [
      ['S2_4H_SWING (D1+4H+1H)', 'BTC D1 DOWN ≥2д (EMA10<EMA21, close<EMA21) + 4H LuxAlgo Swing(25) == -1 (медвежий сдвиг) [Риск 1.0R]'],
      ['Триггер 1H LuxAlgo FVG', '1H Swing(50) == -1 + цена в Premium (≥50%) + медвежья свеча (c<o) + ретест немитигированного FVG (2–72ч)'],
      ['Сопровождение (БЕЗ БУ)', 'Стоп: верх FVG + 0.1*ATR14(1H) (0.6–3.8%) · TP: фиксированный RR 1:3.5 · БЕЗ БУ · TTL 72ч'],
      ['Режим риска', 'Полный риск 1.0R · PortCap ТОП-3 лидера за скан · 25/35 пар в плюсе (exTop3 +38.5R) · Старые 2.0–2.3 отключены']
    ]
  },
  TL: {
    tab: TAB7_TL,
    title: 'ВОРОНКА №3: TRADFI LONG (44 ETF) — v25.2 [ПАУЗА · OOS -1.5R · ⚙️ НАСТРОЙКИ → B30]',
    stats: 'Аудит v24.2/v25.2 (SL-First, БЕЗ БУ): N=11 · WR 45.5% · SL 54.5% · IS 2.32 → OOS 0.56 (-1.5R) · P(Loss) 37.0% — ПАУЗА',
    rules: [
      ['Статус по умолчанию', 'ПАУЗА (⚙️ НАСТРОЙКИ → B30 = НЕТ). Подтверждено аудитом v24.2 (слабый OOS -1.5R)'],
      ['Правило при ручном вкл.', '4H ЛП LONG + 1D SanchoDT ↑ + HA_CVD ↑ + чистый 5D ATR ≤ 75% [Тест 0.5R]'],
      ['Охват TradFi ETF/Сырьё', '44 инструмента (золото, серебро, нефть, газ, медь, SPY, QQQ, IWM, TLT, отраслевые ETF)'],
      ['Выходные', 'Сб–Вс пауза']
    ]
  },
  TS: {
    tab: TAB7_TS,
    title: 'ВОРОНКА №4: TRADFI SHORT (44 ETF) — v25.2 [ЛОКОМОТИВ · Риск 1.0R · 4A 1H Азия]',
    stats: 'Аудит v24.2/v25.2 (CAP=2, SL-First, БЕЗ БУ): N=37 (21/14) · WR 56.8% · PF20 2.36 (+23.1R) · OOS 2.32 (+6.9R) · P(Loss) 0.3%',
    rules: [
      ['4A. 1H ПРОБОЙ (АЗИЯ 03–10 МСК)', 'Сессия Азия (00–07 UTC) + 1H SanchoDT(lr=3+FVG) + ATR ≤ 75% + без запила [Риск 1.0R]'],
      ['Отключено по аудиту', 'Убыточные 4C (4H ЛП, PF 0.43) и 4B (4H NY Вечер, PF 0.87) полностью отключены'],
      ['Контроль фильтров', 'Дневной 1D=Lux5 НЕ добавляется (аудит подтвердил падение PF с 2.36 до 1.60)'],
      ['Лимит и выходные', 'ТОП-2 инструмента за скан · Сб–Вс пауза']
    ]
  },
  SL: {
    tab: TAB7_SL,
    title: 'ВОРОНКА №5: АКЦИИ LONG (АЗИЯ 15M) — v25.3 [Через ⚙️ НАСТРОЙКИ → B31 · Риск 0.5R · ТОП-2]',
    stats: 'Аудит v24.2/v25.2 (SL-First, БЕЗ БУ): N=6 (3/1) · WR 50.0% · PF20 5.92 (+5.8R) · OOS 0.21 (-0.9R) — Риск 0.5R (короткая база 15M)',
    rules: [
      ['Статус по умолчанию', 'Управляется тумблером ⚙️ НАСТРОЙКИ → B31 (по умолч. НЕТ) с половинным риском 0.5R'],
      ['5-ASIA (03:00–11:00 МСК)', '15M Свинг-пробой (SanchoDT lr=2 close+FVG) + HA_CVD ↑ + ATR ≤ 75% + ТОП-2 лидера [Риск 0.5R]'],
      ['Отключено по аудиту', 'Опасная 5-US (1H ЛП США, DD 50.3R) полностью удалена'],
      ['Выходные', 'Сб–Вс пауза']
    ]
  },
  SS: {
    tab: TAB7_SS,
    title: 'ВОРОНКА №6: АКЦИИ SHORT — v25.2 [ПАУЗА по Zero-Leakage аудиту · PF35 0.88]',
    stats: 'Аудит v24.2/v25.2 (SL-First, БЕЗ БУ): N=21 (8/12) · WR 38.1% · SL 57.1% · PF35 0.88 · DD 10.4R · MaxLS 9 — ПАУЗА',
    rules: [
      ['Статус по умолчанию', 'ПАУЗА (отключена в коде сканера v23.0–v25.2 из-за DD 10.4R и серии из 9 стопов подряд)'],
      ['Причина паузы', 'Высокий процент стопов (57.1%) и отрицательный PF под стресс-комиссией (PF35 0.88, P(Loss) 45.5%)'],
      ['Что было отключено', '6-ASIA SHORT, 6C-US SHORT, 6A-US и 6B-US переведены в архив до отдельного ре-аудита'],
      ['Выходные', 'Сб–Вс пауза']
    ]
  }
};


function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('\uD83C\uDFAF Чек-лист Bitunix PRO v18.36')
    .addItem('\uD83C\uDFAF Проверить МОИ ВХОДЫ сейчас (все строки)', 'checkManualEntriesMenuV1835')
    .addItem('\uD83E\uDDF9 Убрать лишние вкладки (оставить только Чек-лист)', 'enableChecklistOnlyModeMenuV1836')
    .addItem('\uD83D\uDDD1 Очистить список входов', 'clearManualEntriesMenuV1835')
    .addSeparator()
    .addItem('\uD83D\uDCE1 Обновить РЫНОК LIVE сейчас (все пары + 7 бирж)', 'refreshLiveMarketMenuV1831')
    .addItem('\uD83D\uDCCA Загрузить ДАННЫЕ 30Д (выбранный тикер / ТФ)', 'loadHistory30dMenuV1831')
    .addItem('⚡ Включить авто-проверку + Live-рынок (1 мин)', 'enableLiveMarket1mV1831')
    .addItem('⏹ Остановить Live-рынок (1 мин)', 'disableLiveMarket1mV1831')
    .addSeparator()
    .addItem('⚙️ Восстановить вкладку НАСТРОЙКИ', 'resetSettingsTabV161')
    .addToUi();
}


const GH_OWNER_V161 = 'ooocity1-bit';
const GH_REPO_V161 = 'Bitunix-pro-scanner';
const GH_WORKFLOW_V161 = 'scan.yml';


function setGitHubTokenV161() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(
    'Токен GitHub (сохраняется скрыто в свойствах скрипта)',
    'Вставь свой GitHub Fine-grained Token (начинается с github_pat_... или ghp_...):',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const tok = (res.getResponseText() || '').trim();
  if (!tok) { ui.alert('Токен пустой — не сохранён.'); return; }
  PropertiesService.getScriptProperties().setProperty('GH_TOKEN_V161', tok);
  SpreadsheetApp.getActiveSpreadsheet().toast('Токен GitHub сохранён! Теперь жми «\uD83D\uDE80 Обновить через GitHub».', '✅ Готово', 6);
}


function triggerGitHubScanV161() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tok = PropertiesService.getScriptProperties().getProperty('GH_TOKEN_V161');
  if (!tok) {
    ss.toast('Сначала введи токен через меню: \uD83D\uDD11 Настроить токен GitHub (1 раз).', '⚠️ Нужен токен', 8);
    setGitHubTokenV161();
    return;
  }
  const url = 'https://api.github.com/repos/' + GH_OWNER_V161 + '/' + GH_REPO_V161 + '/actions/workflows/' + GH_WORKFLOW_V161 + '/dispatches';
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + tok,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    payload: JSON.stringify({ ref: 'main' }),
    muteHttpExceptions: true
  });
  const code = resp.getResponseCode();
  if (code === 204 || code === 200) {
    ss.toast('Скан всех 742 пар запущен на GitHub! Через 25–30 секунд таблица обновится сама.', '\uD83D\uDE80 Запущено (0 квоты)', 10);
  } else {
    ss.toast('Ошибка GitHub (' + code + '): ' + resp.getContentText().slice(0, 140), '❌ Ошибка запуска', 12);
  }
}


function checkDeadManSwitchV185_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const lastMs = Number(props.getProperty('LAST_OK_WEBHOOK_MS') || 0);
    if (!lastMs) return;
    const ageMin = Math.round((Date.now() - lastMs) / 60000);
    if (ageMin >= 45 && props.getProperty('DEADMAN_ALERT_SENT') !== '1') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const cfg = readSettingsV150_(ss);
      const recipient = cfg.emailTo || Session.getEffectiveUser().getEmail() || ss.getOwner().getEmail();
      if (cfg.emailEnabled && recipient && MailApp.getRemainingDailyQuota() > 0) {
        MailApp.sendEmail({
          to: recipient,
          subject: '\uD83D\uDEA8 Bitunix PRO: сканер GitHub не обновлял таблицу ' + ageMin + ' мин!',
          body: 'Последнее успешное обновление таблицы было ' + ageMin + ' мин. назад. Проверь GitHub Actions и токен.\n\nТаблица: ' + ss.getUrl()
        });
        props.setProperty('DEADMAN_ALERT_SENT', '1');
      }
    }
  } catch (e) {
    Logger.log('DeadMan check error: ' + e);
  }
}


function triggerGitHubScanSilentV163() {
  checkDeadManSwitchV185_();
  const tok = PropertiesService.getScriptProperties().getProperty('GH_TOKEN_V161');
  if (!tok) return;
  const url = 'https://api.github.com/repos/' + GH_OWNER_V161 + '/' + GH_REPO_V161 + '/actions/workflows/' + GH_WORKFLOW_V161 + '/dispatches';
  UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + tok,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    payload: JSON.stringify({ ref: 'main' }),
    muteHttpExceptions: true
  });
}


function enableGitHubAuto15mV163() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tok = PropertiesService.getScriptProperties().getProperty('GH_TOKEN_V161');
  if (!tok) {
    ss.toast('Сначала введи токен через меню: Настроить токен GitHub (1 раз).', '⚠️ Нужен токен', 8);
    setGitHubTokenV161();
    return;
  }
  disableAutoScanV142(true);
  ScriptApp.newTrigger('triggerGitHubScanSilentV163').timeBased().everyMinutes(15).create();
  triggerGitHubScanV161();
  ss.toast('Точный авто-скан GitHub каждые 15 минут включён! (96 из 20 000 запросов/день)', '✅ Авто 15 мин ВКЛ', 10);
}


function resetSettingsTabV161() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const old = ss.getSheetByName(TAB_SETTINGS_V150);
  if (old) old.getRange('A1').setValue('');
  ensureSettingsTabV150_(ss);
  ss.toast('Вкладка ⚙️ НАСТРОЙКИ обновлена до 28 параметров (риск в $ + почта + история).', '✅ Готово', 6);
}


function cleanupOldTabsMenuV142() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const n = cleanupOldTabsV148_(ss);
  SpreadsheetApp.getUi().alert('Удалено старых вкладок: ' + n);
}


function cleanupOldTabsV148_(ss) {
  let removed = 0;
  OBSOLETE_TABS_V7.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) { ss.deleteSheet(sh); removed++; }
  });
  return removed;
}


function disableAutoScanV142(silent) {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'triggerGitHubScanSilentV163') ScriptApp.deleteTrigger(t);
  });
  if (!silent) SpreadsheetApp.getUi().alert('Авто-скан GitHub (15 мин) отключён. Live-рынок (если включён) не затронут.');
}


function parseAtrPctV1816_(s, pmText) {
  if (s && Number(s.atrPct) > 0) return Math.round(Number(s.atrPct));
  const txt = String(pmText || (s && s.pluses) || '');
  const m = txt.match(/ATR:\s*([\d.,]+)\s*%/i);
  if (!m) return 0;
  const num = parseFloat(m[1].replace(/,/g, '.'));
  return isNaN(num) ? 0 : Math.round(num);
}


function parseStopPctV1814_(s, pmText) {
  if (s && Number(s.stopPct) > 0) return Number(Number(s.stopPct).toFixed(2));
  const txt = String(pmText || (s && s.pluses) || '');
  const m = txt.match(/Стоп:\s*([\d.,]+)\s*%/i);
  if (!m) return 0;
  const num = parseFloat(m[1].replace(/,/g, '.'));
  return isNaN(num) ? 0 : Number(num.toFixed(2));
}


function parseVol1hV174_(s, pmText) {
  if (s && Number(s.vol1h) > 0) return Math.round(Number(s.vol1h));
  const txt = String(pmText || (s && s.pluses) || '');
  const m = txt.match(/Объём\s*1ч:\s*\$?([\d.,]+)\s*([KMB])?/i);
  if (!m) return 0;
  let num = parseFloat(m[1].replace(/,/g, ''));
  if (isNaN(num)) return 0;
  const u = (m[2] || '').toUpperCase();
  if (u === 'K') num *= 1e3;
  else if (u === 'M') num *= 1e6;
  else if (u === 'B') num *= 1e9;
  return Math.round(num);
}


function fmtVolMBV1818_(v) {
  const n = Number(v);
  if (!n || isNaN(n) || n <= 0) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e8) return '$' + (n / 1e6).toFixed(0) + 'M';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
  return '$' + Math.round(n);
}


function parseVolMBV1818_(v) {
  if (typeof v === 'number') return v;
  const s = String(v || '').trim().replace(/[$,\s]/g, '').toUpperCase();
  if (!s || s === '—' || s === '-') return 0;
  const m = s.match(/^([\d.]+)([KMB])?$/);
  if (!m) return Number(s) || 0;
  const num = parseFloat(m[1]) || 0;
  const mul = m[2] === 'B' ? 1e9 : (m[2] === 'M' ? 1e6 : (m[2] === 'K' ? 1e3 : 1));
  return num * mul;
}


function renderTabsV148_(ss, liveObj) {
  const tzTab = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowDt = new Date();
  const nowStr = Utilities.formatDate(nowDt, tzTab, 'yyyy-MM-dd HH:mm');
  const todayStrTab = Utilities.formatDate(nowDt, tzTab, 'yyyy-MM-dd');
  const nowHmTab = Utilities.formatDate(nowDt, tzTab, 'HH:mm');
  const m = liveObj.meta;
  const btcText = m.btcBrief || ('BTC 1H/4H: ' + m.btc);
  const NCOLS = 13;
  const cfgTab = readSettingsV150_(ss);


  // Карта первого времени появления сегодня + анти-перенос вчерашних сигналов на новый день
  const prevDateStrTab = Utilities.formatDate(new Date(nowDt.getTime() - 24 * 3600 * 1000), tzTab, 'yyyy-MM-dd');
  const firstSeenMap = {};
  const prevDayKeysTab = {};
  try {
    const hShTab = ss.getSheetByName(TAB_HISTORY_V166);
    const byDTab = readAllHistoryBlocksV166_(ss, hShTab);
    (byDTab[todayStrTab] || []).forEach(x => {
      if (x && x.sigKey) {
        const ft = String(x.time || '').split('→')[0].trim();
        if (ft) firstSeenMap[x.sigKey] = ft;
      }
    });
    (byDTab[prevDateStrTab] || []).forEach(x => {
      if (x && x.sigKey) prevDayKeysTab[x.sigKey] = true;
    });
  } catch (fe) {}
  const fLblMap = { BTC: '0. BTC PRO', CL: '1. Крипто LONG', CS: '2. Крипто SHORT', TL: '3. TradFi LONG', TS: '4. TradFi SHORT', SL: '5. Акции LONG', SS: '6. Акции SHORT' };


  ['BTC', 'CL', 'CS', 'TL', 'TS', 'SL', 'SS'].forEach(key => {
    const spec = SPECS_V7[key];
    let sh = ss.getSheetByName(spec.tab);
    if (!sh) sh = ss.insertSheet(spec.tab);


    const defaultMinVol = (key === 'CL' || key === 'CS') ? (cfgTab.minVolCrypto || 0) : ((key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? (cfgTab.minVolTradfi || 0) : 0);
    const rawB3 = sh.getRange('B3').getValue();
    const minVol = (rawB3 !== '' && rawB3 !== null && !isNaN(Number(rawB3))) ? Math.max(0, Number(rawB3)) : defaultMinVol;


    if (sh.getFilter()) sh.getFilter().remove();
    sh.clear();


    const lStr = (key === 'BTC') ? ('BTC 1H/4H: ' + m.btc + ' | Спец-анализ 4H') : (key === 'CL' || key === 'CS')
      ? ('BTC 1H/4H: ' + m.btc + ' | Проверено: ' + m.checkedC + '/' + m.totalC) : (key === 'SL' || key === 'SS')
      ? ('SPY(S&P500) 1H/4H: ' + m.spy + ' | Проверено акций: ' + (m.checkedS || 0) + '/' + (m.totalS || 0))
      : ('SPY(S&P500) 1H/4H: ' + m.spy + ' | Проверено ETF/Сырьё: ' + m.checkedT + '/' + m.totalT);


    const pad = arr => { while (arr.length < NCOLS) arr.push(''); return arr; };
    const rows = [
      pad([spec.title]),
      [spec.stats, '', '', '', '', lStr, '', '', '', '', '', 'Обновлено: ' + nowStr + (m.quotaHit ? ' (КВОТА!)' : ''), ''],
      pad(['Мин. объём 24ч ($):', minVol, '← Впиши объём | Сессия: ' + (m.sessName || '')]),
      pad([(key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? '\uD83D\uDCC8 КОНТЕКСТ S&P 500 (SPY)' : '\uD83E\uDDED КОНТЕКСТ BTC', (key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? (m.spyBrief || ('S&P 500 (SPY) 1H/4H: ' + m.spy)) : btcText]),
      pad(['А. ПРАВИЛА ВОРОНКИ (ПРОБОЙ + ЛП / ОТБОЙ)', 'Условие'])
    ];
    spec.rules.forEach(r => rows.push(pad([r[0], r[1]])));


    rows.push(pad(['']));
    const liveHdr = rows.length + 1;
    rows.push(['Б. ЖИВЫЕ СИГНАЛЫ', 'Появился', 'ПРОБОЙ / ЛП', 'ТФ', 'Статус / Бар', 'ТВХ', 'Стоп (%)', 'ATR 1D (%)', 'Объём 1ч', 'Объём 24ч (Все)', 'Биржи (Объём 24ч)', 'Плюсы (+) / Вето', 'График Bitunix']);


    const enriched = (liveObj[key] || []).filter(s => {
      if (s.qv < minVol) return false;
      const sk = (fLblMap[key] || '') + '|' + String(s.sym || '') + '|' + String(s.mode || '') + '|' + String(s.tf || '');
      // Не переносим вчерашние сигналы на новый день!
      if (prevDayKeysTab[sk]) return false;
      return true;
    }).map(s => {
      const plusCnt = s.pluses ? s.pluses.split(',').length : 0;
      const isAPlus = s.grade ? (String(s.grade).indexOf('A+') >= 0) : (!s.warnBg && Boolean(s.oiBoost));
      const vol1h = parseVol1hV174_(s, s.pluses);
      const stopPct = parseStopPctV1814_(s, s.pluses);
      const atrPctVal = parseAtrPctV1816_(s, s.pluses);
      return Object.assign({}, s, { grade: isAPlus ? '\uD83D\uDD25 A+' : '⭐ B', gRank: isAPlus ? 1 : 2, vol1h: vol1h, stopPctVal: stopPct, atrPctVal: atrPctVal });
    });
    const list = enriched.sort((a, b) => a.gRank - b.gRank || a.rank - b.rank || b.qv - a.qv).slice(0, 100);
    if (list.length) {
      list.forEach(s => {
        const pm = '[' + s.grade + '] ' + s.pluses + (s.minuses !== 'Чисто' ? (' | ⚠ ' + s.minuses) : '');
        const stShow = (s.distPct > 0 && s.status.indexOf('ГОТОВ') >= 0) ? (s.status + ' (' + s.distPct + '%)') : s.status;
        const tvh = (String(s.status || '').indexOf('ГОТОВ') >= 0 && Number(s.lvl) > 0) ? Number(s.lvl) : (Number(s.price) || 0);
        const sKey = (fLblMap[key] || '') + '|' + String(s.sym || '') + '|' + String(s.mode || '') + '|' + String(s.tf || '');
        const firstT = firstSeenMap[sKey] || nowHmTab;
        const totVol24 = Number(s.volAll24) > 0 ? Number(s.volAll24) : (Number(s.qv) || 0);
        const exVolTxt = String(s.exVols || (totVol24 > 0 ? ('Bitunix ' + fmtVolMBV1818_(totVol24)) : '—'));
        rows.push([s.sym, firstT, s.mode, s.tf, stShow, tvh, s.stopPctVal || 0, s.atrPctVal || 0, fmtVolMBV1818_(s.vol1h || 0), fmtVolMBV1818_(totVol24), exVolTxt, pm, '']);
      });
    } else {
      rows.push(pad(['Сейчас нет монет, прошедших строгие правила этой воронки.']));
    }


    const totalRows = rows.length;
    if (list.length) sh.getRange(liveHdr + 1, 2, list.length, 1).setNumberFormat('@');
    const allRange = sh.getRange(1, 1, totalRows, NCOLS);
    allRange.setValues(rows)
      .setFontFamily('Arial')
      .setFontSize(10)
      .setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);


    sh.getRange(1, 1, 1, NCOLS).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11).setHorizontalAlignment('left');
    sh.getRange(2, 1, 1, 5).merge().setHorizontalAlignment('left');
    sh.getRange(2, 6, 1, 6).merge().setHorizontalAlignment('center');
    sh.getRange(2, 12, 1, 2).merge().setHorizontalAlignment('right');
    sh.getRange(2, 1, 1, NCOLS).setBackground('#DCFCE7').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9);


    sh.getRange(3, 1).setBackground('#334155').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('left');
    sh.getRange(3, 2).setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('right').setNumberFormat('$#,##0')
      .setBorder(true, true, true, true, false, false, '#0F172A', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    sh.getRange(3, 3, 1, NCOLS - 2).merge().setBackground('#F8FAFC').setFontColor('#475569').setFontStyle('italic').setFontSize(9).setHorizontalAlignment('left');


    sh.getRange(4, 1).setBackground('#1E3A8A').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 2, 1, NCOLS - 1).merge().setBackground('#EFF6FF').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9.5).setHorizontalAlignment('left')
      .setBorder(true, true, true, true, false, false, '#1D4ED8', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);


    sh.getRange(5, 1).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold');
    sh.getRange(5, 2, 1, NCOLS - 1).merge().setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold');
    for (let r = 6; r <= 9; r++) {
      sh.getRange(r, 1).setBackground('#F1F5F9').setFontWeight('bold').setFontSize(9.5);
      sh.getRange(r, 2, 1, NCOLS - 1).merge().setBackground('#FFFFFF').setFontSize(9.5);
    }
    sh.getRange(liveHdr - 1, 1, 1, NCOLS).setBackground('#FFFFFF').setBorder(false, false, false, false, false, false);
    sh.getRange(liveHdr, 1, 1, NCOLS).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');


    if (list.length) {
      sh.getRange(liveHdr + 1, 1, list.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
      sh.getRange(liveHdr + 1, 2, list.length, 1).setNumberFormat('@').setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(liveHdr + 1, 3, list.length, 1).setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(liveHdr + 1, 4, list.length, 1).setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(liveHdr + 1, 5, list.length, 1).setHorizontalAlignment('left');
      sh.getRange(liveHdr + 1, 6, list.length, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(liveHdr + 1, 7, list.length, 1).setNumberFormat('0.0"%"').setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(liveHdr + 1, 8, list.length, 1).setNumberFormat('0"%"').setFontWeight('bold').setHorizontalAlignment('center');
      sh.getRange(liveHdr + 1, 9, list.length, 2).setNumberFormat('@').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(liveHdr + 1, 11, list.length, 1).setNumberFormat('@').setFontSize(8.5).setHorizontalAlignment('left');
      sh.getRange(liveHdr + 1, 12, list.length, 1).setFontSize(9).setHorizontalAlignment('left');
      sh.getRange(liveHdr + 1, 13, list.length, 1).setHorizontalAlignment('center');
      sh.getRange(liveHdr, 1, list.length + 1, NCOLS).createFilter();


      const bgMat = [], fcMat = [], linkVals = [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const rowBg = s.warnBg ? '#FEF9C3' : (s.gRank === 1 ? '#F0FDF4' : (i % 2 === 1 ? '#F8FAFC' : '#FFFFFF'));
        const rowBgs = new Array(NCOLS).fill(rowBg);
        const rowFcs = new Array(NCOLS).fill('#0F172A');
        rowBgs[1] = '#F1F5F9'; rowFcs[1] = '#334155'; // Появился (время)
        if (String(s.mode || '').indexOf('SHORT') >= 0) { rowBgs[2] = '#FEE2E2'; rowFcs[2] = '#991B1B'; }
        else if (String(s.mode || '').indexOf('ЛП') >= 0) { rowBgs[2] = '#EDE9FE'; rowFcs[2] = '#5B21B6'; }
        else { rowBgs[2] = '#DCFCE7'; rowFcs[2] = '#166534'; }
        rowBgs[6] = '#FEF3C7'; rowFcs[6] = '#92400E'; // Стоп (%)
        const isAtrHot = Boolean(s.atrHot) || (Number(s.atrPctVal || 0) > 80) || (String(s.minuses || '').toUpperCase().indexOf('ПЕРЕГРЕТ') >= 0);
        rowBgs[7] = isAtrHot ? '#FECACA' : '#ECFDF5'; rowFcs[7] = isAtrHot ? '#991B1B' : '#065F46'; // ATR 1D (%)
        rowBgs[8] = '#E0F2FE'; rowFcs[8] = '#0369A1'; // Объём 1ч
        rowBgs[9] = '#EEF2FF'; rowFcs[9] = '#3730A3'; // Объём 24ч (Все биржи)
        rowBgs[10] = '#F8FAFC'; rowFcs[10] = '#1E293B'; // Биржи (Объём 24ч)
        if (isAtrHot) {
          rowBgs[4] = '#FED7AA'; rowFcs[4] = '#9A3412'; // Статус загорается оранжевым
          rowBgs[11] = '#FECACA'; rowFcs[11] = '#991B1B'; // Плюсы/Вето загорается ярко-красным: ATR ПЕРЕГРЕТ!
        }
        rowFcs[12] = '#1D4ED8';
        bgMat.push(rowBgs);
        fcMat.push(rowFcs);
        linkVals.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + s.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + s.sym).build()]);
      }
      sh.getRange(liveHdr + 1, 1, list.length, NCOLS).setBackgrounds(bgMat).setFontColors(fcMat);
      sh.getRange(liveHdr + 1, 13, list.length, 1).setNumberFormat('@').setRichTextValues(linkVals);
    } else {
      sh.getRange(liveHdr + 1, 1, 1, NCOLS).merge().setHorizontalAlignment('center').setFontStyle('italic').setFontColor('#64748B');
    }


    try {
      const maxC = sh.getMaxColumns();
      if (maxC > NCOLS) sh.deleteColumns(NCOLS + 1, maxC - NCOLS);
    } catch (ce) {}
    const colWidths = [128, 76, 136, 46, 185, 88, 72, 78, 92, 108, 280, 380, 130];
    for (let c = 0; c < colWidths.length; c++) sh.setColumnWidth(c + 1, colWidths[c]);


    sh.setRowHeight(1, 32);
    sh.setRowHeight(2, 34);
    sh.setRowHeight(3, 28);
    sh.setRowHeight(4, 60);
    sh.setRowHeight(5, 26);
    sh.setRowHeights(6, 4, 28);
    sh.setRowHeight(liveHdr - 1, 12);
    sh.setRowHeight(liveHdr, 30);
    if (totalRows > liveHdr) sh.setRowHeights(liveHdr + 1, totalRows - liveHdr, 36);
    sh.setFrozenRows(liveHdr);
    try { const maxR = sh.getMaxRows(); if (maxR > totalRows) sh.deleteRows(totalRows + 1, maxR - totalRows); } catch (re) {}
  });
  cleanupOldTabsV148_(ss);
  try {
    processDailyArchiveAndEmailV162_(ss, liveObj);
    try { ensureTabOrderV175_(ss); } catch (eo) {}
  } catch (alertErr) {
    Logger.log('v17.4 Archive/Email error: ' + alertErr);
  }
  try {
    processListingsAndDelistingsV164_(ss, liveObj);
  } catch (listErr) {
    Logger.log('v17.4 Listing/Delisting error: ' + listErr);
  }
}
const WEBHOOK_SECRET_V148 = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET') || 'CHANGE_ME_IN_SCRIPT_PROPERTIES';
const TAB_SETTINGS_V150 = '⚙️ НАСТРОЙКИ';
const DAILY_TAB_PREFIX_V162 = '\uD83D\uDCC5 ';


function ensureTabOrderV175_(ss) {
  const desired = [
    TAB_MANUAL_CHECK_V1835, TAB_LIVE_MARKET_V1831, TAB_HISTORY_30D_V1831, TAB_SETTINGS_V150,
    TAB7_BTC, TAB7_CL, TAB7_CS, TAB7_TL, TAB7_TS, TAB7_SL, TAB7_SS,
    TAB_HISTORY_V166, TAB_LISTINGS_V164
  ];
  let pos = 1;
  desired.forEach(name => {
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
}


function ensureSettingsTabV150_(ss) {
  let sh = ss.getSheetByName(TAB_SETTINGS_V150);
  if (sh && String(sh.getRange('A1').getValue()).indexOf('v18.36') >= 0) return sh;


  // Сохраняем уже настроенные пользователем значения при обновлении с v16.0/v16.1 до v16.2
  let prevVals = null;
  if (sh && sh.getLastRow() >= 23) {
    try {
      const a4 = String(sh.getRange('A4').getValue() || '');
      if (a4.indexOf('Мин. объём') >= 0) {
        const lastR = Math.min(sh.getLastRow(), 31);
        prevVals = sh.getRange(4, 2, lastR - 3, 1).getValues().map(r => r[0]);
      }
    } catch (e) {}
  }


  if (!sh) sh = ss.insertSheet(TAB_SETTINGS_V150, 0);
  sh.clear();
  const rows = [
    ['⚙️ НАСТРОЙКИ ЧЕК-ЛИСТА BITUNIX PRO v18.36 (лимиты стопа, ATR, BTC-лидера, ликвидности и RR)', '', ''],
    ['Меняй числа или переключай выпадающие списки ДА/НЕТ в колонке B — GitHub и почта подхватят всё автоматически!', '', ''],
    ['Параметр', 'Значение', 'Что делает (подсказка трейдера)'],
    ['1. Мин. объём 24ч Крипто ($)', 0, '0 = сканировать ВСЕ 791 USDT-M пары Bitunix | либо 1000000 / 5000000'],
    ['2. Мин. объём 24ч TradFi ($)', 0, '0 = сканировать все акции/ETF Bitunix'],
    ['3. Мин. стоп (%)', 0.8, 'Отсекает микро-стопы (<0.8% дали 0W/4L на тесте)'],
    ['4. Макс. стоп (%)', 4.5, 'Отсекает слишком широкие стопы'],
    ['5. [АРХИВ] Макс. дистанция «ГОТОВ» (%)', 0.8, 'Не используется в v25.2 (только чистый закрытый ВХОД dist=0.0)'],
    ['6. Мин. чистый 5D ATR Крипто (%)', 40, 'Режет сонный рынок <40% (SL 55–61%) | золотая зона 40–100%'],
    ['7. Макс. чистый 5D ATR Крипто (%)', 75, 'ВЕТО на перегретый 5D ATR >75% (единый дефолт с scanner_v148.py)'],
    ['8. Порог паранормально малого дня (×медианы)', 0.5, 'Дни меньше 0.5x медианы исключаются из 5D ATR и заменяются'],
    ['9. Порог паранормально большого дня (×медианы)', 2.0, 'Дни больше 2.0x медианы исключаются из 5D ATR и заменяются'],
    ['10. Строгий AGG OI для Крипто LONG', 'ДА', 'ДА = только с OKX+Gate NEW_LONGS (WR 57.9%) | НЕТ = все'],
    ['11. Строгий AGG OI для Крипто SHORT', 'ДА', 'ДА = только с LONG_LIQ / SHORT_SQUEEZE | НЕТ = все'],
    ['12. Мин. сдвиг AGG OI (%)', 0.25, 'Порог изменения OI OKX+Gate для определения режима (0.25% / 1.0%)'],
    ['13. [АРХИВ] CVD ↑ для 1H SHORT ЛП', 'ДА', 'Не используется в v25.2 (1H крипто ЛП отключён по аудиту)'],
    ['14. Строгий поводырь BTC 1H', 'ДА', 'ДА = не пускать пробои против BTC 1H | НЕТ = пускать'],
    ['15. ВЕТО на время 20:00–03:00 МСК', 'НЕТ', 'НЕТ = работа 24/7 | ДА = пауза в вечер/ночь'],
    ['16. ВЕТО на TradFi в выходные (Сб–Вс)', 'ДА', 'ДА = пауза по акциям на выходных | НЕТ = 24/7'],
    ['17. Включить 15M в 0. BTC PRO', 'НЕТ', 'НЕТ = чистое 4H ядро (WR 83.3%, PF 8.04) | ДА = добавить 15M'],
    ['18. [АРХИВ] Резерв (1H ПРОБОЙ SHORT)', 'НЕТ', 'Не используется в v25.2 (1H крипто пробои отключены по аудиту)'],
    ['19. Показывать кандидатов без OI (ранг B)', 'НЕТ', 'ДА = показывать и [⭐ B] «на заметку», чтобы видеть рынок в тихий час'],
    ['20. [АРХИВ] Крипто SHORT 1H ЛП без базы', 'ДА', 'Не используется в v25.2 (1H крипто ЛП отключён по аудиту)'],
    ['21. Уведомления на почту при новых сигналах', 'ДА', 'ДА = слать письмо сразу при появлении нового сигнала (без спама повторами)'],
    ['22. Email для уведомлений (пусто = твоя почта)', '', 'Оставь пустым для отправки на твой Gmail, либо впиши другой email (можно через запятую)'],
    ['23. Хранить историю дней в \uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ (дней, 0 = вечно)', 14, 'Все сигналы сохраняются в единой вкладке \uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ со сворачиванием по датам'],
    ['24. Риск (стоп) на 1 сделку ($)', 1, 'Справочный параметр риска ($) — колонки Стоп/Тейк/Позиция скрыты по запросу'],
    ['25. Соотношение риск/прибыль RR (2 = 1:2, 3 = 1:3)', 2, 'Используется внутри сканера для расчёта БУ +1.2R и фильтров стопа (2 = 1:2)'],
    ['26. Мин. объём 1ч для сигналов ($)', 10000, 'Отсекает неликвидные монеты/акции с тонким стаканом (<$10K/ч) | 0 = отключить фильтр'],
    ['27. Включить 3. TradFi LONG (пауза по умолч.)', 'НЕТ', 'НЕТ = пауза (по Zero-Lookahead) | ДА = включить чистый 4H ЛП + 1D↑ + HA_CVD↑'],
    ['28. Включить 5. Акции LONG (пауза по умолч.)', 'НЕТ', 'НЕТ = пауза (5-US отключена) | ДА = включить 5-ASIA 15M (макс. 1-2 акции/день)']
  ];


  // Восстанавливаем прежние настройки пользователя
  if (prevVals && prevVals.length) {
    for (let i = 0; i < Math.min(prevVals.length, rows.length - 3); i++) {
      if (prevVals[i] !== '' && prevVals[i] !== null && prevVals[i] !== undefined) {
        rows[i + 3][1] = prevVals[i];
      }
    }
  }


  sh.getRange(1, 1, rows.length, 3).setValues(rows)
    .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(1, 1, 1, 3).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
  sh.getRange(2, 1, 1, 3).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold');
  sh.getRange(3, 1, 1, 3).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold');
  sh.getRange(4, 1, 28, 1).setBackground('#F8FAFC').setFontWeight('bold');
  sh.getRange(4, 2, 28, 1).setBackground('#FEF08A').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 2, 2, 1).setNumberFormat('#,##0');
  sh.getRange(26, 2, 1, 1).setNumberFormat('#,##0');
  sh.getRange(27, 2, 1, 1).setNumberFormat('$#,##0').setBackground('#FDE047');
  sh.getRange(29, 2, 1, 1).setNumberFormat('$#,##0').setBackground('#BAE6FD');
  sh.getRange(4, 3, 28, 1).setBackground('#FFFFFF').setFontColor('#475569');


  // Подсветка блока Почты и Дневных вкладок (строки 24..26)
  sh.getRange(24, 1, 4, 1).setBackground('#ECFDF5').setFontColor('#065F46');


  // Выпадающие списки ДА / НЕТ в 1 клик для всех переключателей!
  const ynRule = SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(false).build();
  [13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 30, 31].forEach(r => sh.getRange(r, 2).setDataValidation(ynRule));


  sh.setColumnWidth(1, 345);
  sh.setColumnWidth(2, 185);
  sh.setColumnWidth(3, 520);
  sh.setFrozenRows(3);
  return sh;
}


function readSettingsV150_(ss) {
  const sh = ensureSettingsTabV150_(ss);
  const vals = sh.getRange('B4:B31').getValues().map(r => r[0]);
  const num = (v, d) => (v !== '' && v !== null && !isNaN(Number(v))) ? Number(v) : d;
  const yes = (v, d) => {
    if (v === true) return true;
    if (v === false) return false;
    const s = String(v || '').trim().toUpperCase();
    if (s === 'ДА' || s === 'YES' || s === 'TRUE' || s === '1') return true;
    if (s === 'НЕТ' || s === 'NO' || s === 'FALSE' || s === '0') return false;
    return d;
  };
  return {
    minVolCrypto: Math.max(0, num(vals[0], 0)),
    minVolTradfi: Math.max(0, num(vals[1], 0)),
    minStopPct: Math.max(0.1, num(vals[2], 0.8)),
    maxStopPct: Math.max(1.0, num(vals[3], 4.5)),
    maxDistPct: Math.max(0.2, num(vals[4], 0.8)),
    minAtrPct: Math.max(0, num(vals[5], 40)),
    maxAtrPct: Math.max(40, num(vals[6], 75)),
    atrLowMult: Math.max(0.1, num(vals[7], 0.5)),
    atrHighMult: Math.max(1.2, num(vals[8], 2.0)),
    strictOiLong: yes(vals[9], true),
    strictOiShort: yes(vals[10], true),
    minOiChgPct: Math.max(0.05, num(vals[11], 0.25)),
    requireCvdShortLp: yes(vals[12], true),
    strictBtcLeader: yes(vals[13], true),
    vetoToxicHours: yes(vals[14], false),
    vetoTradfiWeekend: yes(vals[15], true),
    btcInclude15m: yes(vals[16], false),
    enableShort1hBrk: yes(vals[17], false),
    showGradeB: yes(vals[18], false),
    requireNoBaseShortLp: yes(vals[19], true),
    emailEnabled: yes(vals[20], true),
    emailTo: String(vals[21] || '').trim(),
    keepDailyDays: Math.max(0, Math.round(num(vals[22], 14))),
    riskUsd: Math.max(1, num(vals[23], 1)),
    rrMult: Math.max(1.5, Math.min(5, num(vals[24], 2))),
    minVol1h: Math.max(0, num(vals[25], 10000)),
    enableTradfiLong: yes(vals[26], false),
    enableStocksLong: yes(vals[27], false)
  };
}


// ===================== ЕДИНАЯ ВКЛАДКА «\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ» (SL/TP/Позиция $ + 3 колонки факта, v17.0) =====================
const TAB_HISTORY_V166 = '\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ';
const HIST_COLS_V167 = 19;


function isFinalAutoEvalV1817_(txt) {
  const s = String(txt || '').trim();
  if (!s) return false;
  return (s.indexOf('\u2705') === 0 || s.indexOf('\u274C') === 0 || s.indexOf('\uD83D\uDFE1') === 0 || s.indexOf('\u23F1') === 0 || s.indexOf('\u26AA') === 0);
}


function collectPendingEvalV1817_(ss) {
  const out = [];
  try {
    const sh = ss.getSheetByName(TAB_HISTORY_V166);
    if (!sh) return out;
    const byDate = readAllHistoryBlocksV166_(ss, sh);
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
    const cutoff = Utilities.formatDate(new Date(Date.now() - 5 * 24 * 3600 * 1000), tz, 'yyyy-MM-dd');
    const dates = Object.keys(byDate).sort().reverse().filter(d => d >= cutoff);
    for (let di = 0; di < dates.length; di++) {
      const dStr = dates[di];
      const items = byDate[dStr] || [];
      for (let i = 0; i < items.length; i++) {
        if (out.length >= 60) return out;
        const s = items[i];
        if (!s || !s.sym || isFinalAutoEvalV1817_(s.autoEval)) continue;
        const entry = Number(s.price) || 0;
        const stopPct = Number(s.stopPct) || parseStopPctV1814_(s, s.pm) || 0;
        if (entry <= 0 || stopPct <= 0) continue;
        const firstT = String(s.time || '').split('\u2192')[0].trim();
        const mT = firstT.match(/^(\d{1,2}):(\d{2})/);
        if (!mT) continue;
        const hh = ('0' + mT[1]).slice(-2);
        const mm = mT[2];
        let firstTsMs = 0;
        try {
          firstTsMs = Utilities.parseDate(dStr + ' ' + hh + ':' + mm, tz, 'yyyy-MM-dd HH:mm').getTime();
        } catch (pe) { continue; }
        if (!firstTsMs || isNaN(firstTsMs)) continue;
        const isLong = String(s.funnel || '').indexOf('LONG') >= 0 || String(s.status || '').indexOf('(LONG)') >= 0 || String(s.mode || '').indexOf('LONG') >= 0;
        out.push({
          evalKey: dStr + '|' + s.sigKey,
          sym: String(s.sym),
          side: isLong ? 'LONG' : 'SHORT',
          tf: String(s.tf || '1H'),
          entry: entry,
          stopPct: stopPct,
          isReady: String(s.status || '').indexOf('ГОТОВ') >= 0,
          firstTsMs: firstTsMs,
          pm: String(s.pm || ''),
          funnel: String(s.funnel || ''),
          status: String(s.status || ''),
          mode: String(s.mode || '')
        });
      }
    }
  } catch (e) {
    Logger.log('collectPendingEvalV1817_ error: ' + e);
  }
  return out;
}


function ensureHistoryTabV166_(ss, dateStr, nowTimeStr, btcText) {
  let sh = ss.getSheetByName(TAB_HISTORY_V166);
  const needInit = (!sh) || (String(sh.getRange('M3').getValue() || '').indexOf('Биржи') < 0);
  if (!sh) {
    const insertIdx = Math.min(8, ss.getSheets().length);
    sh = ss.insertSheet(TAB_HISTORY_V166, insertIdx);
  }
  if (needInit) {
    try { sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); } catch (e) {}
    const maxC = Math.min(sh.getMaxColumns(), Math.max(sh.getLastColumn(), HIST_COLS_V167));
    sh.getRange(1, 1, 3, maxC).breakApart().clear();
    const hdr = [
      ['\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ ПО ДНЯМ (папки LONG и SHORT сворачиваются по + / − слева)', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Обновлено: ' + dateStr + ' ' + nowTimeStr, btcText || '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Время (перв. → посл.)', 'Воронка', 'Тикер', 'Ранг', 'ПРОБОЙ / ЛП', 'ТФ', 'Статус', 'ТВХ', 'Стоп (%)', 'ATR 1D (%)', 'Объём 1ч', 'Объём 24ч (Все)', 'Биржи (Объём 24ч)', 'Плюсы (+) / Вето', 'График Bitunix', 'Авто-проверка (SL/TP)', 'Взял (ДА/НЕТ)', 'Факт. вход', 'Итог (R)']
    ];
    sh.getRange(1, 1, 3, HIST_COLS_V167).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(1, 1, 1, HIST_COLS_V167).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1).setBackground('#DCFCE7').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9);
    sh.getRange(2, 2, 1, HIST_COLS_V167 - 1).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9);
    sh.getRange(3, 1, 1, 15).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(3, 16, 1, 1).setBackground('#7C3AED').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(3, 17, 1, 3).setBackground('#065F46').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');


    const widths = [115, 130, 118, 64, 132, 46, 178, 88, 70, 78, 92, 108, 275, 375, 128, 185, 92, 86, 76];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 32);
    sh.setRowHeight(3, 28);
    sh.setFrozenRows(3);
  } else {
    sh.getRange(2, 1).setValue('Обновлено: ' + dateStr + ' ' + nowTimeStr);
    sh.getRange(3, 8).setValue('ТВХ');
    if (btcText) sh.getRange(2, 2).setValue(btcText);
  }
  return sh;
}


function readAllHistoryBlocksV166_(ss, histSh) {
  const byDate = {};
  if (!histSh) return byDate;
  const lastR = histSh.getLastRow();
  if (lastR < 4) return byDate;


  const hI3 = String(histSh.getRange('I3').getValue() || '');
  const hJ3 = String(histSh.getRange('J3').getValue() || '');
  const hM3 = String(histSh.getRange('M3').getValue() || '');
  const hO3 = String(histSh.getRange('O3').getValue() || '');
  const isV1818 = hM3.indexOf('Биржи') >= 0;
  const isV1817 = (!isV1818) && (hO3.indexOf('Авто') >= 0);
  const isV1816 = (!isV1818) && (!isV1817) && (hJ3.indexOf('ATR') >= 0);
  const isV1814 = (!isV1818) && (!isV1817) && (!isV1816) && (hI3.indexOf('Стоп') >= 0);
  const isV174 = (!isV1818) && (!isV1817) && (!isV1816) && (!isV1814) && (hI3.indexOf('Объём 1ч') >= 0);
  const isV167 = (!isV1818) && (!isV1817) && (!isV1816) && (!isV1814) && (!isV174) && (hJ3.indexOf('Стоп') >= 0);
  const readCols = isV1818 ? 19 : (isV1817 ? 18 : (isV1816 ? 17 : (isV1814 ? 16 : (isV174 ? 15 : (isV167 ? 18 : 12)))));


  const addRow = (dStr, vals) => {
    if (!dStr || !vals || !vals[2]) return;
    if (!byDate[dStr]) byDate[dStr] = [];
    const key = String(vals[1]) + '|' + String(vals[2]) + '|' + String(vals[4]) + '|' + String(vals[5]);
    if (byDate[dStr].find(x => x.sigKey === key)) return;
    const tStr = (vals[0] instanceof Date) ? Utilities.formatDate(vals[0], ss.getSpreadsheetTimeZone() || 'UTC', 'HH:mm') : String(vals[0] || '');
    if (isV1818) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        stopPct: Number(vals[8]) || parseStopPctV1814_(null, vals[13]),
        atrPct: Number(vals[9]) || parseAtrPctV1816_(null, vals[13]),
        vol1h: parseVolMBV1818_(vals[10]) || parseVol1hV174_(null, vals[13]),
        qv: parseVolMBV1818_(vals[11]), exVols: String(vals[12] || ''),
        pm: String(vals[13] || ''), autoEval: String(vals[15] || ''),
        taken: vals[16] || '', factEntry: vals[17] || '', factR: vals[18] || '',
        sigKey: key
      });
    } else if (isV1817) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        stopPct: Number(vals[8]) || parseStopPctV1814_(null, vals[12]),
        atrPct: Number(vals[9]) || parseAtrPctV1816_(null, vals[12]),
        vol1h: parseVolMBV1818_(vals[10]) || parseVol1hV174_(null, vals[12]),
        qv: parseVolMBV1818_(vals[11]), exVols: '',
        pm: String(vals[12] || ''), autoEval: String(vals[14] || ''),
        taken: vals[15] || '', factEntry: vals[16] || '', factR: vals[17] || '',
        sigKey: key
      });
    } else if (isV1816) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        stopPct: Number(vals[8]) || parseStopPctV1814_(null, vals[12]),
        atrPct: Number(vals[9]) || parseAtrPctV1816_(null, vals[12]),
        vol1h: Number(vals[10]) || parseVol1hV174_(null, vals[12]),
        qv: Number(vals[11]) || 0, pm: String(vals[12] || ''),
        autoEval: '',
        taken: vals[14] || '', factEntry: vals[15] || '', factR: vals[16] || '',
        sigKey: key
      });
    } else if (isV1814) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        stopPct: Number(vals[8]) || parseStopPctV1814_(null, vals[11]),
        atrPct: parseAtrPctV1816_(null, vals[11]),
        vol1h: Number(vals[9]) || parseVol1hV174_(null, vals[11]),
        qv: Number(vals[10]) || 0, pm: String(vals[11] || ''),
        taken: vals[13] || '', factEntry: vals[14] || '', factR: vals[15] || '',
        sigKey: key
      });
    } else if (isV174) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        stopPct: parseStopPctV1814_(null, vals[10]),
        vol1h: Number(vals[8]) || parseVol1hV174_(null, vals[10]),
        qv: Number(vals[9]) || 0, pm: String(vals[10] || ''),
        taken: vals[12] || '', factEntry: vals[13] || '', factR: vals[14] || '',
        sigKey: key
      });
    } else if (isV167) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        vol1h: parseVol1hV174_(null, vals[13]),
        qv: Number(vals[12]) || 0, pm: String(vals[13] || ''),
        taken: vals[15] || '', factEntry: vals[16] || '', factR: vals[17] || '',
        sigKey: key
      });
    } else {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
        vol1h: parseVol1hV174_(null, vals[10]),
        qv: Number(vals[9]) || 0, pm: String(vals[10] || ''),
        taken: '', factEntry: '', factR: '', sigKey: key
      });
    }
  };


  const data = histSh.getRange(4, 1, lastR - 3, Math.min(readCols, histSh.getLastColumn())).getValues();
  let curDate = '';
  for (let i = 0; i < data.length; i++) {
    const c0 = String(data[i][0] || '');
    const m = c0.match(/(\d{4}-\d{2}-\d{2})/);
    if (m && (c0.indexOf('Сигналов:') >= 0 || c0.indexOf('Всего:') >= 0) && c0.indexOf('ПАПКА') < 0) {
      curDate = m[1];
      if (!byDate[curDate]) byDate[curDate] = [];
    } else if (c0.indexOf('ПАПКА LONG') >= 0 || c0.indexOf('ПАПКА SHORT') >= 0) {
      continue;
    } else if (curDate && data[i][2]) {
      addRow(curDate, data[i]);
    }
  }
  return byDate;
}


function renderHistoryTabV166_(sh, byDate, todayStr, keepDays) {
  let dates = Object.keys(byDate).sort().reverse();
  if (keepDays && keepDays > 0) {
    const cutoff = Utilities.formatDate(new Date(Date.now() - keepDays * 24 * 3600 * 1000), sh.getParent().getSpreadsheetTimeZone() || 'UTC', 'yyyy-MM-dd');
    dates = dates.filter(d => d >= cutoff || d === todayStr);
  }
  if (dates.indexOf(todayStr) < 0) dates.unshift(todayStr);


  // v18.26: Живая сводка WR% и Итог R по каждой воронке в шапке истории (B2)
  try {
    let rrVal = 2.0;
    const setShH = sh.getParent().getSheetByName(TAB_SETTINGS_V150);
    if (setShH) {
      const rawRR = Number(setShH.getRange('B28').getValue());
      if (isFinite(rawRR) && rawRR > 0) rrVal = rawRR;
    }
    const fStats = {};
    dates.forEach(dStr => {
      (byDate[dStr] || []).forEach(x => {
        const fn = String(x.funnel || 'Прочее');
        const gr = (String(x.grade || '').indexOf('A+') >= 0) ? 'A+' : 'B';
        const keyS = fn + ' [' + gr + ']';
        if (!fStats[keyS]) fStats[keyS] = { tp: 0, be: 0, sl: 0, netR: 0 };
        const pmS = String(x.pm || '');
        const w = (pmS.indexOf('Риск 0.5R') >= 0 || fn.indexOf('1. Крипто LONG') === 0 || fn.indexOf('5. Акции LONG') === 0) ? 0.5 : 1.0;
        const ae = String(x.autoEval || '');
        if (ae.indexOf('\u2705') === 0) { fStats[keyS].tp++; const mR = ae.match(/\+([\d.]+)R/i); const tpR = mR ? Number(mR[1]) : rrVal; fStats[keyS].netR += w * tpR; }
        else if (ae.indexOf('\uD83D\uDFE1') === 0) { fStats[keyS].be++; }
        else if (ae.indexOf('\u274C') === 0) { fStats[keyS].sl++; fStats[keyS].netR -= w; }
      });
    });
    const parts = [];
    Object.keys(fStats).sort().forEach(keyS => {
      const st = fStats[keyS];
      const closed = st.tp + st.be + st.sl;
      if (closed > 0) {
        const wr = Math.round((st.tp / closed) * 100);
        const rStr = (st.netR >= 0 ? '+' : '') + st.netR.toFixed(1) + 'R';
        parts.push(keyS + ': ' + wr + '% (' + rStr + ', ' + st.tp + '/' + st.be + '/' + st.sl + ')');
      }
    });
    if (parts.length) {
      const curB2 = String(sh.getRange(2, 2).getValue() || '');
      const baseB2 = curB2.split(' || \uD83D\uDCCA Воронки:')[0];
      sh.getRange(2, 2).setValue(baseB2 + ' || \uD83D\uDCCA Воронки: ' + parts.join(' · '));
    }
  } catch (eStat) {}


  const padH = arr => { while (arr.length < HIST_COLS_V167) arr.push(''); return arr; };
  const isSigLong = s => String(s.funnel || '').indexOf('LONG') >= 0 || String(s.status || '').indexOf('(LONG)') >= 0 || String(s.mode || '').indexOf('LONG') >= 0;


  const outVals = [];
  const dayBlocks = [];


  dates.forEach(dStr => {
    const items = byDate[dStr] || [];
    const longItems = items.filter(isSigLong);
    const shortItems = items.filter(s => !isSigLong(s));


    const hdrRowNum = 4 + outVals.length;
    let cntTp = 0, cntBe = 0, cntSl = 0, cntOpen = 0;
    items.forEach(x => {
      const ae = String(x.autoEval || '');
      if (ae.indexOf('\u2705') === 0) cntTp++;
      else if (ae.indexOf('\uD83D\uDFE1') === 0) cntBe++;
      else if (ae.indexOf('\u274C') === 0) cntSl++;
      else if (ae.indexOf('\u23F3') === 0) cntOpen++;
    });
    const evalSummary = (cntTp + cntBe + cntSl + cntOpen > 0)
      ? ('   |   \u2705 TP: ' + cntTp + ' · \uD83D\uDFE1 БУ: ' + cntBe + ' · \u274C SL: ' + cntSl + (cntOpen ? (' · \u23F3 В работе: ' + cntOpen) : ''))
      : '';
    const label = '\uD83D\uDCC5 ' + dStr + (dStr === todayStr ? ' (СЕГОДНЯ)' : '') +
      '   |   Всего: ' + items.length + ' (\uD83D\uDFE2 LONG: ' + longItems.length + ' · \uD83D\uDD34 SHORT: ' + shortItems.length + ')' + evalSummary;
    outVals.push(padH([label]));
    const dayStartRow = 4 + outVals.length;
    const folders = [];


    if (items.length) {
      const pushFolder = (side, list) => {
        if (!list.length) return;
        const fHdrRow = 4 + outVals.length;
        const fLabel = (side === 'LONG' ? '\uD83D\uDFE2 ПАПКА LONG' : '\uD83D\uDD34 ПАПКА SHORT') +
          ' — ' + dStr + '   |   Сделок: ' + list.length;
        outVals.push(padH([fLabel]));
        const fStartRow = 4 + outVals.length;
        list.forEach(s => {
          const vAllH = Number(s.volAll24) > 0 ? Number(s.volAll24) : (Number(s.qv) || 0);
          const exTxtH = String(s.exVols || (vAllH > 0 ? ('Bitunix ' + fmtVolMBV1818_(vAllH)) : '—'));
          outVals.push([s.time, s.funnel, s.sym, s.grade, s.mode, s.tf, s.status, s.price, s.stopPct || parseStopPctV1814_(s, s.pm) || 0, s.atrPct || parseAtrPctV1816_(s, s.pm) || 0, fmtVolMBV1818_(s.vol1h || 0), fmtVolMBV1818_(vAllH), exTxtH, s.pm, '', s.autoEval || '\u23F3 Ожидает проверки', s.taken || '', s.factEntry || '', s.factR || '']);
        });
        folders.push({ side: side, hdrRow: fHdrRow, startRow: fStartRow, count: list.length, items: list });
      };
      pushFolder('LONG', longItems);
      pushFolder('SHORT', shortItems);
    } else {
      outVals.push(padH(['—', 'За этот день сигналов пока нет']));
    }
    const dayCount = (4 + outVals.length) - dayStartRow;
    dayBlocks.push({ hdrRow: hdrRowNum, startRow: dayStartRow, count: dayCount, hasItems: items.length > 0, isToday: dStr === todayStr, folders: folders });
  });


  if (!outVals.length) return;
  const prevLast = sh.getLastRow();
  if (prevLast >= 4) {
    try {
      const grpRng = sh.getRange(4, 1, prevLast - 3, 1);
      grpRng.shiftRowGroupDepth(-1);
      grpRng.shiftRowGroupDepth(-1);
    } catch (e) {}
    sh.getRange(4, 1, prevLast - 3, Math.max(sh.getLastColumn(), 19)).breakApart().clear();
  }
  try {
    const maxC = sh.getMaxColumns();
    if (maxC > HIST_COLS_V167) sh.deleteColumns(HIST_COLS_V167 + 1, maxC - HIST_COLS_V167);
  } catch (ce) {}
  sh.getRange(4, 1, outVals.length, 1).setNumberFormat('@');
  const fullRng = sh.getRange(4, 1, outVals.length, HIST_COLS_V167);
  fullRng.setValues(outVals)
    .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);


  try { sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); } catch (e) {}
  const ynRule = SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(true).build();


  dayBlocks.forEach(blk => {
    sh.getRange(blk.hdrRow, 1, 1, HIST_COLS_V167).merge()
      .setBackground(blk.isToday ? '#1E3A8A' : '#334155')
      .setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10.5).setHorizontalAlignment('left');
    sh.setRowHeight(blk.hdrRow, 28);


    if (blk.hasItems) {
      blk.folders.forEach(fld => {
        sh.getRange(fld.hdrRow, 1, 1, HIST_COLS_V167).merge()
          .setBackground(fld.side === 'LONG' ? '#166534' : '#991B1B')
          .setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10).setHorizontalAlignment('left');
        sh.setRowHeight(fld.hdrRow, 24);


        const bgs = [], fcs = [], links = [];
        fld.items.forEach(s => {
          const isA = String(s.grade || '').indexOf('A+') >= 0;
          const rowBg = isA ? '#F0FDF4' : '#FFFFFF';
          const rb = new Array(HIST_COLS_V167).fill(rowBg);
          const rf = new Array(HIST_COLS_V167).fill('#0F172A');
          if (String(s.mode || '').indexOf('SHORT') >= 0) { rb[4] = '#FEE2E2'; rf[4] = '#991B1B'; }
          else if (String(s.mode || '').indexOf('ЛП') >= 0) { rb[4] = '#EDE9FE'; rf[4] = '#5B21B6'; }
          else { rb[4] = '#DCFCE7'; rf[4] = '#166534'; }
          rb[8] = '#FEF3C7'; rf[8] = '#92400E'; // Стоп (%)
          const hAtrVal = Number(s.atrPct || parseAtrPctV1816_(s, s.pm) || 0);
          const hAtrHot = (hAtrVal > 80) || (String(s.pm || '').toUpperCase().indexOf('ПЕРЕГРЕТ') >= 0);
          rb[9] = hAtrHot ? '#FECACA' : '#ECFDF5'; rf[9] = hAtrHot ? '#991B1B' : '#065F46'; // ATR 1D (%)
          rb[10] = '#E0F2FE'; rf[10] = '#0369A1'; // Объём 1ч
          rb[11] = '#EEF2FF'; rf[11] = '#3730A3'; // Объём 24ч (Все)
          rb[12] = '#F8FAFC'; rf[12] = '#1E293B'; // Биржи (Объём 24ч)
          if (hAtrHot) {
            rb[6] = '#FED7AA'; rf[6] = '#9A3412';
            rb[13] = '#FECACA'; rf[13] = '#991B1B'; // Загорается ATR ПЕРЕГРЕТ в Истории!
          }
          rf[14] = '#1D4ED8';
          const aeStr = String(s.autoEval || '');
          if (aeStr.indexOf('\u2705') === 0) { rb[15] = '#DCFCE7'; rf[15] = '#166534'; }
          else if (aeStr.indexOf('\u274C') === 0) { rb[15] = '#FEE2E2'; rf[15] = '#991B1B'; }
          else if (aeStr.indexOf('\uD83D\uDFE1') === 0) { rb[15] = '#FEF3C7'; rf[15] = '#92400E'; }
          else if (aeStr.indexOf('\u23F3') === 0) { rb[15] = '#E0F2FE'; rf[15] = '#0369A1'; }
          else if (aeStr.indexOf('\u23F1') === 0) { rb[15] = '#F1F5F9'; rf[15] = '#475569'; }
          else { rb[15] = '#F8FAFC'; rf[15] = '#64748B'; }
          rb[16] = '#F8FAFC'; rb[17] = '#F8FAFC'; rb[18] = '#F8FAFC';
          bgs.push(rb); fcs.push(rf);
          links.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + s.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + s.sym).build()]);
        });
        sh.getRange(fld.startRow, 1, fld.count, HIST_COLS_V167).setBackgrounds(bgs).setFontColors(fcs);
        sh.getRange(fld.startRow, 1, fld.count, 1).setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 3, fld.count, 1).setFontWeight('bold');
        sh.getRange(fld.startRow, 4, fld.count, 3).setFontWeight('bold').setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 8, fld.count, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
        sh.getRange(fld.startRow, 9, fld.count, 1).setNumberFormat('0.0"%"').setFontWeight('bold').setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 10, fld.count, 1).setNumberFormat('0"%"').setFontWeight('bold').setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 11, fld.count, 2).setNumberFormat('@').setFontWeight('bold').setHorizontalAlignment('right');
        sh.getRange(fld.startRow, 13, fld.count, 1).setNumberFormat('@').setFontSize(8.5).setHorizontalAlignment('left');
        sh.getRange(fld.startRow, 14, fld.count, 1).setFontSize(9);
        sh.getRange(fld.startRow, 15, fld.count, 1).setNumberFormat('@').setHorizontalAlignment('center').setRichTextValues(links);
        sh.getRange(fld.startRow, 16, fld.count, 1).setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 17, fld.count, 1).setHorizontalAlignment('center').setDataValidation(ynRule);
        sh.getRange(fld.startRow, 18, fld.count, 2).setHorizontalAlignment('right');
        sh.setRowHeights(fld.startRow, fld.count, 34);
      });
    } else {
      sh.getRange(blk.startRow, 2, 1, HIST_COLS_V167 - 1).merge().setFontStyle('italic').setFontColor('#64748B');
      sh.getRange(blk.startRow, 1, 1, HIST_COLS_V167).setBackground('#F8FAFC');
      sh.setRowHeight(blk.startRow, 24);
    }


    try {
      sh.getRange(blk.startRow, 1, blk.count, 1).shiftRowGroupDepth(1);
      if (blk.hasItems) {
        blk.folders.forEach(fld => {
          sh.getRange(fld.startRow, 1, fld.count, 1).shiftRowGroupDepth(1);
        });
      }
      const grp = sh.getRowGroup(blk.startRow, 1);
      if (grp) {
        if (blk.isToday) grp.expand();
        else grp.collapse();
      }
    } catch (ge) {}
  });
}
function processDailyArchiveAndEmailV162_(ss, liveObj) {
  const cfg = readSettingsV150_(ss);
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const now = new Date();
  const dateStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const timeStr = Utilities.formatDate(now, tz, 'HH:mm');
  const m = liveObj.meta || {};
  const btcText = m.btcBrief || ('BTC 1H/4H: ' + (m.btc || ''));


  const prevDateStr = Utilities.formatDate(new Date(now.getTime() - 24 * 3600 * 1000), tz, 'yyyy-MM-dd');
  const existingHist = ss.getSheetByName(TAB_HISTORY_V166);
  const byDate = readAllHistoryBlocksV166_(ss, existingHist);
  const histSh = ensureHistoryTabV166_(ss, dateStr, timeStr, btcText);
  if (!byDate[dateStr]) byDate[dateStr] = [];
  const evalRes = (liveObj && liveObj.evalResults && typeof liveObj.evalResults === 'object') ? liveObj.evalResults : {};
  const liveUpd = (liveObj && liveObj.liveUpdates && typeof liveObj.liveUpdates === 'object') ? liveObj.liveUpdates : {};
  Object.keys(byDate).forEach(dKey => {
    (byDate[dKey] || []).forEach(x => {
      if (!x || !x.sigKey) return;
      const eKey = dKey + '|' + x.sigKey;
      if (evalRes[eKey] && !isFinalAutoEvalV1817_(x.autoEval)) {
        x.autoEval = String(evalRes[eKey]);
      }
      // v18.26: Обновляем фактический ATR (без потолка 100% — если 200%, то 200%) и объёмы у всех активных сигналов
      const lu = liveUpd[eKey];
      if (lu && !isFinalAutoEvalV1817_(x.autoEval)) {
        // v18.27: НЕ затираем ATR входа (защита от survivorship bias в статистике!)
        if (Number(lu.volAll24) > 0) { x.volAll24 = Number(lu.volAll24); x.qv = Number(lu.volAll24); }
        if (lu.exVols) x.exVols = String(lu.exVols);
        if (dKey === dateStr) {
          const ft = String(x.time || '').split('→')[0].trim() || timeStr;
          x.time = (ft === timeStr) ? ft : (ft + ' → ' + timeStr);
        }
      }
    });
  });
  const prevDayKeys = {};
  (byDate[prevDateStr] || []).forEach(x => { if (x && x.sigKey) prevDayKeys[x.sigKey] = true; });


  const funnelLabels = {
    BTC: '0. BTC PRO',
    CL: '1. Крипто LONG',
    CS: '2. Крипто SHORT',
    TL: '3. TradFi LONG',
    TS: '4. TradFi SHORT',
    SL: '5. Акции LONG',
    SS: '6. Акции SHORT'
  };
  const allCurrent = [];
  ['BTC', 'CL', 'CS', 'TL', 'TS', 'SL', 'SS'].forEach(key => {
    const spec = SPECS_V7[key];
    const isLong = (key === 'CL' || key === 'TL' || key === 'SL');
    const tabSh = ss.getSheetByName(spec.tab);
    const defaultMinVol = (key === 'CL' || key === 'CS') ? (cfg.minVolCrypto || 0) : ((key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? (cfg.minVolTradfi || 0) : 0);
    const rawB3 = tabSh ? tabSh.getRange('B3').getValue() : '';
    const minVol = (rawB3 !== '' && rawB3 !== null && !isNaN(Number(rawB3))) ? Math.max(0, Number(rawB3)) : defaultMinVol;


    (liveObj[key] || []).filter(s => s.qv >= minVol).forEach(s => {
      const plusCnt = s.pluses ? s.pluses.split(',').length : 0;
      const isAPlus = s.grade ? (String(s.grade).indexOf('A+') >= 0) : (!s.warnBg && Boolean(s.oiBoost));
      const grade = isAPlus ? '\uD83D\uDD25 A+' : '⭐ B';
      const stShow = (s.distPct > 0 && String(s.status || '').indexOf('ГОТОВ') >= 0) ? (s.status + ' (' + s.distPct + '%)') : String(s.status || '');
      const pm = '[' + grade + '] ' + (s.pluses || '') + (s.minuses && s.minuses !== 'Чисто' ? (' | ⚠ ' + s.minuses) : '');
      const sKeyCur = funnelLabels[key] + '|' + String(s.sym || '') + '|' + String(s.mode || '') + '|' + String(s.tf || '');
      // Анти-перенос: сигнал, который уже был вчера, НЕ переносится в сегодняшний день и НЕ шлёт повторное письмо!
      if (prevDayKeys[sKeyCur]) return;
      const vol1h = parseVol1hV174_(s, s.pluses);
      const stopPctVal = parseStopPctV1814_(s, s.pluses);
      const atrPctVal = parseAtrPctV1816_(s, s.pluses);
      allCurrent.push({
        time: timeStr, funnel: funnelLabels[key], sym: String(s.sym || ''),
        grade: grade, isAPlus: isAPlus, mode: String(s.mode || ''), tf: String(s.tf || ''),
        status: stShow, price: ((String(s.status || '').indexOf('ГОТОВ') >= 0 && Number(s.lvl) > 0) ? Number(s.lvl) : (Number(s.price) || 0)),
        stopPct: stopPctVal, atrPct: atrPctVal, vol1h: vol1h,
        qv: (Number(s.volAll24) > 0 ? Number(s.volAll24) : (s.qv || 0)), volAll24: Number(s.volAll24) || 0, exVols: String(s.exVols || ''), pm: pm, autoEval: '', taken: '', factEntry: '', factR: '',
        sigKey: sKeyCur
      });
    });
  });


  const props = PropertiesService.getScriptProperties();
  const sentPropKey = 'SENT_SIGS_' + dateStr;
  let sentSet = {};
  try { sentSet = JSON.parse(props.getProperty(sentPropKey) || '{}'); } catch (e) { sentSet = {}; }


  const newForEmail = [];
  allCurrent.forEach(item => {
    const ex = byDate[dateStr].find(x => x.sigKey === item.sigKey);
    if (ex) {
      const firstT = String(ex.time || '').split('→')[0].trim() || timeStr;
      ex.time = (firstT === timeStr) ? firstT : (firstT + ' → ' + timeStr);
      ex.status = item.status;
      // Без lookahead: сохраняем исходные ТВХ и стоп первого появления сигнала неизменными!
      if (!(Number(ex.price) > 0) && Number(item.price) > 0) ex.price = item.price;
      if (!(Number(ex.stopPct) > 0) && Number(item.stopPct) > 0) ex.stopPct = item.stopPct;
      ex.grade = item.grade;
      ex.isAPlus = item.isAPlus;
      if (item.atrPct > 0 && !(Number(ex.atrPct) > 0)) ex.atrPct = item.atrPct;
      if (item.vol1h > 0) ex.vol1h = item.vol1h;
      if (item.volAll24 > 0) ex.volAll24 = item.volAll24;
      if (item.qv > 0) ex.qv = item.qv;
      if (item.exVols) ex.exVols = item.exVols;
      if (item.pm) ex.pm = item.pm;
    } else {
      byDate[dateStr].push(item);
      if (!sentSet[item.sigKey]) {
        newForEmail.push(item);
        sentSet[item.sigKey] = timeStr;
      }
    }
  });


  renderHistoryTabV166_(histSh, byDate, dateStr, cfg.keepDailyDays);


  if (newForEmail.length) {
    try {
      let ser = JSON.stringify(sentSet);
      if (ser.length > 8000) {
        const ks = Object.keys(sentSet);
        const trimmed = {};
        ks.slice(-120).forEach(k => { trimmed[k] = sentSet[k]; });
        ser = JSON.stringify(trimmed);
      }
      props.setProperty(sentPropKey, ser);
      Object.keys(props.getProperties()).forEach(pk => {
        if (pk.indexOf('SENT_SIGS_') === 0 && pk !== sentPropKey) props.deleteProperty(pk);
      });
    } catch (pe) {
      Logger.log('SENT_SIGS save error: ' + pe);
    }
    if (cfg.emailEnabled) {
      try {
        if (MailApp.getRemainingDailyQuota() > 0) {
          sendSignalEmailV162_(ss, cfg, newForEmail, dateStr + ' ' + timeStr, btcText);
        }
      } catch (me) {
        Logger.log('Email quota/send error: ' + me);
      }
    }
  }
}


function escHtmlV162_(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}


function sendSignalEmailV162_(ss, cfg, signals, whenStr, btcText) {
  const recipient = cfg.emailTo || Session.getEffectiveUser().getEmail() || ss.getOwner().getEmail();
  if (!recipient) return;


  const tickers = signals.slice(0, 4).map(s => s.sym + ' (' + s.tf + ')').join(', ') + (signals.length > 4 ? ' +' + (signals.length - 4) : '');
  const subject = '\uD83D\uDD25 Bitunix PRO: ' + signals.length + ' нов. сигнал(ов) — ' + tickers;


  const rowsHtml = signals.map(s => {
    const url = 'https://www.bitunix.com/contract-trade/' + encodeURIComponent(s.sym);
    const bg = s.isAPlus ? '#f0fdf4' : '#ffffff';
    return '<tr style="background:' + bg + ';">' +
      '<td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">' + escHtmlV162_(s.funnel) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">' + escHtmlV162_(s.sym + ' ' + s.grade) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;">' + escHtmlV162_(s.mode + ' · ' + s.tf) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;">' + escHtmlV162_(s.status) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;text-align:right;">ТВХ: <b>' + escHtmlV162_(s.price) + '</b><br>Объём 1ч: <b style="color:#0369a1;">$' + escHtmlV162_(Math.round(s.vol1h || 0).toLocaleString('en-US')) + '</b><br>Объём 24ч: $' + escHtmlV162_(Math.round(s.qv || 0).toLocaleString('en-US')) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;font-size:12px;">' + escHtmlV162_(s.pm) + '</td>' +
      '<td style="padding:8px;border:1px solid #cbd5e1;text-align:center;"><a href="' + url + '" style="color:#1d4ed8;font-weight:bold;">Открыть</a></td>' +
    '</tr>';
  }).join('');


  const htmlBody =
    '<div style="font-family:Arial,sans-serif;color:#0f172a;">' +
      '<h2 style="margin:0 0 8px;">⚡ Новые сигналы Bitunix PRO v18.18 (' + escHtmlV162_(whenStr) + ')</h2>' +
      '<p style="margin:0 0 12px;padding:10px;background:#eff6ff;border-left:4px solid #1d4ed8;font-size:13px;"><b>\uD83E\uDDED Контекст BTC:</b> ' + escHtmlV162_(btcText || '—') + '</p>' +
      '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
        '<thead><tr style="background:#1e293b;color:#ffffff;">' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">Воронка</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">Тикер</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">Режим / ТФ</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">Статус</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">ТВХ / Объёмы</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">Плюсы / OI</th>' +
          '<th style="padding:8px;border:1px solid #cbd5e1;">График</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>' +
      '<p style="margin:14px 0 0;font-size:13px;">\uD83D\uDCCA <a href="' + ss.getUrl() + '" style="color:#1d4ed8;font-weight:bold;">Открыть таблицу «Тест воронки Bitunix»</a> (сигнал также сохранён в дневной вкладке \uD83D\uDCC5).</p>' +
    '</div>';


  const plainBody = signals.map(s =>
    s.funnel + ' | ' + s.sym + ' ' + s.grade + ' | ' + s.mode + ' ' + s.tf + ' | ' + s.status + ' | ТВХ: ' + s.price + ' | Стоп: ' + (s.stopPct || 0) + '% | Объём 1ч: $' + Math.round(s.vol1h || 0) + ' | Объём 24ч: $' + Math.round(s.qv || 0) + ' | ' + s.pm + ' | https://www.bitunix.com/contract-trade/' + s.sym
  ).join('\n');


  MailApp.sendEmail({
    to: recipient,
    subject: subject,
    body: 'Новые сигналы Bitunix PRO (' + whenStr + '):\n\n' + plainBody + '\n\nТаблица: ' + ss.getUrl(),
    htmlBody: htmlBody
  });
}


function testEmailAlertV162() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = readSettingsV150_(ss);
  const recipient = cfg.emailTo || Session.getEffectiveUser().getEmail() || ss.getOwner().getEmail();
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');


  // Сразу создадим и проверим сегодняшнюю дневную вкладку \uD83D\uDCC5
  const hSh = ensureHistoryTabV166_(ss, nowStr.slice(0, 10), nowStr.slice(11), 'Проверка единой вкладки истории и почты');
  const byD = readAllHistoryBlocksV166_(ss, hSh);
  renderHistoryTabV166_(hSh, byD, nowStr.slice(0, 10), cfg.keepDailyDays);


  MailApp.sendEmail({
    to: recipient,
    subject: '✅ Тест уведомлений Bitunix PRO v16.2 работает!',
    body: 'Почтовые уведомления Bitunix PRO v16.2 подключены (' + nowStr + '). Таблица: ' + ss.getUrl(),
    htmlBody:
      '<div style="font-family:Arial,sans-serif;color:#0f172a;">' +
        '<h3>✅ Почтовые уведомления Bitunix PRO v16.2 подключены!</h3>' +
        '<p>Время проверки: <b>' + nowStr + '</b></p>' +
        '<p>Теперь при каждом новом сигнале с GitHub (24/7) тебе сразу придёт письмо, а сам сигнал навсегда сохранится в дневной вкладке <b>\uD83D\uDCC5 ' + nowStr.slice(0, 10) + '</b>.</p>' +
        '<p><a href="' + ss.getUrl() + '">Открыть таблицу Bitunix PRO</a></p>' +
      '</div>'
  });
  ss.toast('Тестовое письмо отправлено на ' + recipient + ' + создана вкладка \uD83D\uDCC5 ' + nowStr.slice(0, 10), '✅ Готово', 8);
}




// ===================== ОТСЛЕЖИВАНИЕ ЛИСТИНГОВ И ДЕЛИСТИНГОВ BITUNIX (v16.4) =====================
const TAB_LISTINGS_V164 = '\uD83C\uDD95 ЛИСТИНГ / ДЕЛИСТИНГ';


function saveChunkedPropV164_(props, prefix, text) {
  const chunkSize = 6000;
  const oldKeys = Object.keys(props.getProperties()).filter(k => k.indexOf(prefix) === 0);
  const chunks = [];
  for (let i = 0; i < text.length; i += chunkSize) chunks.push(text.slice(i, i + chunkSize));
  const payload = {};
  payload[prefix + 'COUNT'] = String(chunks.length);
  for (let i = 0; i < chunks.length; i++) payload[prefix + i] = chunks[i];
  props.setProperties(payload, false);
  oldKeys.forEach(k => { if (!(k in payload)) props.deleteProperty(k); });
}


function loadChunkedPropV164_(props, prefix) {
  const cnt = Number(props.getProperty(prefix + 'COUNT') || 0);
  if (!cnt) return '';
  let out = '';
  for (let i = 0; i < cnt; i++) out += (props.getProperty(prefix + i) || '');
  return out;
}


function ensureListingsTabV164_(ss, statusLine) {
  let sh = ss.getSheetByName(TAB_LISTINGS_V164);
  if (!sh) {
    sh = ss.insertSheet(TAB_LISTINGS_V164, ss.getSheets().length);
    const hdr = [
      ['\uD83C\uDD95 МОНИТОРИНГ ЛИСТИНГОВ И ДЕЛИСТИНГОВ BITUNIX (новые монеты добавляются в анализ автоматически!)', '', '', '', '', ''],
      [statusLine || 'Отслеживание активно 24/7', '', '', '', '', ''],
      ['Дата и время', 'Событие', 'Тикер', 'Рынок', 'Статус анализа', 'График Bitunix']
    ];
    sh.getRange(1, 1, 3, 6).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(1, 1, 1, 6).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, 6).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, 6).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    const widths = [145, 140, 145, 95, 310, 145];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 28);
    sh.setFrozenRows(3);
  } else if (statusLine) {
    sh.getRange(2, 1).setValue(statusLine);
  }
  return sh;
}


function processListingsAndDelistingsV164_(ss, liveObj) {
  const m = liveObj.meta || {};
  const cSyms = Array.isArray(m.cryptoSyms) ? m.cryptoSyms : [];
  const tSyms = Array.isArray(m.tradfiSyms) ? m.tradfiSyms : [];
  const totalNow = cSyms.length + tSyms.length;
  // Защита от временного сбоя API Bitunix (не шлём ложные делистинги при неполном ответе)
  if (totalNow < 400) return;


  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  const statusLine = 'Активно на бирже Bitunix: ' + cSyms.length + ' Крипто + ' + tSyms.length + ' TradFi = ' + totalNow + ' пар | Проверено: ' + nowStr;
  const sh = ensureListingsTabV164_(ss, statusLine);


  const curMap = {};
  cSyms.forEach(s => { curMap[s] = 'Крипто'; });
  tSyms.forEach(s => { curMap[s] = 'TradFi'; });


  const props = PropertiesService.getScriptProperties();
  const prevRaw = loadChunkedPropV164_(props, 'BITUNIX_UNIV_V164_');
  const curSerialized = Object.keys(curMap).sort().map(s => s + ':' + curMap[s]).join(',');


  if (!prevRaw) {
    // Первый запуск — сохраняем базовый снимок без спама
    saveChunkedPropV164_(props, 'BITUNIX_UNIV_V164_', curSerialized);
    return;
  }


  const prevMap = {};
  prevRaw.split(',').forEach(pair => {
    const idx = pair.indexOf(':');
    if (idx > 0) prevMap[pair.slice(0, idx)] = pair.slice(idx + 1);
  });


  const added = [];
  const removedRaw = [];
  Object.keys(curMap).forEach(s => { if (!prevMap[s]) added.push({ sym: s, mkt: curMap[s] }); });
  Object.keys(prevMap).forEach(s => { if (!curMap[s]) removedRaw.push({ sym: s, mkt: prevMap[s] }); });


  // Анти-фликер защита: делистинг подтверждается ТОЛЬКО если тикер отсутствовал 2 запуска подряд!
  const missPrev = {};
  (props.getProperty('BITUNIX_MISS_V172_') || '').split(',').forEach(s => { if (s) missPrev[s] = true; });
  const removed = [];
  const missNext = [];
  removedRaw.forEach(x => {
    if (missPrev[x.sym]) {
      removed.push(x);
    } else {
      missNext.push(x.sym);
      curMap[x.sym] = x.mkt; // сохраняем в снимке до 2-го подтверждения
    }
  });
  props.setProperty('BITUNIX_MISS_V172_', missNext.join(','));
  const curSerializedSafe = Object.keys(curMap).sort().map(s => s + ':' + curMap[s]).join(',');


  if (!added.length && !removed.length) {
    if (curSerialized !== prevRaw) saveChunkedPropV164_(props, 'BITUNIX_UNIV_V164_', curSerializedSafe);
    if (sh.getLastRow() < 4) {
      sh.getRange(4, 1, 1, 6).setValues([[nowStr, 'Мониторинг 24/7', '—', 'Все (' + totalNow + ')', 'Новых листингов и делистингов пока не было (базовый снимок сохранён)', '']])
        .setFontFamily('Arial').setFontSize(10).setFontStyle('italic').setFontColor('#64748B').setBackground('#F8FAFC');
      sh.setRowHeight(4, 24);
    }
    return;
  }


  // Если в 4-й строке стояла заглушка мониторинга — удаляем перед вставкой реального события
  if (sh.getLastRow() >= 4 && String(sh.getRange(4, 2).getValue() || '') === 'Мониторинг 24/7') {
    sh.deleteRow(4);
  }


  // Обновляем снимок
  saveChunkedPropV164_(props, 'BITUNIX_UNIV_V164_', curSerializedSafe);


  // Записываем события в таблицу (свежие сверху, начиная со строки 4)
  const events = [];
  added.forEach(x => events.push({
    ev: '\uD83D\uDFE2 ЛИСТИНГ', sym: x.sym, mkt: x.mkt,
    note: 'Автоматически добавлен в 24/7 анализ Bitunix', bg: '#F0FDF4', fc: '#166534'
  }));
  removed.forEach(x => events.push({
    ev: '\uD83D\uDD34 ДЕЛИСТИНГ', sym: x.sym, mkt: x.mkt,
    note: 'Удалён с биржи Bitunix (исключён из анализа)', bg: '#FEF2F2', fc: '#991B1B'
  }));


  sh.insertRowsBefore(4, events.length);
  const vals = events.map(e => [nowStr, e.ev, e.sym, e.mkt, e.note, '']);
  const rng = sh.getRange(4, 1, vals.length, 6);
  rng.setValues(vals)
    .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);


  const bgs = events.map(e => [e.bg, e.bg, e.bg, e.bg, e.bg, e.bg]);
  const fcs = events.map(e => ['#0F172A', e.fc, '#0F172A', '#0F172A', '#334155', '#1D4ED8']);
  const links = events.map(e => [SpreadsheetApp.newRichTextValue().setText('Bitunix ' + e.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + e.sym).build()]);
  rng.setBackgrounds(bgs).setFontColors(fcs);
  sh.getRange(4, 1, vals.length, 2).setHorizontalAlignment('center');
  sh.getRange(4, 2, vals.length, 2).setFontWeight('bold');
  sh.getRange(4, 4, vals.length, 1).setHorizontalAlignment('center');
  sh.getRange(4, 6, vals.length, 1).setHorizontalAlignment('center').setRichTextValues(links);
  sh.setRowHeights(4, vals.length, 32);


  // Уведомление на почту (если включено в ⚙️ НАСТРОЙКИ)
  const cfg = readSettingsV150_(ss);
  if (cfg.emailEnabled) {
    const recipient = cfg.emailTo || Session.getEffectiveUser().getEmail() || ss.getOwner().getEmail();
    if (recipient) {
      const subj = '\uD83C\uDD95 Bitunix: ' +
        (added.length ? ('+' + added.length + ' листинг ') : '') +
        (removed.length ? ('-' + removed.length + ' делистинг') : '');
      const listHtml = events.map(e =>
        '<li style="margin:4px 0;"><b>' + escHtmlV162_(e.ev) + '</b> — <b>' + escHtmlV162_(e.sym) + '</b> (' + escHtmlV162_(e.mkt) + ') · ' +
        '<a href="https://www.bitunix.com/contract-trade/' + encodeURIComponent(e.sym) + '">Открыть на Bitunix</a></li>'
      ).join('');
      if (MailApp.getRemainingDailyQuota() > 0) MailApp.sendEmail({
        to: recipient,
        subject: subj.trim(),
        body: 'Изменения списка инструментов Bitunix (' + nowStr + '):\n' + events.map(e => e.ev + ' ' + e.sym + ' (' + e.mkt + ')').join('\n') + '\n\nТаблица: ' + ss.getUrl(),
        htmlBody: '<div style="font-family:Arial,sans-serif;color:#0f172a;"><h3>\uD83C\uDD95 Изменения на бирже Bitunix (' + escHtmlV162_(nowStr) + ')</h3><ul>' + listHtml + '</ul><p>Новые монеты уже автоматически включены в 24/7 сканирование. <a href="' + ss.getUrl() + '">Открыть таблицу</a></p></div>'
      });
    }
  }
}


function doGet(e) {
  try {
    const p = (e && e.parameter) ? e.parameter : {};
    if (p.action === 'config') {
      if (p.secret !== WEBHOOK_SECRET_V148) {
        return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Bad secret' })).setMimeType(ContentService.MimeType.JSON);
      }
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const cfg = readSettingsV150_(ss);
      const pendingEval = collectPendingEvalV1817_(ss);
      return ContentService.createTextOutput(JSON.stringify({ ok: true, config: cfg, pendingEval: pendingEval })).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput('Bitunix PRO v18.36 CHECKLIST-ONLY+LIVE-30D (OK)').setMimeType(ContentService.MimeType.TEXT);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}


function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Busy (concurrent webhook skipped)' })).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.secret !== WEBHOOK_SECRET_V148) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Bad secret' })).setMimeType(ContentService.MimeType.JSON);
    }
    if (PropertiesService.getScriptProperties().getProperty('CHECKLIST_ONLY_MODE_V1836') === '1') {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, mode: 'checklist_only_skip_funnels' })).setMimeType(ContentService.MimeType.JSON);
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSettingsTabV150_(ss);
    const norm = arr => (arr || []).map(s => Object.assign({
      sym: '', qv: 0, volAll24: 0, exVols: '', vol1h: 0, tf: '1H', mode: 'ПРОБОЙ', status: 'ВХОД',
      rank: 1, warnBg: false, oiBoost: false, price: 0, lvl: 0, stopP: 0, tpP: 0, stopPct: 0, distPct: 0,
      pluses: '', minuses: 'Чисто'
    }, s));
    const m = data.meta || {};
    const live = {
      BTC: norm(data.BTC),
      CL: norm(data.CL),
      CS: norm(data.CS),
      TL: norm(data.TL),
      TS: norm(data.TS),
      SL: norm(data.SL),
      SS: norm(data.SS),
      evalResults: (data.evalResults && typeof data.evalResults === 'object') ? data.evalResults : {},
      liveUpdates: (data.liveUpdates && typeof data.liveUpdates === 'object') ? data.liveUpdates : {},
      meta: {
        btc: m.btc || 'FLAT/FLAT',
        spy: m.spy || 'FLAT/FLAT',
        checkedC: m.checkedC || 0,
        totalC: m.totalC || 0,
        checkedT: m.checkedT || 0,
        totalT: m.totalT || 0,
        checkedS: m.checkedS || 0,
        totalS: m.totalS || 0,
        candC: m.candC || 0,
        apiErrors: 0,
        quotaHit: false,
        btcBrief: m.btcBrief || '',
        spyBrief: m.spyBrief || '',
        sessName: (m.sessName || '') + ' · GitHub 24/7 (' + (m.sec || 0) + 'с)',
        cryptoSyms: Array.isArray(m.cryptoSyms) ? m.cryptoSyms : [],
        tradfiSyms: Array.isArray(m.tradfiSyms) ? m.tradfiSyms : []
      }
    };
    renderTabsV148_(ss, live);
    try {
      const pOk = PropertiesService.getScriptProperties();
      pOk.setProperty('LAST_OK_WEBHOOK_MS', String(Date.now()));
      pOk.setProperty('DEADMAN_ALERT_SENT', '0');
    } catch (pe) {}
    return ContentService.createTextOutput(JSON.stringify({ ok: true, count: live.BTC.length + live.CL.length + live.CS.length + live.TL.length + live.TS.length + live.SL.length + live.SS.length })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}


// ===================== LIVE-РЫНОК (ВСЕ OPEN ПАРЫ, 1 МИН + ЛИСТИНГ/ДЕЛИСТИНГ) + 30Д ЛЮБОЙ ТФ (v18.33) =====================
const TAB_LIVE_MARKET_V1831 = '\uD83D\uDCE1 РЫНОК LIVE (ВСЕ ПАРЫ)';
const TAB_HISTORY_30D_V1831 = '\uD83D\uDCCA ДАННЫЕ 30Д (ЛЮБОЙ ТФ)';
const LIVE_COLS_V1831 = 11;
const HIST30D_COLS_V1831 = 13;

const TF_CONFIG_V1831 = {
  '1m':  { min: 1,    okx: '1m',  gate: '1m'  },
  '5m':  { min: 5,    okx: '5m',  gate: '5m'  },
  '15m': { min: 15,   okx: '15m', gate: '15m' },
  '30m': { min: 30,   okx: '30m', gate: '30m' },
  '1h':  { min: 60,   okx: '1H',  gate: '1h'  },
  '2h':  { min: 120,  okx: '2H',  gate: '2h'  },
  '4h':  { min: 240,  okx: '4H',  gate: '4h'  },
  '6h':  { min: 360,  okx: '6H',  gate: '6h'  },
  '12h': { min: 720,  okx: '12H', gate: '12h' },
  '1d':  { min: 1440, okx: '1D',  gate: '1d'  }
};

const TRADFI_HINTS_V1831 = {
  XAU: 1, XAG: 1, SPY: 1, QQQ: 1, IWM: 1, DIA: 1, TLT: 1, GLD: 1, SLV: 1,
  USOIL: 1, UKOIL: 1, NATGAS: 1, COPPER: 1, NVDA: 1, TSLA: 1, AAPL: 1, AMZN: 1,
  MSFT: 1, META: 1, GOOGL: 1, GOOG: 1, NFLX: 1, AMD: 1, COIN: 1, MSTR: 1,
  PLTR: 1, HOOD: 1, CRCL: 1, INTC: 1, QCOM: 1, ASML: 1, SNOW: 1, CIEN: 1,
  UVXY: 1, OPENAI: 1, ANTHROPIC: 1, SPACEX: 1, SOXL: 1, SNDK: 1, CRWV: 1,
  TTWO: 1, BABA: 1, TSM: 1, AVGO: 1, ORCL: 1, JPM: 1,
  V: 1, MA: 1, DIS: 1, PYPL: 1, UBER: 1, ABNB: 1, SQ: 1, SHOP: 1, ARM: 1
};

function normBaseV1831_(sym) {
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

function stripMultBaseV1831_(base) {
  const s = String(base || '').toUpperCase();
  if (s.indexOf('1000000') === 0 && s.length > 7) return s.slice(7);
  if (s.indexOf('10000') === 0 && s.length > 5) return s.slice(5);
  if (s.indexOf('1000') === 0 && s.length > 4) return s.slice(4);
  if (s.indexOf('1M') === 0 && s.length > 3 && s !== '1MBABYDOGE') return s.slice(2);
  if (s.charAt(0) === 'K' && s.length > 3 && (s === 'KPEPE' || s === 'KSHIB' || s === 'KBONK' || s === 'KFLOKI' || s === 'KLUNC' || s === 'KNEIRO')) return s.slice(1);
  return s;
}

function isTradfiSymV1831_(sym) {
  const u = String(sym || '').toUpperCase();
  if (u.indexOf('STOCKUSDT') >= 0) return true;
  const b = normBaseV1831_(u);
  return Boolean(TRADFI_HINTS_V1831[b]);
}

function cachePutChunkedV1831_(prefix, obj, ttlSec) {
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
  } catch (e) {
    Logger.log('cachePutChunkedV1831_ err: ' + e);
  }
}

function cacheGetChunkedV1831_(prefix) {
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

function fetchExternalVolsV1831_(forceRefresh) {
  const CACHE_KEY = 'EXT_VOL7_V1831_';
  if (!forceRefresh) {
    const cached = cacheGetChunkedV1831_(CACHE_KEY);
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
    Logger.log('fetchExternalVolsV1831_ fetchAll err: ' + e);
    return { map: {}, okCount: 0, ts: Date.now() };
  }

  const map = {};
  let okCount = 0;
  const addEx = (rawBase, exKey, volUsd) => {
    const v = Number(volUsd) || 0;
    if (v <= 0) return;
    const b = stripMultBaseV1831_(rawBase);
    if (!b) return;
    if (!map[b]) map[b] = {};
    map[b][exKey] = (map[b][exKey] || 0) + Math.round(v);
  };

  // 0. OKX SWAP
  try {
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const j = JSON.parse(resps[0].getContentText());
      (j.data || []).forEach(t => {
        const id = String(t.instId || '');
        if (!id.endsWith('-USDT-SWAP')) return;
        const last = Number(t.last || 0);
        const volBase = Number(t.volCcy24h || 0);
        addEx(normBaseV1831_(id), 'okx', volBase * last);
      });
      okCount++;
    }
  } catch (e) {}

  // 1. Gate.io Futures USDT
  try {
    if (resps[1] && resps[1].getResponseCode() === 200) {
      const arr = JSON.parse(resps[1].getContentText());
      if (Array.isArray(arr)) {
        arr.forEach(t => {
          const c = String(t.contract || '');
          if (!c.endsWith('_USDT')) return;
          const v = Number(t.volume_24h_settle || t.volume_24h_quote || 0);
          addEx(normBaseV1831_(c), 'gate', v);
        });
        okCount++;
      }
    }
  } catch (e) {}

  // 2. Bitget USDT-FUTURES
  try {
    if (resps[2] && resps[2].getResponseCode() === 200) {
      const j = JSON.parse(resps[2].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDT')) return;
        const v = Number(t.quoteVolume || t.usdtVolume || 0);
        addEx(normBaseV1831_(sym), 'bg', v);
      });
      okCount++;
    }
  } catch (e) {}

  // 3. MEXC Futures
  try {
    if (resps[3] && resps[3].getResponseCode() === 200) {
      const j = JSON.parse(resps[3].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('_USDT')) return;
        addEx(normBaseV1831_(sym), 'mexc', Number(t.amount24 || 0));
      });
      okCount++;
    }
  } catch (e) {}

  // 4. KuCoin Futures
  try {
    if (resps[4] && resps[4].getResponseCode() === 200) {
      const j = JSON.parse(resps[4].getContentText());
      (j.data || []).forEach(t => {
        const sym = String(t.symbol || '');
        if (!sym.endsWith('USDTM')) return;
        addEx(normBaseV1831_(sym), 'kc', Number(t.turnoverOf24h || 0));
      });
      okCount++;
    }
  } catch (e) {}

  // 5. Hyperliquid Perps
  try {
    if (resps[5] && resps[5].getResponseCode() === 200) {
      const j = JSON.parse(resps[5].getContentText());
      if (Array.isArray(j) && j.length >= 2 && j[0] && Array.isArray(j[0].universe) && Array.isArray(j[1])) {
        const uni = j[0].universe;
        const ctx = j[1];
        for (let i = 0; i < Math.min(uni.length, ctx.length); i++) {
          const nm = String(uni[i].name || '').toUpperCase();
          const v = Number(ctx[i].dayNtlVlm || 0);
          addEx(nm, 'hl', v);
        }
        okCount++;
      }
    }
  } catch (e) {}

  const result = { map: map, okCount: okCount, ts: Date.now() };
  if (okCount > 0) cachePutChunkedV1831_(CACHE_KEY, result, 300);
  return result;
}

function fetchBitunixTickersV1831_() {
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
    // v18.33: на Coin-M (*USD) Bitunix baseVol = оборот в USD, а quoteVol = монеты!
    const qv = isUsd
      ? (Number(t.baseVol || 0) || (Number(t.quoteVol || 0) * last))
      : (Number(t.quoteVol || 0) || (Number(t.baseVol || 0) * last));
    let mkt = isTradfiSymV1831_(sym) ? 'TradFi' : 'Крипто';
    if (mkt === 'Крипто' && isUsdc) mkt = 'USDC-M';
    else if (mkt === 'Крипто' && isUsd) mkt = 'Coin-M';
    out.push({
      sym: sym,
      mkt: mkt,
      isUsdt: isUsdt,
      last: last,
      chgPct: chgPct,
      high: high,
      low: low,
      qv: Math.round(qv)
    });
  });
  return out;
}

function syncLiveListingsV1832_(ss, tickers) {
  try {
    if (!Array.isArray(tickers) || tickers.length < 400) return;
    // v18.33: быстрая проверка кэша, чтобы не дёргать PropertiesService каждую минуту если состав OPEN-пар не менялся
    const fp = tickers.map(t => t.sym).sort().join(',');
    const cache = CacheService.getScriptCache();
    const prevFpLen = cache.get('LIVE_OPEN_FPLEN_V1833');
    const prevFpHash = cache.get('LIVE_OPEN_FPHASH_V1833');
    const curHash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, fp));
    if (prevFpLen === String(tickers.length) && prevFpHash === curHash) return;
    cache.putAll({ LIVE_OPEN_FPLEN_V1833: String(tickers.length), LIVE_OPEN_FPHASH_V1833: curHash }, 600);
    const cSyms = [];
    const tSyms = [];
    tickers.forEach(t => {
      if (t.mkt === 'TradFi') tSyms.push(t.sym);
      else cSyms.push(t.sym);
    });
    processListingsAndDelistingsV164_(ss, { meta: { cryptoSyms: cSyms, tradfiSyms: tSyms } });
  } catch (e) {
    Logger.log('syncLiveListingsV1832_ err: ' + e);
  }
}

function ensureLiveMarketTabV1831_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_LIVE_MARKET_V1831);
  const needInit = (!sh) || forceStyle || (String(sh.getRange('G3').getValue() || '').indexOf('Реал. объём') < 0);
  if (!sh) sh = ss.insertSheet(TAB_LIVE_MARKET_V1831);

  if (needInit) {
    if (sh.getFilter()) sh.getFilter().remove();
    const maxC = Math.max(sh.getMaxColumns(), LIVE_COLS_V1831);
    sh.getRange(1, 1, 3, Math.min(maxC, LIVE_COLS_V1831)).breakApart();
    const hdr = [
      ['\uD83D\uDCE1 РЫНОК BITUNIX LIVE — ВСЕ ИНСТРУМЕНТЫ + РЕАЛЬНЫЙ ОБЪЁМ 24Ч (7 БИРЖ: Bitunix, OKX, Gate, Bitget, MEXC, KuCoin, Hyperliquid)', '', '', '', '', '', '', '', '', '', ''],
      ['Загрузка данных...', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Рынок', 'Цена (Live)', 'Изм. 24ч (%)', 'Макс 24ч', 'Мин 24ч', 'Реал. объём 24ч (7 бирж, $)', 'Объём 24ч Bitunix ($)', 'Доля Bitunix (%)', 'Биржи (Реальный объём 24ч)', 'График Bitunix']
    ];
    sh.getRange(1, 1, 3, LIVE_COLS_V1831).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(1, 1, 1, LIVE_COLS_V1831).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, LIVE_COLS_V1831).merge().setBackground('#DCFCE7').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, LIVE_COLS_V1831).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const widths = [132, 76, 108, 92, 104, 104, 152, 140, 100, 340, 260];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 26);
    sh.setRowHeight(3, 30);
    sh.setFrozenRows(3);
    try {
      const curMaxC = sh.getMaxColumns();
      if (curMaxC > LIVE_COLS_V1831) sh.deleteColumns(LIVE_COLS_V1831 + 1, curMaxC - LIVE_COLS_V1831);
    } catch (e) {}
  }
  return { sh: sh, didInit: needInit };
}

function refreshLiveMarketMenuV1831() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.toast('Загружаю все пары Bitunix + реальный объём 6 бирж...', '\uD83D\uDCE1 Обновление Live', 6);
  const res = refreshLiveMarketV1831_(ss, true, true);
  ss.toast('Обновлено ' + res.count + ' пар за ' + res.sec + ' сек (внешних бирж: ' + res.extOk + '/6).', '✅ РЫНОК LIVE готов', 6);
}

function refreshLiveMarketV1831_(ss, forceStyle, forceExt) {
  const t0 = Date.now();
  const tickers = fetchBitunixTickersV1831_();
  const ext = fetchExternalVolsV1831_(Boolean(forceExt));
  const extMap = ext.map || {};
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');

  const exLabels = [
    ['okx', 'OKX'], ['bg', 'Bitget'], ['gate', 'Gate'],
    ['hl', 'HL'], ['mexc', 'MEXC'], ['kc', 'KuCoin']
  ];

  let totalRealMarket = 0;
  let totalBitunix = 0;
  const rowsObj = tickers.map(t => {
    const base = stripMultBaseV1831_(normBaseV1831_(t.sym));
    // Внешний USDT-объём 6 бирж привязываем к USDT-парам, чтобы не задваивать BTC/ETH в USDC-M и Coin-M
    const em = (t.isUsdt && t.mkt === 'Крипто' && extMap[base]) ? extMap[base] : {};
    const parts = [];
    let extSum = 0;
    exLabels.forEach(p => {
      const v = Number(em[p[0]] || 0);
      if (v > 0) {
        extSum += v;
        parts.push({ name: p[1], v: v });
      }
    });
    if (t.qv > 0) parts.push({ name: 'Bitunix', v: t.qv });
    parts.sort((a, b) => b.v - a.v);
    const totalReal = t.qv + extSum;
    const sharePct = totalReal > 0 ? (t.qv / totalReal) * 100 : 0;
    const exStr = parts.length ? parts.map(p => p.name + ' ' + fmtVolMBV1818_(p.v)).join(' · ') : '—';
    totalRealMarket += totalReal;
    totalBitunix += t.qv;
    return {
      totalReal: totalReal,
      row: [
        t.sym,
        t.mkt,
        t.last,
        Number(t.chgPct.toFixed(2)),
        t.high,
        t.low,
        totalReal,
        t.qv,
        Number(sharePct.toFixed(1)),
        exStr,
        'https://www.bitunix.com/contract-trade/' + t.sym
      ]
    };
  });

  rowsObj.sort((a, b) => b.totalReal - a.totalReal);
  const vals = rowsObj.map(x => x.row);

  const initInfo = ensureLiveMarketTabV1831_(ss, Boolean(forceStyle));
  const sh = initInfo.sh;
  const statusLine = 'Активно (OPEN): ' + vals.length +
    ' | Реальный объём 24ч (7 бирж): ' + fmtVolMBV1818_(totalRealMarket) +
    ' | Bitunix: ' + fmtVolMBV1818_(totalBitunix) +
    ' | Внеш. биржи (кэш 5м): ' + ext.okCount + '/6 | Обновлено: ' + nowStr;
  sh.getRange('A2').setValue(statusLine);

  if (vals.length) {
    const needRows = vals.length + 3;
    if (sh.getMaxRows() < needRows) sh.insertRowsAfter(sh.getMaxRows(), needRows - sh.getMaxRows());
    sh.getRange(4, 1, vals.length, LIVE_COLS_V1831).setValues(vals);

    const prevLast = sh.getLastRow();
    if (prevLast > needRows) {
      sh.getRange(needRows + 1, 1, prevLast - needRows, LIVE_COLS_V1831).clearContent();
    }
    try {
      const curMaxR = sh.getMaxRows();
      if (curMaxR > needRows) sh.deleteRows(needRows + 1, curMaxR - needRows);
    } catch (de) {}

    if (initInfo.didInit || forceStyle) {
      const dataRng = sh.getRange(4, 1, vals.length, LIVE_COLS_V1831);
      dataRng.setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle');
      sh.getRange(4, 1, vals.length, 1).setFontWeight('bold').setHorizontalAlignment('left');
      sh.getRange(4, 2, vals.length, 1).setHorizontalAlignment('center');
      sh.getRange(4, 3, vals.length, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 4, vals.length, 1).setNumberFormat('+0.00"%";-0.00"%";0.00"%"').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 5, vals.length, 2).setNumberFormat('General').setHorizontalAlignment('right');
      sh.getRange(4, 7, vals.length, 2).setNumberFormat('$#,##0').setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(4, 9, vals.length, 1).setNumberFormat('0.0"%"').setHorizontalAlignment('center');
      sh.getRange(4, 10, vals.length, 1).setFontSize(8.5).setHorizontalAlignment('left');
      sh.getRange(4, 11, vals.length, 1).setFontSize(8.5).setHorizontalAlignment('left');

      const rules = [
        SpreadsheetApp.newConditionalFormatRule()
          .whenNumberGreaterThan(0).setBackground('#DCFCE7').setFontColor('#166534')
          .setRanges([sh.getRange('D4:D1200')]).build(),
        SpreadsheetApp.newConditionalFormatRule()
          .whenNumberLessThan(0).setBackground('#FEE2E2').setFontColor('#991B1B')
          .setRanges([sh.getRange('D4:D1200')]).build()
      ];
      sh.setConditionalFormatRules(rules);
      try {
        if (!sh.getFilter()) sh.getRange(3, 1, vals.length + 1, LIVE_COLS_V1831).createFilter();
      } catch (fe) {}
    }
  }

  if (PropertiesService.getScriptProperties().getProperty('CHECKLIST_ONLY_MODE_V1836') !== '1') syncLiveListingsV1832_(ss, tickers);
  return { count: vals.length, extOk: ext.okCount, sec: ((Date.now() - t0) / 1000).toFixed(1) };
}

function ensureHistory30dTabV1831_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_HISTORY_30D_V1831);
  const needInit = (!sh) || forceStyle || (String(sh.getRange('A2').getValue() || '').indexOf('Тикер') < 0);
  if (!sh) sh = ss.insertSheet(TAB_HISTORY_30D_V1831);

  if (needInit) {
    const prevSym = sh ? (String(sh.getRange('B2').getValue() || '').trim() || 'BTCUSDT') : 'BTCUSDT';
    const prevTf = sh ? (String(sh.getRange('D2').getValue() || '').trim() || '1h') : '1h';
    const prevDays = sh ? (Number(sh.getRange('F2').getValue()) || 30) : 30;
    const prevLive = sh ? (String(sh.getRange('H2').getValue() || '').trim() || 'ДА') : 'ДА';

    sh.getRange(1, 1, 4, HIST30D_COLS_V1831).breakApart();
    const hdr = [
      ['\uD83D\uDCCA ИСТОРИЯ 30+ ДНЕЙ НА ЛЮБОМ ТАЙМФРЕЙМЕ + РЕАЛЬНЫЙ ОБЪЁМ (Bitunix + OKX + Gate) + LIVE-ОБНОВЛЕНИЕ', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер:', prevSym, 'ТФ:', prevTf, 'Дней:', prevDays, 'Live 1м:', prevLive, 'Меняй жёлтые ячейки (B2 / D2 / F2) — данные подгрузятся автоматически!', '', '', '', ''],
      ['Свежие свечи сверху (строка 5 = текущая/последняя). Объём в USDT (для ТФ ≥15m — точная сумма Bitunix+OKX+Gate; для 1m/5m — чистый Bitunix без домыслов).', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Дата и время', 'Open', 'High', 'Low', 'Close', 'Изм. свечи (%)', 'Реал. объём ($)', 'Объём Bitunix ($)', 'Объём OKX+Gate ($)', 'Vol Ratio (×ср.20)', 'Δ Дельта свечи ($)', 'CVD (Накоп. дельта, $)', 'ATR(14) (%)']
    ];
    sh.getRange(1, 1, 4, HIST30D_COLS_V1831).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, HIST30D_COLS_V1831).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(2, 2).setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(2, 3).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(2, 4).setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(2, 5).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(2, 6).setBackground('#FEF08A').setFontColor('#0F172A').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(2, 7).setBackground('#1E293B').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(2, 8).setBackground('#DCFCE7').setFontColor('#166534').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(2, 9, 1, 5).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9);

    sh.getRange(3, 1, 1, HIST30D_COLS_V1831).merge().setBackground('#F8FAFC').setFontColor('#475569').setFontStyle('italic').setFontSize(9);
    sh.getRange(4, 1, 1, HIST30D_COLS_V1831).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const tfRule = SpreadsheetApp.newDataValidation().requireValueInList(['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d'], true).setAllowInvalid(false).build();
    const daysRule = SpreadsheetApp.newDataValidation().requireValueInList(['7', '14', '30', '60', '90'], true).setAllowInvalid(true).build();
    const ynRule = SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(false).build();
    sh.getRange('D2').setDataValidation(tfRule);
    sh.getRange('F2').setDataValidation(daysRule);
    sh.getRange('H2').setDataValidation(ynRule);

    const liveSh = ss.getSheetByName(TAB_LIVE_MARKET_V1831);
    if (liveSh) {
      const symRule = SpreadsheetApp.newDataValidation().requireValueInRange(liveSh.getRange('A4:A1000'), true).setAllowInvalid(true).build();
      sh.getRange('B2').setDataValidation(symRule);
    }

    const widths = [142, 92, 92, 92, 92, 96, 134, 130, 134, 102, 130, 146, 86];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 30);
    sh.setRowHeight(3, 22);
    sh.setRowHeight(4, 28);
    sh.setFrozenRows(4);

    // v18.33: убираем тяжёлые условные форматы на 45 000 строк — именно они тормозили браузер!
    sh.setConditionalFormatRules([]);
    try {
      const curMaxC = sh.getMaxColumns();
      if (curMaxC > HIST30D_COLS_V1831) sh.deleteColumns(HIST30D_COLS_V1831 + 1, curMaxC - HIST30D_COLS_V1831);
    } catch (e) {}
  }
  return sh;
}

function fetchBitunixKlinesHistoryV1831_(sym, tf, totalBars) {
  const cfg = TF_CONFIG_V1831[tf] || TF_CONFIG_V1831['1h'];
  const tfMs = cfg.min * 60000;
  const limit = 200;
  const pages = Math.min(60, Math.ceil(totalBars / limit));
  const nowMs = Date.now();
  const baseUrl = 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=' + encodeURIComponent(tf) + '&limit=' + limit;
  const isUsdCoinM = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));

  const reqUrls = [baseUrl];
  const curBarOpen = Math.floor(nowMs / tfMs) * tfMs;
  for (let p = 1; p < pages; p++) {
    const endT = curBarOpen - (p * limit * tfMs) + tfMs;
    if (endT <= 0) break;
    reqUrls.push(baseUrl + '&endTime=' + endT);
  }

  const byTs = {};
  const batchSize = 15;
  for (let i = 0; i < reqUrls.length; i += batchSize) {
    const sliceUrls = reqUrls.slice(i, i + batchSize);
    const slice = sliceUrls.map(u => ({ url: u, method: 'get', muteHttpExceptions: true }));
    let resps = [];
    try {
      resps = UrlFetchApp.fetchAll(slice);
    } catch (e) {
      Logger.log('Bitunix kline batch err: ' + e);
      continue;
    }
    const retryUrls = [];
    resps.forEach((r, idx) => {
      if (!r || r.getResponseCode() !== 200) {
        if (r && (r.getResponseCode() === 429 || r.getResponseCode() >= 500)) retryUrls.push(sliceUrls[idx]);
        return;
      }
      try {
        const j = JSON.parse(r.getContentText());
        const arr = Array.isArray(j.data) ? j.data : [];
        arr.forEach(k => {
          const ts = Number(k.time || 0);
          if (!ts) return;
          const o = Number(k.open || 0);
          const c = Number(k.close || 0);
          const h = Math.max(Number(k.high || 0), o, c);
          const l = Math.min(Number(k.low || 0), o, c);
          const qv = isUsdCoinM
            ? (Number(k.baseVol || 0) || (Number(k.quoteVol || 0) * c))
            : (Number(k.quoteVol || 0) || (Number(k.baseVol || 0) * c));
          byTs[ts] = { ts: ts, o: o, h: h, l: l, c: c, bv: Math.round(qv) };
        });
      } catch (pe) {}
    });
    if (retryUrls.length) {
      Utilities.sleep(300);
      try {
        const r2 = UrlFetchApp.fetchAll(retryUrls.map(u => ({ url: u, method: 'get', muteHttpExceptions: true })));
        r2.forEach(r => {
          if (!r || r.getResponseCode() !== 200) return;
          try {
            const j = JSON.parse(r.getContentText());
            (Array.isArray(j.data) ? j.data : []).forEach(k => {
              const ts = Number(k.time || 0);
              if (!ts) return;
              const o = Number(k.open || 0), c = Number(k.close || 0);
              const h = Math.max(Number(k.high || 0), o, c), l = Math.min(Number(k.low || 0), o, c);
              const qv = isUsdCoinM
                ? (Number(k.baseVol || 0) || (Number(k.quoteVol || 0) * c))
                : (Number(k.quoteVol || 0) || (Number(k.baseVol || 0) * c));
              byTs[ts] = { ts: ts, o: o, h: h, l: l, c: c, bv: Math.round(qv) };
            });
          } catch (pe) {}
        });
      } catch (re) {}
    }
    if (i + batchSize < reqUrls.length) Utilities.sleep(120);
  }

  const list = Object.keys(byTs).map(k => byTs[k]).sort((a, b) => a.ts - b.ts);
  const trimmed = list.length > totalBars ? list.slice(-totalBars) : list;
  return appendLiveFormingBarV1834_(sym, tf, trimmed);
}

function appendLiveFormingBarV1834_(sym, tf, bars) {
  try {
    if (!bars || !bars.length) return bars;
    const cfg = TF_CONFIG_V1831[tf];
    if (!cfg) return bars;
    const tfMin = cfg.min;
    const tfMs = tfMin * 60000;
    const curBarOpen = Math.floor(Date.now() / tfMs) * tfMs;
    const lastClosed = bars[bars.length - 1];
    if (lastClosed.ts >= curBarOpen) return bars;

    const isUsdCoinM = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));
    const reqs = [
      { url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + encodeURIComponent(sym), method: 'get', muteHttpExceptions: true }
    ];
    let subTf = null;
    if (tfMin >= 5 && tfMin <= 120) {
      subTf = '1m';
      reqs.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=1m&limit=' + Math.min(200, tfMin + 2), method: 'get', muteHttpExceptions: true });
    } else if (tfMin > 120) {
      subTf = '5m';
      reqs.push({ url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=5m&limit=' + Math.min(200, Math.ceil(tfMin / 5) + 2), method: 'get', muteHttpExceptions: true });
    }
    const resps = UrlFetchApp.fetchAll(reqs);
    let liveLast = 0;
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const tj = JSON.parse(resps[0].getContentText());
      const t0 = (Array.isArray(tj.data) && tj.data.length) ? tj.data[0] : null;
      if (t0) liveLast = Number(t0.lastPrice || t0.last || t0.markPrice || 0);
    }
    const subBars = [];
    if (subTf && resps[1] && resps[1].getResponseCode() === 200) {
      const kj = JSON.parse(resps[1].getContentText());
      (Array.isArray(kj.data) ? kj.data : []).forEach(k => {
        const ts = Number(k.time || 0);
        if (ts < curBarOpen) return;
        const o = Number(k.open || 0), c = Number(k.close || 0);
        const h = Math.max(Number(k.high || 0), o, c), l = Math.min(Number(k.low || 0), o, c);
        const qv = isUsdCoinM
          ? (Number(k.baseVol || 0) || (Number(k.quoteVol || 0) * c))
          : (Number(k.quoteVol || 0) || (Number(k.baseVol || 0) * c));
        subBars.push({ ts: ts, o: o, h: h, l: l, c: c, bv: Math.round(qv) });
      });
      subBars.sort((a, b) => a.ts - b.ts);
    }
    if (!subBars.length && !(liveLast > 0)) return bars;
    const o = subBars.length ? subBars[0].o : lastClosed.c;
    const c = (liveLast > 0) ? liveLast : subBars[subBars.length - 1].c;
    let h = Math.max(o, c);
    let l = Math.min(o, c);
    let bv = 0;
    subBars.forEach(sb => {
      if (sb.h > h) h = sb.h;
      if (sb.l < l) l = sb.l;
      bv += sb.bv;
    });
    bars.push({ ts: curBarOpen, o: o, h: h, l: l, c: c, bv: bv, isLive: true });
  } catch (e) {
    Logger.log('appendLiveFormingBarV1834_ err: ' + e);
  }
  return bars;
}

function fetchOkxGateVolMapV1831_(sym, tf, startMs, endMs) {
  const cfg = TF_CONFIG_V1831[tf];
  if (!cfg || cfg.min < 15) return { map: {}, sources: [] };
  const base = stripMultBaseV1831_(normBaseV1831_(sym));
  if (!base || isTradfiSymV1831_(sym)) return { map: {}, sources: [] };

  const tfMs = cfg.min * 60000;
  const totalBars = Math.ceil((endMs - startMs) / tfMs) + 5;
  const volMap = {};
  let hasOkx = false, hasGate = false;

  const okxId = base + '-USDT-SWAP';
  const okxUrls = ['https://www.okx.com/api/v5/market/candles?instId=' + encodeURIComponent(okxId) + '&bar=' + cfg.okx + '&limit=100'];
  const okxPages = Math.min(30, Math.ceil(totalBars / 100));
  for (let p = 1; p < okxPages; p++) {
    const afterTs = endMs - (p * 100 * tfMs) + tfMs;
    if (afterTs < startMs - tfMs) break;
    okxUrls.push('https://www.okx.com/api/v5/market/history-candles?instId=' + encodeURIComponent(okxId) + '&bar=' + cfg.okx + '&limit=100&after=' + afterTs);
  }

  const gateContract = base + '_USDT';
  const gateUrls = [];
  const gatePages = Math.min(18, Math.ceil(totalBars / 200));
  for (let p = 0; p < gatePages; p++) {
    const toSec = Math.floor((endMs - (p * 200 * tfMs)) / 1000) + Math.floor(tfMs / 1000);
    const fromSec = Math.max(Math.floor(startMs / 1000) - 60, toSec - Math.floor((200 * tfMs) / 1000));
    if (toSec < Math.floor(startMs / 1000)) break;
    gateUrls.push('https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract=' + encodeURIComponent(gateContract) + '&interval=' + cfg.gate + '&from=' + fromSec + '&to=' + toSec);
  }

  const tagged = [];
  okxUrls.forEach(u => tagged.push({ ex: 'okx', req: { url: u, method: 'get', muteHttpExceptions: true } }));
  gateUrls.forEach(u => tagged.push({ ex: 'gate', req: { url: u, method: 'get', muteHttpExceptions: true } }));

  const seenOkx = {}, seenGate = {};
  for (let i = 0; i < tagged.length; i += 12) {
    const chunk = tagged.slice(i, i + 12);
    let resps = [];
    try {
      resps = UrlFetchApp.fetchAll(chunk.map(x => x.req));
    } catch (e) { continue; }
    for (let j = 0; j < resps.length; j++) {
      const r = resps[j];
      if (!r || r.getResponseCode() !== 200) continue;
      const ex = chunk[j].ex;
      try {
        const parsed = JSON.parse(r.getContentText());
        if (ex === 'okx' && parsed && Array.isArray(parsed.data)) {
          parsed.data.forEach(row => {
            const ts = Math.floor(Number(row[0] || 0) / tfMs) * tfMs;
            if (!ts || seenOkx[ts]) return;
            seenOkx[ts] = 1;
            const c = Number(row[4] || 0);
            const vUsd = Number(row[7] || 0) || (Number(row[6] || 0) * c);
            if (vUsd > 0) {
              volMap[ts] = (volMap[ts] || 0) + Math.round(vUsd);
              hasOkx = true;
            }
          });
        } else if (ex === 'gate' && Array.isArray(parsed)) {
          parsed.forEach(row => {
            const ts = Math.floor((Number(row.t || 0) * 1000) / tfMs) * tfMs;
            if (!ts || seenGate[ts]) return;
            seenGate[ts] = 1;
            const vUsd = Number(row.sum || 0);
            if (vUsd > 0) {
              volMap[ts] = (volMap[ts] || 0) + Math.round(vUsd);
              hasGate = true;
            }
          });
        }
      } catch (pe) {}
    }
    if (i + 12 < tagged.length) Utilities.sleep(100);
  }

  const sources = [];
  if (hasOkx) sources.push('OKX');
  if (hasGate) sources.push('Gate');
  return { map: volMap, sources: sources };
}

function computeHistoryRowsV1831_(klines, extVolMap, tz, tfMin) {
  const tfMs = tfMin * 60000;
  const out = [];
  const volWin = [];
  const trWin = [];
  let volSum = 0;
  let trSum = 0;
  let cvd = 0;
  let prevClose = 0;

  for (let i = 0; i < klines.length; i++) {
    const k = klines[i];
    const alignedTs = Math.floor(k.ts / tfMs) * tfMs;
    const extV = extVolMap ? Number(extVolMap[alignedTs] || 0) : 0;
    // v18.33: строго реальный объём без фиктивных множителей!
    const realV = k.bv + extV;

    const chgPct = k.o > 0 ? ((k.c - k.o) / k.o) * 100 : 0;
    const avgVol20 = volWin.length ? (volSum / volWin.length) : realV;
    const volRatio = avgVol20 > 0 ? (realV / avgVol20) : 1;

    volWin.push(realV);
    volSum += realV;
    if (volWin.length > 20) volSum -= volWin.shift();

    const rng = k.h - k.l;
    const dirFactor = rng > 0 ? Math.max(-1, Math.min(1, (k.c - k.o) / rng)) : (k.c >= k.o ? 1 : -1);
    const delta = Math.round(realV * dirFactor);
    cvd += delta;

    const tr = prevClose > 0
      ? Math.max(k.h - k.l, Math.abs(k.h - prevClose), Math.abs(k.l - prevClose))
      : (k.h - k.l);
    trWin.push(tr);
    trSum += tr;
    if (trWin.length > 14) trSum -= trWin.shift();
    const atrPct = k.c > 0 ? ((trSum / trWin.length) / k.c) * 100 : 0;
    prevClose = k.c;

    const dtStr = Utilities.formatDate(new Date(k.ts), tz, 'yyyy-MM-dd HH:mm') + (k.isLive ? ' (LIVE)' : '');
    out.push([
      dtStr,
      k.o,
      k.h,
      k.l,
      k.c,
      Number(chgPct.toFixed(2)),
      realV,
      k.bv,
      extV,
      Number(volRatio.toFixed(2)),
      delta,
      Math.round(cvd),
      Number(atrPct.toFixed(2))
    ]);
  }
  return out.reverse();
}

function loadHistory30dMenuV1831() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  loadHistory30dV1831_(ss, false);
}

function loadHistory30dV1831_(ss, silent) {
  const t0 = Date.now();
  const sh = ensureHistory30dTabV1831_(ss, false);
  const sym = (String(sh.getRange('B2').getValue() || '').trim().toUpperCase()) || 'BTCUSDT';
  const rawTf = String(sh.getRange('D2').getValue() || '').trim().toLowerCase();
  const tf = TF_CONFIG_V1831[rawTf] ? rawTf : '1h';
  const days = Math.max(1, Math.min(90, Math.round(Number(sh.getRange('F2').getValue()) || 30)));
  const tfMin = TF_CONFIG_V1831[tf].min;
  // v18.33: лимит 10 000 свечей (на 5m = полные 30д = 8640, на 1m = ~7д) — таблица летает без тормозов Chrome
  const maxBarsCap = (tfMin === 1) ? 10000 : 9500;
  const totalBars = Math.min(maxBarsCap, Math.ceil((days * 1440) / tfMin) + 2);
  const reqSig = sym + '|' + tf + '|' + days;

  const props = PropertiesService.getScriptProperties();
  props.setProperty('HIST30D_LOADED_SIG_V1832', 'LOADING|' + reqSig);

  if (!silent) {
    ss.toast('Загружаю ' + sym + ' (' + tf + ', ' + days + 'д ≈ ' + totalBars + ' свечей)...', '\uD83D\uDCCA Загрузка', 6);
  }
  sh.getRange('I2').setValue('⏳ Загружаю ' + sym + ' (' + tf + ', ' + days + 'д)...');

  const klines = fetchBitunixKlinesHistoryV1831_(sym, tf, totalBars);
  if (!klines.length) {
    sh.getRange('I2').setValue('❌ Нет данных Bitunix для ' + sym + ' (' + tf + '). Проверь тикер в B2.');
    return 0;
  }

  let extVolMap = null;
  let volSrcLabel = 'Bitunix (точный, без домыслов; для 3 бирж — ТФ ≥15m)';
  if (tfMin >= 15) {
    const extRes = fetchOkxGateVolMapV1831_(sym, tf, klines[0].ts, klines[klines.length - 1].ts);
    extVolMap = extRes.map;
    volSrcLabel = 'Bitunix' + (extRes.sources.length ? (' + ' + extRes.sources.join(' + ')) : ' (только Bitunix)');
  }

  // v18.33: защита от перемешивания — перепроверяем B2/D2/F2 прямо перед записью!
  const chkSym = (String(sh.getRange('B2').getValue() || '').trim().toUpperCase()) || 'BTCUSDT';
  const chkTfRaw = String(sh.getRange('D2').getValue() || '').trim().toLowerCase();
  const chkTf = TF_CONFIG_V1831[chkTfRaw] ? chkTfRaw : '1h';
  const chkDays = Math.max(1, Math.min(90, Math.round(Number(sh.getRange('F2').getValue()) || 30)));
  if ((chkSym + '|' + chkTf + '|' + chkDays) !== reqSig) {
    return 0;
  }

  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const rows = computeHistoryRowsV1831_(klines, extVolMap, tz, tfMin);

  // Убираем старые тяжёлые условные форматы на 45К строк (если остались от v18.31/v18.32)
  try {
    if (sh.getConditionalFormatRules().length) sh.setConditionalFormatRules([]);
  } catch (cfe) {}

  const needRows = rows.length + 4;
  if (sh.getMaxRows() < needRows) sh.insertRowsAfter(sh.getMaxRows(), needRows - sh.getMaxRows());
  const prevLast = sh.getLastRow();
  sh.getRange(5, 1, rows.length, HIST30D_COLS_V1831).setValues(rows);
  if (prevLast > needRows) {
    sh.getRange(needRows + 1, 1, prevLast - needRows, HIST30D_COLS_V1831).clearContent();
  }
  try {
    const curMaxR = sh.getMaxRows();
    if (curMaxR > needRows + 10) sh.deleteRows(needRows + 11, curMaxR - (needRows + 10));
  } catch (de) {}

  // Форматируем только если нужно (ускоряет смену тикера в 3–4 раза)
  const fmtRowsDone = Number(props.getProperty('HIST30D_FMT_ROWS_V1833') || 0);
  if (fmtRowsDone < rows.length) {
    sh.getRange(5, 1, rows.length, 1).setNumberFormat('@').setHorizontalAlignment('center');
    sh.getRange(5, 2, rows.length, 4).setNumberFormat('General').setHorizontalAlignment('right');
    sh.getRange(5, 6, rows.length, 1).setNumberFormat('+0.00"%";-0.00"%";0.00"%"').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(5, 7, rows.length, 3).setNumberFormat('$#,##0').setHorizontalAlignment('right');
    sh.getRange(5, 7, rows.length, 1).setFontWeight('bold');
    sh.getRange(5, 10, rows.length, 1).setNumberFormat('0.00"x"').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(5, 11, rows.length, 2).setNumberFormat('+$#,##0;-$#,##0;$0').setHorizontalAlignment('right');
    sh.getRange(5, 13, rows.length, 1).setNumberFormat('0.00"%"').setHorizontalAlignment('center');
    props.setProperty('HIST30D_FMT_ROWS_V1833', String(rows.length));
  }

  props.setProperty('HIST30D_LOADED_SIG_V1832', reqSig);

  const nowStr = Utilities.formatDate(new Date(), tz, 'HH:mm:ss');
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  sh.getRange('I2').setValue(
    '✅ ' + sym + ' · ' + tf + ' · ' + rows.length + ' свечей (' + days + 'д) | Объём: ' + volSrcLabel + ' | Загр. ' + sec + 'с · ' + nowStr
  );
  if (!silent) {
    ss.toast('Загружено ' + rows.length + ' свечей ' + sym + ' (' + tf + ') за ' + sec + ' сек.', '✅ ДАННЫЕ 30Д готовы', 5);
  }
  return rows.length;
}

function updateHistory30dIncrementalV1831_(ss) {
  const sh = ss.getSheetByName(TAB_HISTORY_30D_V1831);
  if (!sh || sh.getLastRow() < 5) return;
  const liveFlag = String(sh.getRange('H2').getValue() || '').trim().toUpperCase();
  if (liveFlag !== 'ДА' && liveFlag !== 'YES' && liveFlag !== 'TRUE') return;

  const sym = String(sh.getRange('B2').getValue() || '').trim().toUpperCase();
  const tf = String(sh.getRange('D2').getValue() || '').trim().toLowerCase();
  const days = Math.max(1, Math.min(90, Math.round(Number(sh.getRange('F2').getValue()) || 30)));
  if (!sym || !TF_CONFIG_V1831[tf]) return;

  // Защита от смешивания разных монет/ТФ
  const curSig = sym + '|' + tf + '|' + days;
  const loadedSig = PropertiesService.getScriptProperties().getProperty('HIST30D_LOADED_SIG_V1832') || '';
  const curI2Check = String(sh.getRange('I2').getValue() || '');
  if (curSig !== loadedSig || curI2Check.indexOf('✅ ' + sym + ' · ' + tf + ' ·') < 0) {
    loadHistory30dV1831_(ss, true);
    return;
  }

  const tfMin = TF_CONFIG_V1831[tf].min;
  const tfMs = tfMin * 60000;
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const isUsdCoinM = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));

  const reqs = [
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym) + '&interval=' + encodeURIComponent(tf) + '&limit=5', method: 'get', muteHttpExceptions: true }
  ];
  const base = stripMultBaseV1831_(normBaseV1831_(sym));
  const useExt = (tfMin >= 15 && base && !isTradfiSymV1831_(sym));
  if (useExt) {
    reqs.push({ url: 'https://www.okx.com/api/v5/market/candles?instId=' + encodeURIComponent(base + '-USDT-SWAP') + '&bar=' + TF_CONFIG_V1831[tf].okx + '&limit=5', method: 'get', muteHttpExceptions: true });
    reqs.push({ url: 'https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract=' + encodeURIComponent(base + '_USDT') + '&interval=' + TF_CONFIG_V1831[tf].gate + '&limit=5', method: 'get', muteHttpExceptions: true });
  }

  let resps = [];
  try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { return; }
  if (!resps[0] || resps[0].getResponseCode() !== 200) return;

  let bBars = [];
  try {
    const j = JSON.parse(resps[0].getContentText());
    bBars = (Array.isArray(j.data) ? j.data : []).map(k => {
      const o = Number(k.open || 0);
      const c = Number(k.close || 0);
      const h = Math.max(Number(k.high || 0), o, c);
      const l = Math.min(Number(k.low || 0), o, c);
      const qv = isUsdCoinM
        ? (Number(k.baseVol || 0) || (Number(k.quoteVol || 0) * c))
        : (Number(k.quoteVol || 0) || (Number(k.baseVol || 0) * c));
      return {
        ts: Number(k.time || 0),
        o: o, h: h, l: l, c: c,
        bv: Math.round(qv)
      };
    }).filter(x => x.ts > 0).sort((a, b) => a.ts - b.ts);
  } catch (e) { return; }
  if (!bBars.length) return;
  bBars = appendLiveFormingBarV1834_(sym, tf, bBars);

  const extMap = {};
  if (useExt) {
    try {
      if (resps[1] && resps[1].getResponseCode() === 200) {
        const j = JSON.parse(resps[1].getContentText());
        (j.data || []).forEach(r => {
          const ts = Math.floor(Number(r[0] || 0) / tfMs) * tfMs;
          const v = Number(r[7] || 0) || (Number(r[6] || 0) * Number(r[4] || 0));
          if (ts && v > 0) extMap[ts] = (extMap[ts] || 0) + Math.round(v);
        });
      }
    } catch (e) {}
    try {
      if (resps[2] && resps[2].getResponseCode() === 200) {
        const arr = JSON.parse(resps[2].getContentText());
        if (Array.isArray(arr)) {
          arr.forEach(r => {
            const ts = Math.floor((Number(r.t || 0) * 1000) / tfMs) * tfMs;
            const v = Number(r.sum || 0);
            if (ts && v > 0) extMap[ts] = (extMap[ts] || 0) + Math.round(v);
          });
        }
      }
    } catch (e) {}
  }

  // Повторная проверка прямо перед записью — исключаем перемешивание при одновременной смене тикера
  const chkSym2 = String(sh.getRange('B2').getValue() || '').trim().toUpperCase();
  const chkTf2 = String(sh.getRange('D2').getValue() || '').trim().toLowerCase();
  const chkDays2 = Math.max(1, Math.min(90, Math.round(Number(sh.getRange('F2').getValue()) || 30)));
  if ((chkSym2 + '|' + chkTf2 + '|' + chkDays2) !== curSig) return;

  const readN = Math.min(25, sh.getLastRow() - 4);
  const topRows = sh.getRange(5, 1, readN, HIST30D_COLS_V1831).getValues();
  const topDtClean = String(topRows[0][0] || '').trim().replace(' (LIVE)', '');

  const baseVols = [];
  for (let i = 1; i < Math.min(21, topRows.length); i++) baseVols.push(Number(topRows[i][6]) || 0);
  const avgVol20 = baseVols.length ? (baseVols.reduce((a, b) => a + b, 0) / baseVols.length) : 1;
  const prevCvd = topRows.length > 1 ? (Number(topRows[1][11]) || 0) : 0;
  const prevAtrPct = topRows.length > 1 ? (Number(topRows[1][12]) || 0) : 0;

  const fmtDt = ts => Utilities.formatDate(new Date(ts), tz, 'yyyy-MM-dd HH:mm');
  const buildRow = (k, baseCvd) => {
    const alignedTs = Math.floor(k.ts / tfMs) * tfMs;
    const extV = useExt ? Number(extMap[alignedTs] || 0) : 0;
    const realV = k.bv + extV;
    const chgPct = k.o > 0 ? ((k.c - k.o) / k.o) * 100 : 0;
    const volRatio = avgVol20 > 0 ? (realV / avgVol20) : 1;
    const rng = k.h - k.l;
    const dirFactor = rng > 0 ? Math.max(-1, Math.min(1, (k.c - k.o) / rng)) : (k.c >= k.o ? 1 : -1);
    const delta = Math.round(realV * dirFactor);
    const barAtr = k.c > 0 ? ((rng / k.c) * 100) : prevAtrPct;
    const smoothAtr = prevAtrPct > 0 ? ((prevAtrPct * 13 + barAtr) / 14) : barAtr;
    return [
      fmtDt(k.ts) + (k.isLive ? ' (LIVE)' : ''),
      k.o, k.h, k.l, k.c,
      Number(chgPct.toFixed(2)),
      realV, k.bv, extV,
      Number(volRatio.toFixed(2)),
      delta,
      Math.round(baseCvd + delta),
      Number(smoothAtr.toFixed(2))
    ];
  };

  const barsToApply = bBars.filter(b => fmtDt(b.ts) >= topDtClean);
  if (!barsToApply.length) return;
  if (fmtDt(barsToApply[0].ts) === topDtClean) {
    const updatedRow5 = buildRow(barsToApply[0], prevCvd);
    sh.getRange(5, 1, 1, HIST30D_COLS_V1831).setValues([updatedRow5]);
    const extraBars = barsToApply.slice(1);
    if (extraBars.length) {
      sh.insertRowsBefore(5, extraBars.length);
      let runCvd = updatedRow5[11];
      const ins = [];
      extraBars.forEach(nb => {
        const r = buildRow(nb, runCvd);
        runCvd = r[11];
        ins.push(r);
      });
      sh.getRange(5, 1, ins.length, HIST30D_COLS_V1831).setValues(ins.reverse());
    }
  } else {
    sh.insertRowsBefore(5, barsToApply.length);
    let runCvd = Number(topRows[0][11]) || 0;
    const ins = [];
    barsToApply.forEach(nb => {
      const r = buildRow(nb, runCvd);
      runCvd = r[11];
      ins.push(r);
    });
    sh.getRange(5, 1, ins.length, HIST30D_COLS_V1831).setValues(ins.reverse());
  }

  const nowStr = Utilities.formatDate(new Date(), tz, 'HH:mm:ss');
  const curI2 = String(sh.getRange('I2').getValue() || '');
  const baseI2 = curI2.split(' · Live ')[0];
  sh.getRange('I2').setValue(baseI2 + ' · Live ' + nowStr);
}

function tickLiveMarket1mV1831() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3500)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    refreshLiveMarketV1831_(ss, false, false);
    updateHistory30dIncrementalV1831_(ss);
  } catch (e) {
    Logger.log('tickLiveMarket1mV1831 err: ' + e);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function onEditHistory30dV1831(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet();
    const name = sh.getName();
    const row = e.range.getRow();
    const col = e.range.getColumn();
    if (name === TAB_HISTORY_30D_V1831) {
      if (row === 2 && (col === 2 || col === 4 || col === 6)) {
        loadHistory30dV1831_(sh.getParent(), true);
      }
      return;
    }
    if (name === TAB_MANUAL_CHECK_V1835) {
      if (row >= MANUAL_FIRST_ROW_V1835 && row <= MANUAL_LAST_ROW_V1835 && col >= 1 && col <= 4) {
        handleManualCheckEditV1835_(sh, row);
      }
      return;
    }
  } catch (err) {
    Logger.log('onEditHistory30dV1831 err: ' + err);
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

function enableLiveMarket1mV1831() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  disableLiveMarket1mV1831(true);
  ScriptApp.newTrigger('tickLiveMarket1mV1831').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('onEditHistory30dV1831').forSpreadsheet(ss).onEdit().create();

  ss.toast('Включаю Live-рынок (1 мин) + загружаю 30Д историю BTCUSDT 1h...', '⚡ Запуск Live', 8);
  const res = refreshLiveMarketV1831_(ss, true, true);
  ensureHistory30dTabV1831_(ss, true);
  loadHistory30dV1831_(ss, true);
  ensureManualCheckTabV1835_(ss, false);
  try { ensureTabOrderV175_(ss); } catch (e) {}
  ss.toast(
    'Live-рынок (1 мин, ' + res.count + ' пар + 7 бирж) и авто-загрузка 30Д ВКЛЮЧЕНЫ! Расход квоты ~23%/день (бесплатно).',
    '✅ Live 1 мин ВКЛ',
    10
  );
}

function disableLiveMarket1mV1831(silent) {
  ScriptApp.getProjectTriggers().forEach(t => {
    const fn = t.getHandlerFunction();
    if (fn === 'tickLiveMarket1mV1831' || fn === 'onEditHistory30dV1831') {
      ScriptApp.deleteTrigger(t);
    }
  });
  if (!silent) {
    SpreadsheetApp.getUi().alert('Live-рынок (1 мин) и авто-загрузка 30Д остановлены. Авто-скан GitHub (15 мин) не затронут.');
  }
}


// ===================== ВКЛАДКА «🎯 ПРОВЕРКА ВХОДА» (v18.35 · СТРУКТУРА D1/4H/1H + BTC/SPY + ATR + FIB + 7 БИРЖ + AGG OI) =====================
const TAB_MANUAL_CHECK_V1835 = '\uD83C\uDFAF ПРОВЕРКА ВХОДА';
const MANUAL_COLS_V1835 = 16;
const MANUAL_FIRST_ROW_V1835 = 5;
const MANUAL_MAX_ROWS_V1835 = 30;
const MANUAL_LAST_ROW_V1835 = MANUAL_FIRST_ROW_V1835 + MANUAL_MAX_ROWS_V1835 - 1; // 34

function normalizeManualSymV1835_(raw) {
  let s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  s = s.replace(/[-/_]/g, '');
  if (s === 'XBT' || s === 'XBTUSDT') return 'BTCUSDT';
  if (s.endsWith('USDT') || s.endsWith('USDC') || (s.endsWith('USD') && s.length > 3)) return s;
  return s + 'USDT';
}

function fmtPriceSmartV1835_(p) {
  const n = Number(p);
  if (!isFinite(n) || n <= 0) return '—';
  if (n >= 1000) return n.toFixed(1);
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(3);
  if (n >= 0.01) return n.toFixed(5);
  return n.toFixed(7);
}

function ensureManualCheckTabV1835_(ss, forceStyle) {
  let sh = ss.getSheetByName(TAB_MANUAL_CHECK_V1835);
  const isNew = !sh;
  const needInit = isNew || forceStyle || (String(sh.getRange('E4').getValue() || '').indexOf('ВЕРДИКТ') < 0);
  if (!sh) sh = ss.insertSheet(TAB_MANUAL_CHECK_V1835);

  if (needInit) {
    const maxC = Math.max(sh.getMaxColumns(), MANUAL_COLS_V1835);
    sh.getRange(1, 1, 4, Math.min(maxC, MANUAL_COLS_V1835)).breakApart();
    const hdr = [
      ['\uD83C\uDFAF ПРОВЕРКА МОИХ ВХОДОВ v18.35 — СТРУКТУРА (D1 / 4H / 1H) + ПОВОДЫРЬ (BTC / SPY) + 4H FIB + 5D ATR + 7 БИРЖ + AGG OI', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Вбей тикер (A) и выбери LONG / SHORT (B) — проверка запустится автоматически за ~2 сек. ТФ входа (C) и Свой стоп % (D) опционально.', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Жёлтые ячейки (A–D) = ввод вручную | ✅ МОЖНО (1.0R / 0.5R) · ⚠️ ОСТОРОЖНО (0.5R) · ❌ НЕ ВХОДИТЬ (ВЕТО) | Лимиты риска берутся из ⚙️ НАСТРОЙКИ', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Тикер', 'Направление', 'ТФ входа', 'Свой стоп %', 'ВЕРДИКТ', 'Скор', 'Цена LIVE ($)', 'Лидер (BTC / SPY)', 'Структура (D1 / 4H / 1H)', 'Зона 4H Fib', 'ATR 5D (%)', 'RS 24h vs Лидер', 'Объём 24ч (7б) / 1ч', 'Agg OI + CVD (1H)', 'Плюсы / Вето + SL / TP', 'График Bitunix']
    ];
    sh.getRange(1, 1, 4, MANUAL_COLS_V1835).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(1, 1, 1, MANUAL_COLS_V1835).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1, 1, MANUAL_COLS_V1835).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9.5);
    sh.getRange(3, 1, 1, MANUAL_COLS_V1835).merge().setBackground('#F8FAFC').setFontColor('#475569').setFontStyle('italic').setFontSize(9);
    sh.getRange(4, 1, 1, 4).setBackground('#B45309').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(4, 5, 1, MANUAL_COLS_V1835 - 4).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    if (sh.getMaxRows() < MANUAL_LAST_ROW_V1835) {
      sh.insertRowsAfter(sh.getMaxRows(), MANUAL_LAST_ROW_V1835 - sh.getMaxRows());
    }
    const gridRng = sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, MANUAL_COLS_V1835);
    gridRng.setFontFamily('Arial').setFontSize(9.5).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

    sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, 4).setBackground('#FEF9C3').setFontWeight('bold');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, 1).setHorizontalAlignment('left');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 2, MANUAL_MAX_ROWS_V1835, 3).setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 4, MANUAL_MAX_ROWS_V1835, 1).setNumberFormat('0.00');

    sh.getRange(MANUAL_FIRST_ROW_V1835, 5, MANUAL_MAX_ROWS_V1835, 2).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 7, MANUAL_MAX_ROWS_V1835, 1).setNumberFormat('General').setFontWeight('bold').setHorizontalAlignment('right');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 8, MANUAL_MAX_ROWS_V1835, 2).setFontSize(9).setHorizontalAlignment('left');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 10, MANUAL_MAX_ROWS_V1835, 3).setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 13, MANUAL_MAX_ROWS_V1835, 2).setFontSize(9).setHorizontalAlignment('center');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 15, MANUAL_MAX_ROWS_V1835, 1).setFontSize(8.8).setHorizontalAlignment('left');
    sh.getRange(MANUAL_FIRST_ROW_V1835, 16, MANUAL_MAX_ROWS_V1835, 1).setHorizontalAlignment('center');

    const dirRule = SpreadsheetApp.newDataValidation().requireValueInList(['LONG', 'SHORT'], true).setAllowInvalid(false).build();
    const tfRule = SpreadsheetApp.newDataValidation().requireValueInList(['5m', '15m', '1h', '4h'], true).setAllowInvalid(false).build();
    sh.getRange(MANUAL_FIRST_ROW_V1835, 2, MANUAL_MAX_ROWS_V1835, 1).setDataValidation(dirRule);
    sh.getRange(MANUAL_FIRST_ROW_V1835, 3, MANUAL_MAX_ROWS_V1835, 1).setDataValidation(tfRule);

    const liveSh = ss.getSheetByName(TAB_LIVE_MARKET_V1831);
    if (liveSh) {
      const symRule = SpreadsheetApp.newDataValidation().requireValueInRange(liveSh.getRange('A4:A1000'), true).setAllowInvalid(true).build();
      sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, 1).setDataValidation(symRule);
    }

    const widths = [122, 92, 68, 86, 178, 82, 96, 172, 218, 114, 86, 102, 132, 168, 390, 118];
    for (let c = 0; c < widths.length; c++) sh.setColumnWidth(c + 1, widths[c]);
    sh.setRowHeight(1, 30);
    sh.setRowHeight(2, 28);
    sh.setRowHeight(3, 22);
    sh.setRowHeight(4, 30);
    sh.setRowHeights(MANUAL_FIRST_ROW_V1835, MANUAL_MAX_ROWS_V1835, 42);
    sh.setFrozenRows(4);

    try {
      const curMaxC = sh.getMaxColumns();
      if (curMaxC > MANUAL_COLS_V1835) sh.deleteColumns(MANUAL_COLS_V1835 + 1, curMaxC - MANUAL_COLS_V1835);
      const curMaxR = sh.getMaxRows();
      if (curMaxR > MANUAL_LAST_ROW_V1835) sh.deleteRows(MANUAL_LAST_ROW_V1835 + 1, curMaxR - MANUAL_LAST_ROW_V1835);
    } catch (ce) {}

    if (isNew) {
      sh.getRange(MANUAL_FIRST_ROW_V1835, 1, 2, 3).setValues([
        ['ETHUSDT', 'SHORT', '1h'],
        ['SOLUSDT', 'LONG', '1h']
      ]);
    }
  }
  return sh;
}

// ---------- Математические индикаторы v26.2 (без lookahead, только закрытые свечи) ----------
function parseBitunixKlineJsonV1835_(txt, sym) {
  const j = JSON.parse(txt);
  const arr = Array.isArray(j.data) ? j.data : [];
  const isUsdCoinM = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));
  return arr.map(k => {
    const o = Number(k.open || 0);
    const c = Number(k.close || 0);
    const h = Math.max(Number(k.high || 0), o, c);
    const l = Math.min(Number(k.low || 0), o, c);
    const bv = isUsdCoinM
      ? (Number(k.baseVol || 0) || (Number(k.quoteVol || 0) * c))
      : (Number(k.quoteVol || 0) || (Number(k.baseVol || 0) * c));
    return { ts: Number(k.time || 0), o: o, h: h, l: l, c: c, bv: Math.round(bv) };
  }).filter(x => x.ts > 0 && x.c > 0).sort((a, b) => a.ts - b.ts);
}

function dropFormingBarV1835_(bars, tfMin) {
  if (!bars || !bars.length) return [];
  const nowMs = Date.now();
  let curOpenMs;
  if (tfMin >= 1440) {
    const d = new Date(nowMs);
    curOpenMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  } else {
    const tfMs = tfMin * 60000;
    curOpenMs = Math.floor(nowMs / tfMs) * tfMs;
  }
  const out = bars.slice();
  while (out.length && out[out.length - 1].ts >= curOpenMs) out.pop();
  return out;
}

function calcEmaSeriesV1835_(vals, period) {
  const out = [];
  if (!vals || !vals.length) return out;
  const k = 2 / (period + 1);
  let ema = vals[0];
  out.push(ema);
  for (let i = 1; i < vals.length; i++) {
    ema = vals[i] * k + ema * (1 - k);
    out.push(ema);
  }
  return out;
}

function calcAtr14V1835_(bars) {
  if (!bars || bars.length < 2) return 0;
  const n = Math.min(14, bars.length - 1);
  let sum = 0;
  for (let i = bars.length - n; i < bars.length; i++) {
    const b = bars[i];
    const pc = bars[i - 1].c;
    const tr = Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    sum += tr;
  }
  return sum / n;
}

function calcD1EmaStateV1835_(d1Closed) {
  if (!d1Closed || d1Closed.length < 22) {
    return { state: 'FLAT', dnDays: 0, upDays: 0 };
  }
  const closes = d1Closed.map(b => b.c);
  const e10 = calcEmaSeriesV1835_(closes, 10);
  const e21 = calcEmaSeriesV1835_(closes, 21);
  const last = closes.length - 1;
  const isUp = (e10[last] > e21[last]) && (closes[last] > e21[last]);
  const isDn = (e10[last] < e21[last]) && (closes[last] < e21[last]);
  let dnDays = 0;
  for (let i = last; i >= 0; i--) {
    if (e10[i] < e21[i] && closes[i] < e21[i]) dnDays++;
    else break;
  }
  let upDays = 0;
  for (let i = last; i >= 0; i--) {
    if (e10[i] > e21[i] && closes[i] > e21[i]) upDays++;
    else break;
  }
  return { state: isUp ? 'UP' : (isDn ? 'DN' : 'FLAT'), dnDays: dnDays, upDays: upDays };
}

function calc1hEmaTrendV1835_(h1Closed) {
  if (!h1Closed || h1Closed.length < 52) return 'FLAT';
  const closes = h1Closed.map(b => b.c);
  const e20 = calcEmaSeriesV1835_(closes, 20);
  const e50 = calcEmaSeriesV1835_(closes, 50);
  const last = closes.length - 1;
  if (e20[last] > e50[last] && closes[last] > e50[last]) return 'UP';
  if (e20[last] < e50[last] && closes[last] < e50[last]) return 'DN';
  return 'FLAT';
}

function calcLuxSwingBiasV1835_(bars, size) {
  if (!bars || bars.length < size + 3) return 0;
  let leg = 0;
  let swHi = null;
  let swLo = null;
  let bias = 0;
  for (let i = size; i < bars.length; i++) {
    let maxH = -Infinity;
    let minL = Infinity;
    for (let j = i - size; j < i; j++) {
      if (bars[j].h > maxH) maxH = bars[j].h;
      if (bars[j].l < minL) minL = bars[j].l;
    }
    const prevLeg = leg;
    if (bars[i - size].h > maxH) leg = 0;
    else if (bars[i - size].l < minL) leg = 1;
    if (leg !== prevLeg) {
      if (leg === 1) swLo = bars[i - size].l;
      else swHi = bars[i - size].h;
    }
    if (swHi !== null && bars[i].c > swHi) { bias = 1; swHi = null; }
    else if (swLo !== null && bars[i].c < swLo) { bias = -1; swLo = null; }
  }
  return bias;
}

function calcSanchoSmcBiasV1835_(bars, lr) {
  if (!bars || bars.length < lr * 2 + 5) return { bias: 0, fvg: 0 };
  let lastPh = null;
  let lastPl = null;
  let bias = 0;
  let fvg = 0;
  for (let i = lr; i < bars.length - lr; i++) {
    let isPh = true;
    let isPl = true;
    for (let j = i - lr; j <= i + lr; j++) {
      if (j === i) continue;
      if (bars[j].h >= bars[i].h) isPh = false;
      if (bars[j].l <= bars[i].l) isPl = false;
    }
    if (isPh) lastPh = bars[i].h;
    if (isPl) lastPl = bars[i].l;
  }
  const tail = bars.slice(-Math.min(12, bars.length));
  for (let i = 2; i < tail.length; i++) {
    const b = tail[i];
    const bullFvg = b.l > tail[i - 2].h;
    const bearFvg = b.h < tail[i - 2].l;
    if (bullFvg) fvg = 1;
    else if (bearFvg) fvg = -1;
    if (lastPh !== null && b.c > lastPh) bias = 1;
    else if (lastPl !== null && b.c < lastPl) bias = -1;
  }
  return { bias: bias, fvg: fvg };
}

function calcClean5dAtrPctV1835_(d1Closed, liveHigh, liveLow, isTradfi, cfg) {
  if (!d1Closed || d1Closed.length < 6) return { atrPct: 0, a1d: 0 };
  let pool = d1Closed.slice(-30);
  if (isTradfi) {
    const wk = pool.filter(b => {
      const dow = new Date(b.ts).getUTCDay();
      return dow !== 0 && dow !== 6;
    });
    if (wk.length >= 6) pool = wk;
  }
  const rngs = pool.map(b => Math.max(0, b.h - b.l)).filter(x => x > 0);
  if (rngs.length < 5) return { atrPct: 0, a1d: 0 };
  const sorted = rngs.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = (sorted.length % 2 === 1) ? sorted[mid] : ((sorted[mid - 1] + sorted[mid]) / 2);
  const devs = rngs.map(x => Math.abs(x - med)).sort((a, b) => a - b);
  const madRaw = (devs.length % 2 === 1) ? devs[mid] : ((devs[mid - 1] + devs[mid]) / 2);
  const mad = madRaw * 1.4826;
  const loBound = Math.max((cfg.atrLowMult || 0.5) * med, med - 1.25 * mad);
  const hiBound = Math.min((cfg.atrHighMult || 2.0) * med, med + 1.25 * mad);
  let clean = rngs.filter(x => x >= loBound && x <= hiBound);
  if (clean.length < 5) clean = rngs;
  const last5 = clean.slice(-5);
  const a1d = last5.reduce((a, b) => a + b, 0) / last5.length;
  const prevClose = d1Closed[d1Closed.length - 1].c;
  const hi = Math.max(liveHigh || prevClose, prevClose);
  const lo = Math.min(liveLow || prevClose, prevClose);
  const todayTr = Math.max(hi - lo, Math.abs(hi - prevClose), Math.abs(lo - prevClose));
  const atrPct = a1d > 0 ? Math.round((todayTr / a1d) * 100) : 0;
  return { atrPct: atrPct, a1d: a1d };
}

function calc4hFibZoneV1835_(h4Closed, price) {
  if (!h4Closed || h4Closed.length < 10 || !(price > 0)) return { pos: 50, label: '—' };
  const win = h4Closed.slice(-30);
  let hi = -Infinity, lo = Infinity;
  win.forEach(b => {
    if (b.h > hi) hi = b.h;
    if (b.l < lo) lo = b.l;
  });
  if (!(hi > lo)) return { pos: 50, label: '50% (Равнов.)' };
  const pos = Math.round(((price - lo) / (hi - lo)) * 100);
  let zone = 'Равнов.';
  if (pos <= 35) zone = 'Дисконт';
  else if (pos <= 45) zone = 'Нижн. зона';
  else if (pos >= 65) zone = 'Премиум';
  else if (pos >= 55) zone = 'Верхн. зона';
  return { pos: pos, label: pos + '% (' + zone + ')' };
}

function calcCvdSlope1hV1835_(h1Closed) {
  if (!h1Closed || h1Closed.length < 10) return 'FLAT';
  const win = h1Closed.slice(-14);
  const cvd = [];
  let acc = 0;
  win.forEach(b => {
    const rng = b.h - b.l;
    const f = rng > 0 ? Math.max(-1, Math.min(1, (b.c - b.o) / rng)) : (b.c >= b.o ? 1 : -1);
    acc += (b.bv || 1) * f;
    cvd.push(acc);
  });
  const recent = cvd.slice(-7);
  const diff = recent[recent.length - 1] - recent[0];
  const avgVol = win.slice(-7).reduce((a, b) => a + (b.bv || 1), 0) / 7;
  if (diff > avgVol * 0.35) return 'UP';
  if (diff < -avgVol * 0.35) return 'DN';
  return 'FLAT';
}

function fetchLeaderContextV1835_(leaderSym) {
  const cacheKey = 'LEADER_CTX_V1835_' + leaderSym;
  const cache = CacheService.getScriptCache();
  try {
    const raw = cache.get(cacheKey);
    if (raw) return JSON.parse(raw);
  } catch (e) {}

  const base = 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(leaderSym);
  const resps = UrlFetchApp.fetchAll([
    { url: base + '&interval=1d&limit=45', method: 'get', muteHttpExceptions: true },
    { url: base + '&interval=4h&limit=70', method: 'get', muteHttpExceptions: true },
    { url: base + '&interval=1h&limit=80', method: 'get', muteHttpExceptions: true }
  ]);

  let d1 = [], h4 = [], h1 = [];
  try { if (resps[0] && resps[0].getResponseCode() === 200) d1 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[0].getContentText(), leaderSym), 1440); } catch (e) {}
  try { if (resps[1] && resps[1].getResponseCode() === 200) h4 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[1].getContentText(), leaderSym), 240); } catch (e) {}
  try { if (resps[2] && resps[2].getResponseCode() === 200) h1 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[2].getContentText(), leaderSym), 60); } catch (e) {}

  const d1State = calcD1EmaStateV1835_(d1);
  const h4Swing = calcLuxSwingBiasV1835_(h4, 25);
  const h1Trend = calc1hEmaTrendV1835_(h1);
  const ret24 = (h1.length >= 25 && h1[h1.length - 25].c > 0)
    ? ((h1[h1.length - 1].c - h1[h1.length - 25].c) / h1[h1.length - 25].c) * 100
    : 0;

  const ctx = {
    sym: leaderSym,
    d1: d1State.state,
    dnDays: d1State.dnDays,
    upDays: d1State.upDays,
    h4Swing: h4Swing,
    h1Trend: h1Trend,
    ret24: Number(ret24.toFixed(2)),
    price: h1.length ? h1[h1.length - 1].c : 0
  };
  try { cache.put(cacheKey, JSON.stringify(ctx), 90); } catch (ce) {}
  return ctx;
}

function evaluateManualEntryV1835_(rawSym, rawDir, rawTf, rawStop, cfg, extVolMap, leaderCache) {
  const sym = normalizeManualSymV1835_(rawSym);
  const dir = String(rawDir || '').trim().toUpperCase();
  const tfRaw = String(rawTf || '1h').trim().toLowerCase();
  const tf = (tfRaw === '5m' || tfRaw === '15m' || tfRaw === '4h') ? tfRaw : '1h';
  const customStop = (rawStop !== '' && rawStop !== null && !isNaN(Number(rawStop)) && Number(rawStop) > 0) ? Number(rawStop) : 0;

  if (!sym || (dir !== 'LONG' && dir !== 'SHORT')) {
    return null;
  }

  const isTradfi = isTradfiSymV1831_(sym);
  const leaderSym = isTradfi ? 'SPYUSDT' : 'BTCUSDT';
  if (!leaderCache[leaderSym]) leaderCache[leaderSym] = fetchLeaderContextV1835_(leaderSym);
  const ldr = leaderCache[leaderSym];

  const base = stripMultBaseV1831_(normBaseV1831_(sym));
  const kBase = 'https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=' + encodeURIComponent(sym);
  const reqs = [
    { url: 'https://fapi.bitunix.com/api/v1/futures/market/tickers?symbols=' + encodeURIComponent(sym), method: 'get', muteHttpExceptions: true },
    { url: kBase + '&interval=1d&limit=45', method: 'get', muteHttpExceptions: true },
    { url: kBase + '&interval=4h&limit=70', method: 'get', muteHttpExceptions: true },
    { url: kBase + '&interval=1h&limit=80', method: 'get', muteHttpExceptions: true }
  ];
  let idxLow = -1, idxOkxOi = -1, idxGateOi = -1;
  if (tf === '5m' || tf === '15m') {
    idxLow = reqs.length;
    reqs.push({ url: kBase + '&interval=' + tf + '&limit=80', method: 'get', muteHttpExceptions: true });
  }
  if (!isTradfi && base) {
    idxOkxOi = reqs.length;
    reqs.push({ url: 'https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=' + encodeURIComponent(base + '-USDT-SWAP') + '&period=1H&limit=3', method: 'get', muteHttpExceptions: true });
    idxGateOi = reqs.length;
    reqs.push({ url: 'https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract=' + encodeURIComponent(base + '_USDT') + '&interval=1h&limit=3', method: 'get', muteHttpExceptions: true });
  }

  const resps = UrlFetchApp.fetchAll(reqs);

  let ticker = null;
  try {
    if (resps[0] && resps[0].getResponseCode() === 200) {
      const tj = JSON.parse(resps[0].getContentText());
      const arr = Array.isArray(tj.data) ? tj.data : [];
      ticker = arr.find(x => String(x.symbol || '').toUpperCase() === sym) || arr[0] || null;
    }
  } catch (e) {}

  let d1 = [], h4 = [], h1 = [], lowBars = [];
  try { if (resps[1] && resps[1].getResponseCode() === 200) d1 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[1].getContentText(), sym), 1440); } catch (e) {}
  try { if (resps[2] && resps[2].getResponseCode() === 200) h4 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[2].getContentText(), sym), 240); } catch (e) {}
  try { if (resps[3] && resps[3].getResponseCode() === 200) h1 = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[3].getContentText(), sym), 60); } catch (e) {}
  if (idxLow >= 0) {
    const lowMin = (tf === '5m') ? 5 : 15;
    try { if (resps[idxLow] && resps[idxLow].getResponseCode() === 200) lowBars = dropFormingBarV1835_(parseBitunixKlineJsonV1835_(resps[idxLow].getContentText(), sym), lowMin); } catch (e) {}
  }

  const livePrice = ticker ? Number(ticker.lastPrice || ticker.last || ticker.markPrice || 0) : (h1.length ? h1[h1.length - 1].c : 0);
  if (!(livePrice > 0) || h1.length < 25 || h4.length < 20 || d1.length < 10) {
    return {
      sym: sym, dir: dir, tf: tf,
      verdict: '❌ НЕТ ДАННЫХ', verdictBg: '#F1F5F9', verdictFc: '#475569',
      scoreText: '—', price: livePrice || 0, leaderText: '—', structText: 'Тикер не найден на Bitunix',
      fibText: '—', atrText: '—', rsText: '—', volText: '—', oiCvdText: '—',
      detailText: 'Проверь правильность тикера (например, ETHUSDT, SOLUSDT, XAUUSDT).',
      atrHot: false
    };
  }

  const isUsdCoinM = (!sym.endsWith('USDT') && !sym.endsWith('USDC') && sym.endsWith('USD'));
  const bitunixVol24 = ticker
    ? (isUsdCoinM ? (Number(ticker.baseVol || 0) || Number(ticker.quoteVol || 0) * livePrice) : (Number(ticker.quoteVol || 0) || Number(ticker.baseVol || 0) * livePrice))
    : 0;
  let extSum24 = 0;
  if (!isTradfi && sym.endsWith('USDT') && extVolMap && extVolMap[base]) {
    Object.keys(extVolMap[base]).forEach(k => { extSum24 += Number(extVolMap[base][k] || 0); });
  }
  const totalVol24 = Math.round(bitunixVol24 + extSum24);
  const vol1h = h1.length ? Math.round(h1[h1.length - 1].bv || 0) : 0;

  // Индикаторы монеты
  const d1St = calcD1EmaStateV1835_(d1);
  const h4Swing = calcLuxSwingBiasV1835_(h4, 25);
  const h4Smc = calcSanchoSmcBiasV1835_(h4, 2);
  const h1Trend = calc1hEmaTrendV1835_(h1);
  const h1Swing = calcLuxSwingBiasV1835_(h1, 50);
  const h1Smc = calcSanchoSmcBiasV1835_(h1, 3);
  const lowSmc = ((tf === '5m' || tf === '15m') && lowBars.length >= 20) ? calcSanchoSmcBiasV1835_(lowBars, 2) : null;

  const liveH = ticker ? Number(ticker.high || livePrice) : livePrice;
  const liveL = ticker ? Number(ticker.low || livePrice) : livePrice;
  const atrObj = calcClean5dAtrPctV1835_(d1, liveH, liveL, isTradfi, cfg);
  const fibObj = calc4hFibZoneV1835_(h4, livePrice);
  const cvdSlope = calcCvdSlope1hV1835_(h1);

  const coinRet24 = (h1.length >= 25 && h1[h1.length - 25].c > 0)
    ? ((h1[h1.length - 1].c - h1[h1.length - 25].c) / h1[h1.length - 25].c) * 100
    : 0;
  const rs24 = Number((coinRet24 - ldr.ret24).toFixed(2));

  // Agg OI (OKX + Gate 1H)
  let oiChgList = [];
  if (idxOkxOi >= 0 && resps[idxOkxOi] && resps[idxOkxOi].getResponseCode() === 200) {
    try {
      const oj = JSON.parse(resps[idxOkxOi].getContentText());
      const arr = Array.isArray(oj.data) ? oj.data : [];
      if (arr.length >= 2) {
        const cur = Number(arr[0][1] || 0);
        const prev = Number(arr[1][1] || 0);
        if (cur > 0 && prev > 0) oiChgList.push(((cur - prev) / prev) * 100);
      }
    } catch (e) {}
  }
  if (idxGateOi >= 0 && resps[idxGateOi] && resps[idxGateOi].getResponseCode() === 200) {
    try {
      const gj = JSON.parse(resps[idxGateOi].getContentText());
      if (Array.isArray(gj) && gj.length >= 2) {
        const cur = Number(gj[gj.length - 1].open_interest_usd || gj[gj.length - 1].open_interest || 0);
        const prev = Number(gj[gj.length - 2].open_interest_usd || gj[gj.length - 2].open_interest || 0);
        if (cur > 0 && prev > 0) oiChgList.push(((cur - prev) / prev) * 100);
      }
    } catch (e) {}
  }
  const oiChg = oiChgList.length ? (oiChgList.reduce((a, b) => a + b, 0) / oiChgList.length) : null;
  const pChg1h = h1.length >= 2 ? ((h1[h1.length - 1].c - h1[h1.length - 2].c) / h1[h1.length - 2].c) * 100 : 0;
  let oiRegime = 'N/A';
  if (oiChg !== null) {
    const thr = cfg.minOiChgPct || 0.25;
    if (oiChg >= thr && pChg1h >= 0) oiRegime = 'NEW_LONGS';
    else if (oiChg <= -thr && pChg1h >= 0) oiRegime = 'SHORT_SQUEEZE';
    else if (oiChg >= thr && pChg1h < 0) oiRegime = 'NEW_SHORTS';
    else if (oiChg <= -thr && pChg1h < 0) oiRegime = 'LONG_LIQ';
    else oiRegime = 'NEUTRAL';
  }

  // Стоп и тейк
  const entryBars = ((tf === '5m' || tf === '15m') && lowBars.length >= 16) ? lowBars : ((tf === '4h') ? h4 : h1);
  const atrEntry = calcAtr14V1835_(entryBars);
  const autoStopPct = livePrice > 0 ? Number(((1.5 * atrEntry / livePrice) * 100).toFixed(2)) : 1.5;
  const stopPct = customStop > 0 ? Number(customStop.toFixed(2)) : autoStopPct;
  const rr = cfg.rrMult || 2.0;
  const slPrice = (dir === 'LONG') ? (livePrice * (1 - stopPct / 100)) : (livePrice * (1 + stopPct / 100));
  const tpPrice = (dir === 'LONG') ? (livePrice * (1 + (stopPct * rr) / 100)) : (livePrice * (1 - (stopPct * rr) / 100));

  // ---------- Скоринг (0..6) и жёсткие ВЕТО ----------
  const isLong = (dir === 'LONG');
  const wantSign = isLong ? 1 : -1;
  const wantEma = isLong ? 'UP' : 'DN';
  const oppEma = isLong ? 'DN' : 'UP';

  const vetoes = [];
  const pluses = [];
  const warns = [];
  let score = 0;

  // 1. Лидер (BTC / SPY)
  const ldrFullOpp = (ldr.d1 === oppEma && ldr.h4Swing === -wantSign && ldr.h1Trend === oppEma);
  const ldrFullWith = (ldr.d1 === wantEma && (ldr.h4Swing === wantSign || ldr.h1Trend === wantEma));
  const ldrPartialOpp = (ldr.d1 === oppEma && ldr.h1Trend === oppEma);
  if (sym === leaderSym) {
    score++;
    pluses.push('Лидер сам');
  } else if (ldrFullOpp) {
    if (cfg.strictBtcLeader) vetoes.push(leaderSym.replace('USDT', '') + ' полностью против (D1+4H+1H)');
    else warns.push(leaderSym.replace('USDT', '') + ' против на всех ТФ');
  } else if (ldrFullWith) {
    score++;
    pluses.push(leaderSym.replace('USDT', '') + ' за ' + dir);
  } else if (ldrPartialOpp) {
    warns.push(leaderSym.replace('USDT', '') + ' D1+1H против (риск 0.5R)');
  } else {
    score += 0.5;
    pluses.push(leaderSym.replace('USDT', '') + ' нейтр.');
  }

  // 2. Старшая структура (D1 + 4H)
  const h4Dir = h4Swing !== 0 ? h4Swing : h4Smc.bias;
  const d1With = (d1St.state === wantEma);
  const d1Opp = (d1St.state === oppEma);
  const h4With = (h4Dir === wantSign);
  const h4Opp = (h4Dir === -wantSign);
  if (d1With && h4With) {
    score++;
    pluses.push('D1+4H по тренду');
  } else if (d1With || h4With) {
    score += 0.5;
    pluses.push(d1With ? 'D1 за' : '4H за');
    if (d1Opp || h4Opp) warns.push(d1Opp ? 'D1 против' : '4H против');
  } else if (d1Opp && h4Opp) {
    warns.push('D1+4H против');
  }

  // 3. Рабочий ТФ (1H + выбранный ТФ)
  const h1Dir = h1Swing !== 0 ? h1Swing : h1Smc.bias;
  const h1With = (h1Trend === wantEma || h1Dir === wantSign);
  const h1Opp = (h1Trend === oppEma && h1Dir === -wantSign);
  const lowWith = lowSmc ? (lowSmc.bias === wantSign || lowSmc.fvg === wantSign) : true;
  if (h1With && lowWith) {
    score++;
    pluses.push(tf.toUpperCase() + ' структура за');
  } else if (h1With || ((tf === '5m' || tf === '15m') && lowWith)) {
    score += 0.5;
  } else if (h1Opp) {
    warns.push('1H против');
  }

  // Жёсткое вето если ВСЕ 3 ТФ против
  if (d1Opp && h4Opp && h1Opp) {
    vetoes.push('Структура D1+4H+1H полностью против ' + dir);
  }

  // 4. Зона 4H Fib (Откат в Премиум/Дисконт ИЛИ Поджатие на пробой по синхронному тренду!)
  const strongTrendBreakout = d1With && h1With && (ldrFullWith || sym === leaderSym) && (atrObj.atrPct <= 65);
  const isBreakoutEdge = strongTrendBreakout && ((isLong && fibObj.pos >= 80) || (!isLong && fibObj.pos <= 20));
  if (isBreakoutEdge) {
    score++;
    pluses.push('Поджатие/пробой по тренду (Fib ' + fibObj.pos + '%)');
  } else if ((isLong && fibObj.pos <= 45) || (!isLong && fibObj.pos >= 55)) {
    score++;
    pluses.push('Fib ' + fibObj.pos + '% (выгодно)');
  } else if ((isLong && fibObj.pos <= 60) || (!isLong && fibObj.pos >= 40)) {
    score += 0.5;
  } else {
    warns.push(isLong ? ('Дорого: Fib ' + fibObj.pos + '%') : ('Дёшево для SHORT: Fib ' + fibObj.pos + '%'));
  }

  // 5. Clean 5D ATR % + RS 24h
  const maxAtr = cfg.maxAtrPct || 75;
  const atrHot = atrObj.atrPct > maxAtr;
  if (atrHot) {
    vetoes.push('ATR дня перегрет (' + atrObj.atrPct + '% > ' + maxAtr + '%)');
  } else if (atrObj.atrPct > 0 && atrObj.atrPct < (cfg.minAtrPct || 40) * 0.5) {
    warns.push('Сонный ATR (' + atrObj.atrPct + '%)');
    score += 0.5;
  } else {
    score += 0.5;
    if ((isLong && rs24 >= 0.5) || (!isLong && rs24 <= -0.5) || sym === leaderSym) {
      score += 0.5;
      pluses.push('RS ' + (rs24 >= 0 ? '+' : '') + rs24 + '%');
    }
  }

  // 6. Объём (реальная ликвидность по 7 биржам!) + CVD / Agg OI
  const effVol1h = Math.max(vol1h, Math.round(totalVol24 / 24));
  if (cfg.minVol1h > 0 && effVol1h > 0 && effVol1h < cfg.minVol1h) {
    vetoes.push('Тонкий рынок 1ч (' + fmtVolMBV1818_(effVol1h) + ')');
  }
  const cvdWith = (cvdSlope === wantEma);
  const oiWith = isLong
    ? (oiRegime === 'NEW_LONGS' || oiRegime === 'SHORT_SQUEEZE')
    : (oiRegime === 'NEW_SHORTS' || oiRegime === 'LONG_LIQ');
  if (cvdWith && oiWith) {
    score++;
    pluses.push('OI ' + oiRegime + ' + CVD');
  } else if (cvdWith || oiWith || isTradfi) {
    score += 0.5;
    if (oiWith) pluses.push('OI ' + oiRegime);
  } else {
    warns.push('CVD/OI не подтверждают');
  }

  // Проверка стопа и выходных TradFi
  if (stopPct < (cfg.minStopPct || 0.8)) {
    vetoes.push('Стоп слишком узкий (' + stopPct + '% < ' + cfg.minStopPct + '%)');
  } else if (stopPct > (cfg.maxStopPct || 4.5)) {
    vetoes.push('Стоп слишком широкий (' + stopPct + '% > ' + cfg.maxStopPct + '%)');
  }
  if (isTradfi && cfg.vetoTradfiWeekend) {
    const dow = new Date().getUTCDay();
    if (dow === 0 || dow === 6) vetoes.push('TradFi выходные (Сб–Вс)');
  }

  const scoreRounded = Number(score.toFixed(1));
  const scorePct = Math.round((scoreRounded / 6) * 100);
  let verdict, vBg, vFc;
  if (vetoes.length) {
    verdict = '❌ НЕ ВХОДИТЬ (ВЕТО)';
    vBg = '#FEE2E2'; vFc = '#991B1B';
  } else if (scoreRounded >= 4.5) {
    const halfRisk = ldrPartialOpp || (!ldrFullWith && sym !== leaderSym);
    verdict = halfRisk ? '✅ МОЖНО (0.5R)' : '✅ МОЖНО (1.0R)';
    vBg = '#DCFCE7'; vFc = '#166534';
  } else if (scoreRounded >= 3.0) {
    verdict = '⚠️ ОСТОРОЖНО (0.5R)';
    vBg = '#FEF3C7'; vFc = '#92400E';
  } else {
    verdict = '❌ НЕ ВХОДИТЬ (СЛАБО)';
    vBg = '#FEE2E2'; vFc = '#991B1B';
  }

  const arrow = b => (b > 0 ? '↑' : (b < 0 ? '↓' : '→'));
  const emaArr = s => (s === 'UP' ? '↑' : (s === 'DN' ? '↓' : '→'));
  const ldrTag = leaderSym.replace('USDT', '');
  const leaderText = ldrTag + ': D1' + emaArr(ldr.d1) +
    (ldr.dnDays >= 2 ? ('(' + ldr.dnDays + 'д)') : (ldr.upDays >= 2 ? ('(' + ldr.upDays + 'д)') : '')) +
    ' · 4H' + arrow(ldr.h4Swing) + ' · 1H' + emaArr(ldr.h1Trend);
  const structText = 'D1' + emaArr(d1St.state) + ' · 4H Lux' + arrow(h4Swing) + '/SMC' + arrow(h4Smc.bias) +
    ' · 1H' + emaArr(h1Trend) + '/Lux' + arrow(h1Swing);
  const oiStr = (oiChg !== null) ? (oiRegime + ' (' + (oiChg >= 0 ? '+' : '') + oiChg.toFixed(2) + '%)') : (isTradfi ? 'TradFi' : 'OI —');
  const oiCvdText = oiStr + ' · CVD ' + emaArr(cvdSlope);
  const volText = fmtVolMBV1818_(totalVol24) + ' / ' + fmtVolMBV1818_(vol1h);
  const rsText = (sym === leaderSym) ? 'Лидер' : ((rs24 >= 0 ? '+' : '') + rs24.toFixed(1) + '%');

  const slTpStr = 'SL ' + fmtPriceSmartV1835_(slPrice) + ' (' + stopPct + '%' + (customStop > 0 ? ' свой' : ' авто') + ') · TP 1:' + rr + ' ' + fmtPriceSmartV1835_(tpPrice);
  const parts = [];
  if (vetoes.length) parts.push('⛔ ' + vetoes.join('; '));
  if (pluses.length) parts.push('✅ ' + pluses.join(', '));
  if (warns.length) parts.push('⚠ ' + warns.join(', '));
  parts.push(slTpStr);

  return {
    sym: sym, dir: dir, tf: tf,
    verdict: verdict, verdictBg: vBg, verdictFc: vFc,
    scoreText: scoreRounded + '/6 (' + scorePct + '%)',
    price: livePrice,
    leaderText: leaderText,
    structText: structText,
    fibText: fibObj.label,
    atrText: atrObj.atrPct + '%' + (atrHot ? ' ❌' : ' ✅'),
    atrHot: atrHot,
    rsText: rsText,
    volText: volText,
    oiCvdText: oiCvdText,
    detailText: parts.join(' | ')
  };
}

function writeManualResultRowV1835_(sh, row, res) {
  const out = [[
    res.verdict, res.scoreText, res.price, res.leaderText, res.structText,
    res.fibText, res.atrText, res.rsText, res.volText, res.oiCvdText, res.detailText, ''
  ]];
  const rng = sh.getRange(row, 5, 1, 12);
  rng.setValues(out);

  const bgs = [['#FFFFFF', '#F8FAFC', '#FFFFFF', '#EFF6FF', '#F8FAFC', '#FFFFFF', res.atrHot ? '#FECACA' : '#ECFDF5', '#FFFFFF', '#F8FAFC', '#F8FAFC', res.verdictBg === '#FEE2E2' ? '#FEF2F2' : '#FFFFFF', '#FFFFFF']];
  const fcs = [['#0F172A', '#0F172A', '#0F172A', '#1E3A8A', '#0F172A', '#0F172A', res.atrHot ? '#991B1B' : '#065F46', '#0F172A', '#0369A1', '#334155', '#0F172A', '#1D4ED8']];
  bgs[0][0] = res.verdictBg;
  fcs[0][0] = res.verdictFc;
  rng.setBackgrounds(bgs).setFontColors(fcs);

  const link = SpreadsheetApp.newRichTextValue()
    .setText('Bitunix ' + res.sym)
    .setLinkUrl('https://www.bitunix.com/contract-trade/' + res.sym)
    .build();
  sh.getRange(row, 16).setRichTextValue(link);
}

function handleManualCheckEditV1835_(sh, row) {
  const ss = sh.getParent();
  const vals = sh.getRange(row, 1, 1, 4).getValues()[0];
  const rawSym = String(vals[0] || '').trim();
  const rawDir = String(vals[1] || '').trim().toUpperCase();
  const rawTf = String(vals[2] || '').trim().toLowerCase();
  const rawStop = vals[3];

  if (!rawSym) {
    sh.getRange(row, 5, 1, 12).clearContent().setBackground('#FFFFFF');
    return;
  }

  const normSym = normalizeManualSymV1835_(rawSym);
  if (normSym && normSym !== rawSym) sh.getRange(row, 1).setValue(normSym);
  if (!rawTf) sh.getRange(row, 3).setValue('1h');

  if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
    sh.getRange(row, 5).setValue('⬅ Выбери LONG/SHORT').setBackground('#FEF3C7').setFontColor('#92400E');
    return;
  }

  sh.getRange(row, 5).setValue('⏳ Проверяю...').setBackground('#E0F2FE').setFontColor('#0369A1');
  SpreadsheetApp.flush();

  const cfg = readSettingsV150_(ss);
  const ext = fetchExternalVolsV1831_(false);
  const leaderCache = {};
  const res = evaluateManualEntryV1835_(normSym, rawDir, rawTf || '1h', rawStop, cfg, ext.map || {}, leaderCache);
  if (res) {
    writeManualResultRowV1835_(sh, row, res);
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
    const nowStr = Utilities.formatDate(new Date(), tz, 'HH:mm:ss');
    const btcC = leaderCache.BTCUSDT;
    const btcSummary = btcC ? (' | BTC: D1 ' + btcC.d1 + ' · 4H ' + (btcC.h4Swing > 0 ? '↑' : (btcC.h4Swing < 0 ? '↓' : '→')) + ' · 1H ' + btcC.h1Trend) : '';
    sh.getRange('A2').setValue('✅ Проверено: ' + normSym + ' (' + rawDir + ') в ' + nowStr + btcSummary + ' | Меняй жёлтые ячейки (A–D) для авто-проверки.');
  }
}

function checkManualEntriesMenuV1835() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureManualCheckTabV1835_(ss, false);
  ss.setActiveSheet(sh);
  const inputs = sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, 4).getValues();
  const cfg = readSettingsV150_(ss);
  const ext = fetchExternalVolsV1831_(false);
  const leaderCache = {};

  let checked = 0;
  ss.toast('Проверяю твои инструменты (структура + BTC/SPY + ATR + Fib + OI)...', '\uD83C\uDFAF Проверка входов', 8);

  for (let i = 0; i < inputs.length; i++) {
    const rowNum = MANUAL_FIRST_ROW_V1835 + i;
    const rawSym = String(inputs[i][0] || '').trim();
    const rawDir = String(inputs[i][1] || '').trim().toUpperCase();
    const rawTf = String(inputs[i][2] || '').trim().toLowerCase() || '1h';
    const rawStop = inputs[i][3];
    if (!rawSym) {
      sh.getRange(rowNum, 5, 1, 12).clearContent().setBackground('#FFFFFF');
      continue;
    }
    const normSym = normalizeManualSymV1835_(rawSym);
    if (normSym !== rawSym) sh.getRange(rowNum, 1).setValue(normSym);
    if (!inputs[i][2]) sh.getRange(rowNum, 3).setValue(rawTf);
    if (rawDir !== 'LONG' && rawDir !== 'SHORT') {
      sh.getRange(rowNum, 5).setValue('⬅ Выбери LONG/SHORT').setBackground('#FEF3C7').setFontColor('#92400E');
      continue;
    }
    const res = evaluateManualEntryV1835_(normSym, rawDir, rawTf, rawStop, cfg, ext.map || {}, leaderCache);
    if (res) {
      writeManualResultRowV1835_(sh, rowNum, res);
      checked++;
    }
  }

  try { ensureTabOrderV175_(ss); } catch (e) {}
  const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
  const btcC = leaderCache.BTCUSDT;
  const btcSummary = btcC ? (' | BTC: D1 ' + btcC.d1 + ' · 4H ' + (btcC.h4Swing > 0 ? '↑' : (btcC.h4Swing < 0 ? '↓' : '→')) + ' · 1H ' + btcC.h1Trend) : '';
  sh.getRange('A2').setValue('✅ Проверено инструментов: ' + checked + ' (' + nowStr + ')' + btcSummary + ' | Вбивай тикер (A) и LONG/SHORT (B) — проверка сработает сама!');
  ss.toast('Готово! Проверено инструментов: ' + checked + '.', '✅ ПРОВЕРКА ВХОДА', 6);
}

function clearManualEntriesMenuV1835() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ensureManualCheckTabV1835_(ss, false);
  sh.getRange(MANUAL_FIRST_ROW_V1835, 1, MANUAL_MAX_ROWS_V1835, 4).clearContent().setBackground('#FEF9C3');
  sh.getRange(MANUAL_FIRST_ROW_V1835, 5, MANUAL_MAX_ROWS_V1835, 12).clearContent().setBackground('#FFFFFF');
  sh.getRange('A2').setValue('Список очищен. Вбей тикер (A) и выбери LONG / SHORT (B) — проверка запустится сама за ~2 сек.');
  ss.toast('Список ручных входов очищен.', '\uD83E\uDDF9 Готово', 4);
}


function enableChecklistOnlyModeMenuV1836() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('CHECKLIST_ONLY_MODE_V1836', '1');
  disableAutoScanV142(true);

  const checkSh = ensureManualCheckTabV1835_(ss, false);
  ensureLiveMarketTabV1831_(ss, false);
  ensureSettingsTabV150_(ss);

  const toDelete = [
    TAB7_BTC, TAB7_CL, TAB7_CS, TAB7_TL, TAB7_TS, TAB7_SL, TAB7_SS,
    TAB_HISTORY_V166, TAB_LISTINGS_V164
  ].concat(OBSOLETE_TABS_V7);

  let removed = 0;
  toDelete.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) {
      try { ss.deleteSheet(sh); removed++; } catch (e) {}
    }
  });

  // Убеждаемся, что авто-триггер на правку ячеек чек-листа включён
  const hasEdit = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'onEditHistory30dV1831');
  if (!hasEdit) {
    ScriptApp.newTrigger('onEditHistory30dV1831').forSpreadsheet(ss).onEdit().create();
  }

  try { ensureTabOrderV175_(ss); } catch (e) {}
  ss.setActiveSheet(checkSh);
  ss.toast('Лишние вкладки удалены (' + removed + ' шт.). Остались только Чек-лист, Рынок Live, 30Д и Настройки!', '✅ Режим Чек-лист', 8);
}

