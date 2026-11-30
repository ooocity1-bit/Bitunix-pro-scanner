/**
 * ВОРОНКА КОНТЕКСТА PRO v16.0 — ФИБОНАЧЧИ + ИМПУЛЬСЫ + 100 ЦИКЛОВ WALK-FORWARD (45 353 сделки Bitunix)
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

const TRADFI_SET_V7 = {
  CLUSDT:1, DKNGUSDT:1, SKHYUSDT:1, EWZSUSDT:1, NGUSDT:1, BRENTUSDT:1, WTIUSDT:1, XAGUSDT:1, XAUUSDT:1, XAUTUSDT:1, SPXUSDT:1, NDXUSDT:1, US30USDT:1, US100USDT:1, US500USDT:1,
  NVDAUSDT: 1, TSLAUSDT: 1, GOOGLUSDT: 1, AMDUSDT: 1, INTCUSDT: 1, MSTRUSDT: 1, COINUSDT: 1,
  SPYUSDT: 1, QQQUSDT: 1, TQQQUSDT: 1, SQQQUSDT: 1, SOXLUSDT: 1, SOXSUSDT: 1,
  XAUUSDT: 1, XAUTUSDT: 1, XAGUSDT: 1, XPTUSDT: 1, XPDUSDT: 1, COPPERUSDT: 1,
  CLUSDT: 1, BZUSDT: 1, NGUSDT: 1, NATGASUSDT: 1, PAXGUSDT: 1,
  SAMSUNGUSDT: 1, SKHYNIXUSDT: 1, SKHYUSDT: 1, MUUSDT: 1, MUUUSDT: 1, SNDKUSDT: 1,
  KORUUSDT: 1, SPCXUSDT: 1, ANTHROPICUSDT: 1, DELLUSDT: 1, CBRSUSDT: 1,
  AAPLUSDT: 1, AMZNUSDT: 1, METAUSDT: 1, MSFTUSDT: 1, NFLXUSDT: 1, PLTRUSDT: 1,
  CRCLUSDT: 1, NBISUSDT: 1, EWYUSDT: 1, BEUSDT: 1, IBITUSDT: 1, ORCLUSDT: 1,
  AVGOUSDT: 1, SMCIUSDT: 1, ARMUSDT: 1, CRWVUSDT: 1, BABAUSDT: 1, COSTUSDT: 1,
  WMTUSDT: 1, JPMUSDT: 1, VUSDT: 1, MAUSDT: 1, UNHUSDT: 1, LLYUSDT: 1,
  XOMUSDT: 1, CVXUSDT: 1, BAUSDT: 1, DISUSDT: 1, UBERUSDT: 1, HOODUSDT: 1,
  RBLXUSDT: 1, GMEUSDT: 1, AMCUSDT: 1, SLVUSDT: 1, GLDUSDT: 1, USOUSDT: 1,
  TLTUSDT: 1, IWMUSDT: 1, DIAUSDT: 1, VIXUSDT: 1,
  IRENUSDT: 1, AMATUSDT: 1, IONQUSDT: 1, CRWDUSDT: 1, PANWUSDT: 1, SHOPUSDT: 1,
  PYPLUSDT: 1, MARAUSDT: 1, RIOTUSDT: 1, SONYUSDT: 1, TSMUSDT: 1, KLACUSDT: 1,
  LITEUSDT: 1, AXTIUSDT: 1, DRAMUSDT: 1, QCOMUSDT: 1, PENGSTOCKUSDT: 1,
  OPENAIUSDT: 1, CIENUSDT: 1, UVXYUSDT: 1, ASMLUSDT: 1, SNOWUSDT: 1, TTWOUSDT: 1,
  CXMTUSDT: 1, SKDDUSDT: 1, SPXUSDT: 1, NDXUSDT: 1, NAS100USDT: 1, US30USDT: 1,
  US500USDT: 1, DXYUSDT: 1, EURUSDT: 1, GBPUSDT: 1, JPYUSDT: 1,
  FLEXUSDT: 1, NOWUSDT: 1, NVDLUSDT: 1, ZMUSDT: 1, VRTUSDT: 1, PAYPUSDT: 1, MSTUUSDT: 1, RIVNUSDT: 1, MINIMAXUSDT: 1
};

const SPECS_V7 = {
  BTC: {
    tab: TAB7_BTC,
    title: 'ВОРОНКА №0: BTCUSDT PRO — v21.6 (Чистый 4H · Стоп 0.8–4.5% · БУ +1.2R · OOS PF ∞)',
    stats: 'Честный бэктест v21.6 (Zero Lookahead, SL-First): N=6 · WR 83.3% · SL 16.7% · PF 8.04 (+8.3R) · DD 0.0R · IS 3.18 / OOS ∞',
    rules: [
      ['1. BTC 4H ПРОБОЙ / ЛП SHORT', 'Чистое 4H ядро: 1D ↓ + Fib 4H + ВЕТО LONG_LIQ (топ = NEW_SHORTS OI↑) + БУ +1.2R | 1H отключён (дал PF 0.39)'],
      ['2. BTC 4H ЛП / ОТБОЙ LONG', 'Резервный лонг при развороте 1D ↑: CVD ↑ + ВЕТО NEW_SHORTS/LONG_LIQ + НЕ NY Вечер'],
      ['3. 15M режим', 'Отключён по умолчанию (включается вручную в ⚙️ НАСТРОЙКИ → B20)'],
      ['4. Фильтры риска', 'Стоп 0.8–4.5% · Чистый 5D ATR ≤ 100% · БУ +1.2R · 24/7']
    ]
  },
  CL: {
    tab: TAB7_CL,
    title: 'ВОРОНКА №1: КРИПТО LONG — v21.6 (1H ЛП Хвост≥45% + 1H/15M Пробой + 4H SMC BOS)',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=24 · WR 41.7% · SL 33.3% · PF 2.42 (+12.1R) · DD 2.2R · IS 2.97 / OOS 1.86',
    rules: [
      ['ТОП-1: 1H ЛП (Хвост ≥ 45%)', '1D ↑ + чистый хвост откупа ≥ 45% + ATR ≤ 100% + Стоп 0.8–4.5% + БУ +1.2R'],
      ['ТОП-2: 1H / 15M ПРОБОЙ', 'BTC 1H ↑ + AGG OI NEW_LONGS + Fib 4H (1H: 0.382–0.618; 15M: ≤ 0.50 + ATR < 50%)'],
      ['ТОП-3: 4H SMC BOS', 'Структура Swing ↑ + ВЕТО BTC 4H = DOWN + подтверждение AGG OI NEW_LONGS'],
      ['Исключено по тесту', 'Кандидаты ранга B без OI полностью отключены (дали SL 71.4%, PF 0.48, OOS SL 92%)']
    ]
  },
  CS: {
    tab: TAB7_CS,
    title: 'ВОРОНКА №2: КРИПТО SHORT — v21.6 (6 правил · 4H/1H/15M + AGG OI + SMC OB)',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=289 · WR 43.3% · SL 36.7% · PF 2.21 (+134.9R) · DD 10.4R · IS 1.81 / OOS 3.00',
    rules: [
      ['Режим ПРОБОЙ (4H / 1H / 15M)', '1D ↓ + BTC 4H/1H ↓ + 15M LONG_LIQ / 4H Свинг-пробой + без запила + БУ +1.2R'],
      ['Режим ЛП / ОТБОЙ (СНАЙПЕР)', '1H ЛП с AGG OI SHORT_SQUEEZE + CVD ↑ (без 1H базы) + 4H SMC OB Retest'],
      ['Кандидаты [⭐ B] (без OI)', 'Управляются в ⚙️ НАСТРОЙКИ (B22): при «ДА» показываются «на заметку», при «НЕТ» — только элита [A+]'],
      ['Исключено по тесту', 'Шорт у вершины 4H (Fib > 0.786), запил, перегретый ATR > 100%, микро-стопы < 0.8%']
    ]
  },
  TL: {
    tab: TAB7_TL,
    title: 'ВОРОНКА №3: TRADFI LONG (44 ETF · СЫРЬЁ · МЕТАЛЛЫ · ИНДЕКСЫ) — v21.6',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=24 · WR 58.3% · SL 37.5% · PF 2.49 (+15.7R) · DD 4.6R · IS 2.95 / OOS 1.94',
    rules: [
      ['ТОП-1: 4H ЛП / ОТБОЙ (NY Вечер)', 'СТРОГО NY Вечер (20:00–00:00 МСК) + волатильный день ATR > 100% + без запила + БУ +1.2R'],
      ['Охват TradFi ETF/Сырьё', '44 инструмента: XAU, XAG, XPT, XPD, WTI, BRENT, NG, COPPER, TLT, GLD, SLV, SPY, QQQ, IWM, SOXL/SOXS, TQQQ/SQQQ, SMH, XLE, IBIT'],
      ['Исключено по тесту', 'Сонный ATR ≤ 100% (дал −7.9R), Азия/Лондон/NY Open для 4H LONG (PF 0.51–0.70) и 1H LONG отключены'],
      ['Выходные', 'Сб–Вс пауза (нет ликвидности TradFi)']
    ]
  },
  TS: {
    tab: TAB7_TS,
    title: 'ВОРОНКА №4: TRADFI SHORT (44 ETF · СЫРЬЁ · МЕТАЛЛЫ · ИНДЕКСЫ) — v21.6',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=47 · WR 42.6% · SL 40.4% · PF 1.66 (+15.0R) · DD 6.1R · IS 2.36 / OOS 0.88',
    rules: [
      ['ТОП-1: 1H ПРОБОЙ (Азия)', 'Сессия Азия (03:00–10:00 МСК) + ATR ≤ 100% + без запила + БУ +1.2R (PF 2.06, IS 2.12 / OOS 1.98)'],
      ['ТОП-2: 4H ПРОБОЙ (NY Вечер)', 'Сессия NY Вечер (20:00–00:00 МСК) + ATR ≤ 100% + без запила + БУ +1.2R (OOS PF 1.60)'],
      ['Охват TradFi ETF/Сырьё', '44 инструмента (золото, серебро, нефть, газ, медь, облигации, отраслевые и плечевые ETF)'],
      ['Исключено по тесту', '15M SHORT ETF (PF 0.27) и 1H ЛП (PF 0.69) полностью отключены | Сб–Вс пауза']
    ]
  },
  SL: {
    tab: TAB7_SL,
    title: 'ВОРОНКА №5: АКЦИИ LONG (181 АКЦИЯ · ЖЁСТКИЕ БИРЖЕВЫЕ СЕССИИ) — v21.6',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=26 · WR 46.2% · SL 30.8% · PF 2.25 (+12.3R) · DD 4.1R · IS 1.79 / OOS 3.01',
    rules: [
      ['США (NYSE/NASDAQ 17:00–00:00 МСК)', 'ТОЛЬКО регулярная сессия США (17:00–00:00 МСК): 1H ЛП строго по тренду S&P 500 (SPY 4H = UP) + БУ +1.2R'],
      ['Азия (KRX/HKEX/TSE 03:00–11:00 МСК)', 'ТОЛЬКО регулярная сессия Азии: 15M Свинг-пробой (WR 50%, PF 2.71, OOS 4.93) + БУ +1.2R'],
      ['Жёсткий запрет вне сессии', 'Вне часов родной биржи (Лондон, ночь, Сб–Вс) акции ПОЛНОСТЬЮ ЗАБЛОКИРОВАНЫ (0 сигналов с оранжевым баннером Bitunix)'],
      ['Исключено по тесту', 'Сырые пробои акций США в 17:00–00:00 МСК (PF 0.17–0.90), 5M/1M скальпинг (PF 0.39) отключены']
    ]
  },
  SS: {
    tab: TAB7_SS,
    title: 'ВОРОНКА №6: АКЦИИ SHORT (181 АКЦИЯ × S&P 500 · ЖЁСТКИЕ СЕССИИ) — v21.6',
    stats: 'Честный бэктест v21.6 (cap=2, БУ +1.2R): N=102 · WR 37.3% · SL 47.1% · PF 1.26 (+14.9R) · DD 11.2R · IS 1.44 / OOS 1.07',
    rules: [
      ['США (NYSE/NASDAQ 17:00–00:00 МСК)', '1H ЛП при SPY 4H ≠ UP (OOS PF 1.77) + 4H Слабость к SPY 4H ↑ строго в NY Вечер 20:00–00:00 МСК (OOS PF 1.74)'],
      ['Азия (KRX/HKEX/TSE 03:00–11:00 МСК)', '1H Пробой / ЛП при ВЕТО SPY 4H = UP (PF 1.83, SL 35.3%, OOS PF 2.12) + БУ +1.2R'],
      ['Жёсткий запрет вне сессии', 'Вне часов родной биржи (Лондон, ночь, Сб–Вс) акции ПОЛНОСТЬЮ ЗАБЛОКИРОВАНЫ (исключён тонкий стакан Bitunix)'],
      ['Охват Акций', '181 акция Bitunix (США: NVDA, TSLA, AAPL, MSFT, META, PLTR, COIN, MSTR и др. | Азия: SAMSUNG, SKHYNIX, BYD, TENCENT, XIAOMI)']
    ]
  }
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('⚡ Воронка Bitunix PRO v18.9')
    .addItem('\uD83D\uDE80 Обновить через GitHub сейчас (25 сек)', 'triggerGitHubScanV161')
    .addItem('⏱ Включить точный авто-скан GitHub (каждые 15 мин)', 'enableGitHubAuto15mV163')
    .addItem('⏹ Остановить авто-скан GitHub', 'disableAutoScanV142')
    .addItem('\uD83D\uDCE7 Тест письма на почту (и выдать права)', 'testEmailAlertV162')
    .addItem('\uD83D\uDD11 Настроить токен GitHub (1 раз)', 'setGitHubTokenV161')
    .addItem('⚙️ Обновить / восстановить вкладку НАСТРОЙКИ', 'resetSettingsTabV161')
    .addSeparator()
    .addItem('\uD83E\uDDF9 Удалить старые вкладки', 'cleanupOldTabsMenuV142')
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
  ss.toast('Вкладка ⚙️ НАСТРОЙКИ обновлена до 24 параметров (риск в $ + почта + история).', '✅ Готово', 6);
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
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  if (!silent) SpreadsheetApp.getUi().alert('Авто-обновление отключено.');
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

function renderTabsV148_(ss, liveObj) {
  const tzTab = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'UTC';
  const nowDt = new Date();
  const nowStr = Utilities.formatDate(nowDt, tzTab, 'yyyy-MM-dd HH:mm');
  const todayStrTab = Utilities.formatDate(nowDt, tzTab, 'yyyy-MM-dd');
  const nowHmTab = Utilities.formatDate(nowDt, tzTab, 'HH:mm');
  const m = liveObj.meta;
  const btcText = m.btcBrief || ('BTC 1H/4H: ' + m.btc);
  const NCOLS = 10;
  const cfgTab = readSettingsV150_(ss);

  // Карта первого времени появления сделки сегодня (из ИСТОРИЯ СИГНАЛОВ)
  const firstSeenMap = {};
  try {
    const hShTab = ss.getSheetByName(TAB_HISTORY_V166);
    const byDTab = readAllHistoryBlocksV166_(ss, hShTab);
    (byDTab[todayStrTab] || []).forEach(x => {
      if (x && x.sigKey) {
        const ft = String(x.time || '').split('→')[0].trim();
        if (ft) firstSeenMap[x.sigKey] = ft;
      }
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
      [spec.stats, '', '', '', '', lStr, '', '', 'Обновлено: ' + nowStr + (m.quotaHit ? ' (КВОТА!)' : ''), ''],
      pad(['Мин. объём 24ч ($):', minVol, '← Впиши объём | Сессия: ' + (m.sessName || '')]),
      pad([(key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? '\uD83D\uDCC8 КОНТЕКСТ S&P 500 (SPY)' : '\uD83E\uDDED КОНТЕКСТ BTC', (key === 'TL' || key === 'TS' || key === 'SL' || key === 'SS') ? (m.spyBrief || ('S&P 500 (SPY) 1H/4H: ' + m.spy)) : btcText]),
      pad(['А. ПРАВИЛА ВОРОНКИ (ПРОБОЙ + ЛП / ОТБОЙ)', 'Условие'])
    ];
    spec.rules.forEach(r => rows.push(pad([r[0], r[1]])));

    rows.push(pad(['']));
    const liveHdr = rows.length + 1;
    rows.push(['Б. ЖИВЫЕ СИГНАЛЫ', 'Появился', 'ПРОБОЙ / ЛП', 'ТФ', 'Статус / Бар', 'ТВХ', 'Объём 1ч ($)', 'Объём 24ч ($)', 'Плюсы (+) / Вето', 'График Bitunix']);

    const enriched = (liveObj[key] || []).filter(s => s.qv >= minVol).map(s => {
      const plusCnt = s.pluses ? s.pluses.split(',').length : 0;
      const isAPlus = (!s.warnBg) && (s.oiBoost || (s.qv >= 1000000 && (s.rank === 1 || (s.rank === 2 && s.distPct <= 0.60 && (s.pluses.indexOf('Объём↑') >= 0 || plusCnt >= 4)))));
      const vol1h = parseVol1hV174_(s, s.pluses);
      return Object.assign({}, s, { grade: isAPlus ? '\uD83D\uDD25 A+' : '⭐ B', gRank: isAPlus ? 1 : 2, vol1h: vol1h });
    });
    const list = enriched.sort((a, b) => a.gRank - b.gRank || a.rank - b.rank || b.qv - a.qv).slice(0, 100);
    if (list.length) {
      list.forEach(s => {
        const pm = '[' + s.grade + '] ' + s.pluses + (s.minuses !== 'Чисто' ? (' | ⚠ ' + s.minuses) : '');
        const stShow = (s.distPct > 0 && s.status.indexOf('ГОТОВ') >= 0) ? (s.status + ' (' + s.distPct + '%)') : s.status;
        const tvh = (String(s.status || '').indexOf('ГОТОВ') >= 0 && Number(s.lvl) > 0) ? Number(s.lvl) : (Number(s.price) || 0);
        const sKey = (fLblMap[key] || '') + '|' + String(s.sym || '') + '|' + String(s.mode || '') + '|' + String(s.tf || '');
        const firstT = firstSeenMap[sKey] || nowHmTab;
        rows.push([s.sym, firstT, s.mode, s.tf, stShow, tvh, s.vol1h || 0, s.qv, pm, '']);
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
    sh.getRange(2, 6, 1, 3).merge().setHorizontalAlignment('center');
    sh.getRange(2, 9, 1, 2).merge().setHorizontalAlignment('right');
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
      sh.getRange(liveHdr + 1, 6, list.length, 1).setFontWeight('bold').setHorizontalAlignment('right');
      sh.getRange(liveHdr + 1, 7, list.length, 2).setNumberFormat('$#,##0').setHorizontalAlignment('right');
      sh.getRange(liveHdr + 1, 7, list.length, 1).setFontWeight('bold');
      sh.getRange(liveHdr + 1, 9, list.length, 1).setFontSize(9).setHorizontalAlignment('left');
      sh.getRange(liveHdr + 1, 10, list.length, 1).setHorizontalAlignment('center');
      sh.getRange(liveHdr, 1, list.length + 1, NCOLS).createFilter();

      const bgMat = [], fcMat = [], linkVals = [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const rowBg = s.warnBg ? '#FEF9C3' : (s.gRank === 1 ? '#F0FDF4' : (i % 2 === 1 ? '#F8FAFC' : '#FFFFFF'));
        const rowBgs = new Array(NCOLS).fill(rowBg);
        const rowFcs = new Array(NCOLS).fill('#0F172A');
        rowBgs[1] = '#F1F5F9'; rowFcs[1] = '#334155'; // Появился (время)
        if (s.mode === 'ЛП / ОТБОЙ') { rowBgs[2] = '#EDE9FE'; rowFcs[2] = '#5B21B6'; }
        else { rowBgs[2] = '#DCFCE7'; rowFcs[2] = '#166534'; }
        rowBgs[6] = '#E0F2FE'; rowFcs[6] = '#0369A1'; // Объём 1ч ($)
        rowFcs[9] = '#1D4ED8';
        bgMat.push(rowBgs);
        fcMat.push(rowFcs);
        linkVals.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + s.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + s.sym).build()]);
      }
      sh.getRange(liveHdr + 1, 1, list.length, NCOLS).setBackgrounds(bgMat).setFontColors(fcMat);
      sh.getRange(liveHdr + 1, 10, list.length, 1).setNumberFormat('@').setRichTextValues(linkVals);
    } else {
      sh.getRange(liveHdr + 1, 1, 1, NCOLS).merge().setHorizontalAlignment('center').setFontStyle('italic').setFontColor('#64748B');
    }

    try {
      const maxC = sh.getMaxColumns();
      if (maxC > NCOLS) sh.deleteColumns(NCOLS + 1, maxC - NCOLS);
    } catch (ce) {}
    const colWidths = [135, 78, 110, 48, 195, 92, 116, 120, 430, 138];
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
const WEBHOOK_SECRET_V148 = 'A12345678910111213141516B';
const TAB_SETTINGS_V150 = '⚙️ НАСТРОЙКИ';
const DAILY_TAB_PREFIX_V162 = '\uD83D\uDCC5 ';

function ensureTabOrderV175_(ss) {
  const desired = [
    TAB7_BTC, TAB7_CL, TAB7_CS, TAB7_TL, TAB7_TS, TAB7_SL, TAB7_SS,
    TAB_SETTINGS_V150, TAB_HISTORY_V166, TAB_LISTINGS_V164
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
  if (sh && String(sh.getRange('A1').getValue()).indexOf('v18.9') >= 0) return sh;

  // Сохраняем уже настроенные пользователем значения при обновлении с v16.0/v16.1 до v16.2
  let prevVals = null;
  if (sh && sh.getLastRow() >= 23) {
    try {
      const a4 = String(sh.getRange('A4').getValue() || '');
      if (a4.indexOf('Мин. объём') >= 0) {
        const lastR = Math.min(sh.getLastRow(), 29);
        prevVals = sh.getRange(4, 2, lastR - 3, 1).getValues().map(r => r[0]);
      }
    } catch (e) {}
  }

  if (!sh) sh = ss.insertSheet(TAB_SETTINGS_V150, 0);
  sh.clear();
  const rows = [
    ['⚙️ ПОЛНЫЙ ПУЛЬТ УПРАВЛЕНИЯ BITUNIX PRO v18.9 (24/7 GitHub · v21.6 · Почта · История)', '', ''],
    ['Меняй числа или переключай выпадающие списки ДА/НЕТ в колонке B — GitHub и почта подхватят всё автоматически!', '', ''],
    ['Параметр', 'Значение', 'Что делает (подсказка трейдера)'],
    ['1. Мин. объём 24ч Крипто ($)', 0, '0 = сканировать ВСЕ 791 USDT-M пары Bitunix | либо 1000000 / 5000000'],
    ['2. Мин. объём 24ч TradFi ($)', 0, '0 = сканировать все акции/ETF Bitunix'],
    ['3. Мин. стоп (%)', 0.8, 'Отсекает микро-стопы (<0.8% дали 0W/4L на тесте)'],
    ['4. Макс. стоп (%)', 4.5, 'Отсекает слишком широкие стопы'],
    ['5. Макс. дистанция до уровня «ГОТОВ» (%)', 0.8, 'На каком расстоянии от уровня показывать «ГОТОВ К ПРОБОЮ»'],
    ['6. Мин. чистый 5D ATR Крипто (%)', 40, 'Режет сонный рынок <40% (SL 55–61%) | золотая зона 40–100%'],
    ['7. Макс. чистый 5D ATR Крипто (%)', 100, 'ВЕТО на перегретый 5D ATR >100% (SL 68–77%)'],
    ['8. Порог паранормально малого дня (×медианы)', 0.5, 'Дни меньше 0.5x медианы исключаются из 5D ATR и заменяются'],
    ['9. Порог паранормально большого дня (×медианы)', 2.0, 'Дни больше 2.0x медианы исключаются из 5D ATR и заменяются'],
    ['10. Строгий AGG OI для Крипто LONG', 'ДА', 'ДА = только с OKX+Gate NEW_LONGS (WR 57.9%) | НЕТ = все'],
    ['11. Строгий AGG OI для Крипто SHORT', 'ДА', 'ДА = только с LONG_LIQ / SHORT_SQUEEZE | НЕТ = все'],
    ['12. Мин. сдвиг AGG OI (%)', 0.25, 'Порог изменения OI OKX+Gate для определения режима (0.25% / 1.0%)'],
    ['13. Требовать CVD ↑ для 1H SHORT ЛП', 'ДА', 'ДА = классическая ловушка покупателей (WR 56%) | НЕТ = любой CVD'],
    ['14. Строгий поводырь BTC 1H', 'ДА', 'ДА = не пускать пробои против BTC 1H | НЕТ = пускать'],
    ['15. ВЕТО на время 20:00–03:00 МСК', 'НЕТ', 'НЕТ = работа 24/7 | ДА = пауза в вечер/ночь'],
    ['16. ВЕТО на TradFi в выходные (Сб–Вс)', 'ДА', 'ДА = пауза по акциям на выходных | НЕТ = 24/7'],
    ['17. Включить 15M в 0. BTC PRO', 'НЕТ', 'НЕТ = чистое 4H ядро (WR 83.3%, PF 8.04) | ДА = добавить 15M'],
    ['18. Резерв (1H ПРОБОЙ в 2. Крипто SHORT)', 'НЕТ', 'В v21.6 1H Пробой включён в базовое ядро 6 правил Крипто SHORT (поле резервное)'],
    ['19. Показывать кандидатов без OI (ранг B)', 'НЕТ', 'ДА = показывать и [⭐ B] «на заметку», чтобы видеть рынок в тихий час'],
    ['20. Для Крипто SHORT 1H ЛП строго БЕЗ 1H базы', 'ДА', 'ДА = ЛП без накопления (PF 1.47 vs 1.10 с базой) | НЕТ = любой'],
    ['21. Уведомления на почту при новых сигналах', 'ДА', 'ДА = слать письмо сразу при появлении нового сигнала (без спама повторами)'],
    ['22. Email для уведомлений (пусто = твоя почта)', '', 'Оставь пустым для отправки на твой Gmail, либо впиши другой email (можно через запятую)'],
    ['23. Хранить историю дней в \uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ (дней, 0 = вечно)', 14, 'Все сигналы сохраняются в единой вкладке \uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ со сворачиванием по датам'],
    ['24. Риск (стоп) на 1 сделку ($)', 1, 'Справочный параметр риска ($) — колонки Стоп/Тейк/Позиция скрыты по запросу'],
    ['25. Соотношение риск/прибыль RR (2 = 1:2, 3 = 1:3)', 2, 'Используется внутри сканера для расчёта БУ +1.2R и фильтров стопа (2 = 1:2)'],
    ['26. Мин. объём 1ч для сигналов ($)', 10000, 'Отсекает неликвидные монеты/акции с тонким стаканом (<$10K/ч) | 0 = отключить фильтр']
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
  sh.getRange(4, 1, 26, 1).setBackground('#F8FAFC').setFontWeight('bold');
  sh.getRange(4, 2, 26, 1).setBackground('#FEF08A').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(4, 2, 2, 1).setNumberFormat('#,##0');
  sh.getRange(26, 2, 1, 1).setNumberFormat('#,##0');
  sh.getRange(27, 2, 1, 1).setNumberFormat('$#,##0').setBackground('#FDE047');
  sh.getRange(29, 2, 1, 1).setNumberFormat('$#,##0').setBackground('#BAE6FD');
  sh.getRange(4, 3, 26, 1).setBackground('#FFFFFF').setFontColor('#475569');

  // Подсветка блока Почты и Дневных вкладок (строки 24..26)
  sh.getRange(24, 1, 4, 1).setBackground('#ECFDF5').setFontColor('#065F46');

  // Выпадающие списки ДА / НЕТ в 1 клик для всех переключателей!
  const ynRule = SpreadsheetApp.newDataValidation().requireValueInList(['ДА', 'НЕТ'], true).setAllowInvalid(false).build();
  [13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24].forEach(r => sh.getRange(r, 2).setDataValidation(ynRule));

  sh.setColumnWidth(1, 345);
  sh.setColumnWidth(2, 185);
  sh.setColumnWidth(3, 520);
  sh.setFrozenRows(3);
  return sh;
}

function readSettingsV150_(ss) {
  const sh = ensureSettingsTabV150_(ss);
  const vals = sh.getRange('B4:B29').getValues().map(r => r[0]);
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
    maxAtrPct: Math.max(40, num(vals[6], 100)),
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
    riskUsd: Math.max(1, num(vals[23], 100)),
    rrMult: Math.max(1.5, Math.min(5, num(vals[24], 2))),
    minVol1h: Math.max(0, num(vals[25], 10000))
  };
}

// ===================== ЕДИНАЯ ВКЛАДКА «\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ» (SL/TP/Позиция $ + 3 колонки факта, v17.0) =====================
const TAB_HISTORY_V166 = '\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ';
const HIST_COLS_V167 = 15;

function ensureHistoryTabV166_(ss, dateStr, nowTimeStr, btcText) {
  let sh = ss.getSheetByName(TAB_HISTORY_V166);
  const needInit = (!sh) || (String(sh.getRange('I3').getValue() || '').indexOf('Объём 1ч') < 0);
  if (!sh) {
    const insertIdx = Math.min(8, ss.getSheets().length);
    sh = ss.insertSheet(TAB_HISTORY_V166, insertIdx);
  }
  if (needInit) {
    try { sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); } catch (e) {}
    const maxC = Math.min(sh.getMaxColumns(), Math.max(sh.getLastColumn(), HIST_COLS_V167));
    sh.getRange(1, 1, 3, maxC).breakApart().clear();
    const hdr = [
      ['\uD83D\uDCC5 ИСТОРИЯ СИГНАЛОВ ПО ДНЯМ (папки LONG и SHORT сворачиваются по + / − слева)', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Обновлено: ' + dateStr + ' ' + nowTimeStr, btcText || '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Время (перв. → посл.)', 'Воронка', 'Тикер', 'Ранг', 'ПРОБОЙ / ЛП', 'ТФ', 'Статус', 'ТВХ', 'Объём 1ч ($)', 'Объём 24ч ($)', 'Плюсы (+) / Вето', 'График Bitunix', 'Взял (ДА/НЕТ)', 'Факт. вход', 'Итог (R)']
    ];
    sh.getRange(1, 1, 3, HIST_COLS_V167).setValues(hdr)
      .setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setBorder(true, true, true, true, true, true, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(1, 1, 1, HIST_COLS_V167).merge().setBackground('#0F172A').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    sh.getRange(2, 1).setBackground('#DCFCE7').setFontColor('#0F172A').setFontWeight('bold').setFontSize(9);
    sh.getRange(2, 2, 1, HIST_COLS_V167 - 1).merge().setBackground('#EFF6FF').setFontColor('#1E3A8A').setFontWeight('bold').setFontSize(9);
    sh.getRange(3, 1, 1, 12).setBackground('#1D4ED8').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
    sh.getRange(3, 13, 1, 3).setBackground('#065F46').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');

    const widths = [118, 132, 120, 66, 106, 46, 180, 90, 114, 118, 420, 132, 95, 88, 78];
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
  const isV174 = hI3.indexOf('Объём 1ч') >= 0;
  const isV167 = (!isV174) && (hJ3.indexOf('Стоп') >= 0);
  const readCols = isV174 ? 15 : (isV167 ? 18 : 12);

  const addRow = (dStr, vals) => {
    if (!dStr || !vals || !vals[2]) return;
    if (!byDate[dStr]) byDate[dStr] = [];
    const key = String(vals[1]) + '|' + String(vals[2]) + '|' + String(vals[4]) + '|' + String(vals[5]);
    if (byDate[dStr].find(x => x.sigKey === key)) return;
    const tStr = (vals[0] instanceof Date) ? Utilities.formatDate(vals[0], ss.getSpreadsheetTimeZone() || 'UTC', 'HH:mm') : String(vals[0] || '');
    if (isV174) {
      byDate[dStr].push({
        time: tStr, funnel: String(vals[1] || ''), sym: String(vals[2] || ''),
        grade: String(vals[3] || ''), mode: String(vals[4] || ''), tf: String(vals[5] || ''),
        status: String(vals[6] || ''), price: Number(vals[7]) || 0,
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

  const padH = arr => { while (arr.length < HIST_COLS_V167) arr.push(''); return arr; };
  const isSigLong = s => String(s.funnel || '').indexOf('LONG') >= 0 || String(s.status || '').indexOf('(LONG)') >= 0;

  const outVals = [];
  const dayBlocks = [];

  dates.forEach(dStr => {
    const items = byDate[dStr] || [];
    const longItems = items.filter(isSigLong);
    const shortItems = items.filter(s => !isSigLong(s));

    const hdrRowNum = 4 + outVals.length;
    const label = '\uD83D\uDCC5 ' + dStr + (dStr === todayStr ? ' (СЕГОДНЯ)' : '') +
      '   |   Всего: ' + items.length + ' (\uD83D\uDFE2 LONG: ' + longItems.length + ' · \uD83D\uDD34 SHORT: ' + shortItems.length + ')';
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
          outVals.push([s.time, s.funnel, s.sym, s.grade, s.mode, s.tf, s.status, s.price, s.vol1h || 0, s.qv, s.pm, '', s.taken || '', s.factEntry || '', s.factR || '']);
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
    sh.getRange(4, 1, prevLast - 3, Math.max(sh.getLastColumn(), 18)).breakApart().clear();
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
          if (s.mode === 'ЛП / ОТБОЙ') { rb[4] = '#EDE9FE'; rf[4] = '#5B21B6'; }
          else { rb[4] = '#DCFCE7'; rf[4] = '#166534'; }
          rb[8] = '#E0F2FE'; rf[8] = '#0369A1'; // Объём 1ч ($)
          rf[11] = '#1D4ED8';
          rb[12] = '#F8FAFC'; rb[13] = '#F8FAFC'; rb[14] = '#F8FAFC';
          bgs.push(rb); fcs.push(rf);
          links.push([SpreadsheetApp.newRichTextValue().setText('Bitunix ' + s.sym).setLinkUrl('https://www.bitunix.com/contract-trade/' + s.sym).build()]);
        });
        sh.getRange(fld.startRow, 1, fld.count, HIST_COLS_V167).setBackgrounds(bgs).setFontColors(fcs);
        sh.getRange(fld.startRow, 1, fld.count, 1).setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 3, fld.count, 1).setFontWeight('bold');
        sh.getRange(fld.startRow, 4, fld.count, 3).setFontWeight('bold').setHorizontalAlignment('center');
        sh.getRange(fld.startRow, 8, fld.count, 1).setFontWeight('bold').setHorizontalAlignment('right');
        sh.getRange(fld.startRow, 9, fld.count, 2).setNumberFormat('$#,##0').setHorizontalAlignment('right');
        sh.getRange(fld.startRow, 9, fld.count, 1).setFontWeight('bold');
        sh.getRange(fld.startRow, 11, fld.count, 1).setFontSize(9);
        sh.getRange(fld.startRow, 12, fld.count, 1).setNumberFormat('@').setHorizontalAlignment('center').setRichTextValues(links);
        sh.getRange(fld.startRow, 13, fld.count, 1).setHorizontalAlignment('center').setDataValidation(ynRule);
        sh.getRange(fld.startRow, 14, fld.count, 2).setHorizontalAlignment('right');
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

  const existingHist = ss.getSheetByName(TAB_HISTORY_V166);
  const byDate = readAllHistoryBlocksV166_(ss, existingHist);
  const histSh = ensureHistoryTabV166_(ss, dateStr, timeStr, btcText);
  if (!byDate[dateStr]) byDate[dateStr] = [];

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
      const isAPlus = (!s.warnBg) && (s.oiBoost || (s.qv >= 1000000 && (s.rank === 1 || (s.rank === 2 && s.distPct <= 0.60 && (s.pluses.indexOf('Объём↑') >= 0 || plusCnt >= 4)))));
      const grade = isAPlus ? '\uD83D\uDD25 A+' : '⭐ B';
      const stShow = (s.distPct > 0 && String(s.status || '').indexOf('ГОТОВ') >= 0) ? (s.status + ' (' + s.distPct + '%)') : String(s.status || '');
      const pm = '[' + grade + '] ' + (s.pluses || '') + (s.minuses && s.minuses !== 'Чисто' ? (' | ⚠ ' + s.minuses) : '');
      const vol1h = parseVol1hV174_(s, s.pluses);
      allCurrent.push({
        time: timeStr, funnel: funnelLabels[key], sym: String(s.sym || ''),
        grade: grade, isAPlus: isAPlus, mode: String(s.mode || ''), tf: String(s.tf || ''),
        status: stShow, price: ((String(s.status || '').indexOf('ГОТОВ') >= 0 && Number(s.lvl) > 0) ? Number(s.lvl) : (Number(s.price) || 0)), vol1h: vol1h,
        qv: s.qv || 0, pm: pm, taken: '', factEntry: '', factR: '',
        sigKey: funnelLabels[key] + '|' + String(s.sym || '') + '|' + String(s.mode || '') + '|' + String(s.tf || '')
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
      ex.price = item.price;
      ex.grade = item.grade;
      ex.isAPlus = item.isAPlus;
      if (item.vol1h > 0) ex.vol1h = item.vol1h;
      if (item.qv > 0) ex.qv = item.qv;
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
      '<h2 style="margin:0 0 8px;">⚡ Новые сигналы Bitunix PRO v18.9 (' + escHtmlV162_(whenStr) + ')</h2>' +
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
    s.funnel + ' | ' + s.sym + ' ' + s.grade + ' | ' + s.mode + ' ' + s.tf + ' | ' + s.status + ' | ТВХ: ' + s.price + ' | Объём 1ч: $' + Math.round(s.vol1h || 0) + ' | Объём 24ч: $' + Math.round(s.qv || 0) + ' | ' + s.pm + ' | https://www.bitunix.com/contract-trade/' + s.sym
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
    saveChunkedPropV164_(props, 'BITUNIX_UNIV_V164_', curSerializedSafe);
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
      return ContentService.createTextOutput(JSON.stringify({ ok: true, config: cfg })).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput('Bitunix PRO v18.9 CLEAN (GitHub v21.6 Receiver OK)').setMimeType(ContentService.MimeType.TEXT);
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
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSettingsTabV150_(ss);
    const norm = arr => (arr || []).map(s => Object.assign({
      sym: '', qv: 0, vol1h: 0, tf: '1H', mode: 'ПРОБОЙ', status: 'ВХОД',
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

