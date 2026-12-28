/**
 * Автоматические юнит-тесты ядра Bitunix 4H LuxAlgo Structure + POI (v19.5+)
 * Запуск: node tests/test_luxalgo_v19.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const codePath = path.join(__dirname, '..', 'apps_script', 'Код.js');
const code = fs.readFileSync(codePath, 'utf8');

// Статические инварианты (защита от регрессий)
assert(!code.includes('V191') && !code.includes('V192') && !code.includes('V193') && !code.includes('V194'), 'Обнаружены устаревшие ссылки на V191–V194!');
const baLines = code.split('\n').filter(l => l.includes('breakApart'));
for (const line of baLines) {
  assert(line.includes('getMaxColumns()'), 'Запрещён частичный breakApart без getMaxColumns(): ' + line);
}
assert(code.includes('safeClearSheetV19_'), 'Отсутствует безопасная очистка листа safeClearSheetV19_!');

const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);

const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
const TOTAL = 158;
let passed = 0;
function pass(msg, ...rest) {
  passed++;
  console.log(`PASS [${passed}/${TOTAL}] ${msg}`, ...rest);
}

function buildBarsFromPivots(pts, stepsPerLeg, wick) {
  const bars = [];
  let t = 1700000000000;
  for (let seg = 0; seg < pts.length - 1; seg++) {
    const a = pts[seg], b = pts[seg + 1];
    for (let s = 0; s < stepsPerLeg; s++) {
      const o = a + (b - a) * (s / stepsPerLeg);
      const c = a + (b - a) * ((s + 1) / stepsPerLeg);
      bars.push({ ts: t, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c });
      t += 4 * 3600 * 1000;
    }
  }
  return bars;
}

// Тест 1: Чистая 4H LONG структура (5 свингов, последний = H) + свежий откат в Discount (50–88%)
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 155, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Ожидался IN_POI для чистого LONG, получено: ' + JSON.stringify(res));
  assert.strictEqual(res.dir, 'LONG');
  assert(res.eff >= 0.35 && res.retracePct >= 50);
  pass('Clean LONG in Discount POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 2: Чистая 4H SHORT структура (5 свингов, последний = L) + свежий откат в Premium (50–88%)
{
  const bars = buildBarsFromPivots([200, 175, 188, 150, 168, 115, 138], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 145, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Ожидался IN_POI для чистого SHORT, получено: ' + JSON.stringify(res));
  assert.strictEqual(res.dir, 'SHORT');
  assert(res.eff >= 0.35 && res.retracePct >= 50);
  pass('Clean SHORT in Premium POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 3: Слом защищённого HL -> BROKEN
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 125, cfg);
  assert.strictEqual(res.status, 'BROKEN', 'Ожидался BROKEN при пробое HL, получено: ' + JSON.stringify(res));
  pass('Broken HL rejected:', res.reason);
}

// Тест 4: Запил / боковик -> CHOP (отсеивается)
{
  const bars = buildBarsFromPivots([100, 110, 101, 109, 102, 108, 101], 8, 0.6);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 105, cfg);
  assert(res.status === 'CHOP' || res.status === 'NO_STRUCT', 'Запил должен отсеиваться, получено: ' + JSON.stringify(res));
  pass('Chop/Sideways rejected:', res.status, res.reason);
}

// Тест 5: Двойная вершина (как LINKUSDT 8.084 -> 8.113, +0.36%) -> CHOP
{
  const bars = buildBarsFromPivots([6.7, 7.2, 6.8, 8.08, 7.47, 8.11, 7.75], 10, 0.03);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 7.77, cfg);
  assert.strictEqual(res.status, 'CHOP', 'Двойная вершина должна отсеиваться как CHOP, получено: ' + JSON.stringify(res));
  pass('Double-top fake HH rejected:', res.reason);
}

// Тест 6: Мелкий откат 40% (ниже 50% Premium/Discount) НЕ попадает в IN_POI
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 168], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 164, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_POI', 'На откате < 50% должен быть STRUCT_WAIT_POI, получено: ' + JSON.stringify(res));
  pass('Shallow <50% pullback stays WAIT_POI:', res.poiLabel);
}

// Тест 7: Регрессия CLOUSDT (SHORT с высоким Eff, но 5-й свинг уже H — отбой от POI уже прошёл) -> STRUCT_WAIT_BOS + свежий invLvl
{
  const bars = buildBarsFromPivots([0.060, 0.080, 0.045, 0.055, 0.032, 0.044, 0.039], 10, 0.0005);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 0.040, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_BOS', 'Отработанный отбой (sw[4]=H в SHORT) должен давать STRUCT_WAIT_BOS, получено: ' + JSON.stringify(res));
  assert(res.invLvl < 0.046, 'Инвалидация должна быть свежим LH (~0.0445), а не старым 0.055! Получено: ' + res.invLvl);
  pass('CLOUSDT post-bounce rejected from IN_POI:', res.status, 'freshInv=' + res.invLvl.toFixed(5));
}

// Тест 8: Кэш закрытых 4H свечей + мгновенная перепроверка livePrice (вне POI -> в POI -> слом)
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 168], 10, 0.8);
  const state = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(state.st, 'ACTIVE', 'Состояние должно быть ACTIVE: ' + JSON.stringify(state));
  const r1 = ctx.evaluateLivePoiFromStateV19_(state, 164, cfg);
  const r2 = ctx.evaluateLivePoiFromStateV19_(state, 155, cfg);
  const r3 = ctx.evaluateLivePoiFromStateV19_(state, 125, cfg);
  assert.strictEqual(r1.status, 'STRUCT_WAIT_POI');
  assert.strictEqual(r2.status, 'IN_POI');
  assert.strictEqual(r3.status, 'BROKEN');
  pass('4H cached state live re-eval:', r1.status, '->', r2.status, '->', r3.status);
}

// Тест 9: Трекер листинга и делистинга OPEN пар Bitunix
{
  const prev = ['BTCUSDT', 'ETHUSDT', 'OLD1USDT', 'SOLUSDT'];
  const curr = ['BTCUSDT', 'ETHUSDT', 'NEW1USDT', 'NEW2USDT', 'SOLUSDT'];
  const diff = ctx.computeListingDiffV19_(prev, curr);
  assert.strictEqual(diff.listed.join(','), 'NEW1USDT,NEW2USDT');
  assert.strictEqual(diff.delisted.join(','), 'OLD1USDT');
  pass('Listing/Delisting diff:', '+' + diff.listed.join(','), '-' + diff.delisted.join(','));
}

// Тест 10: Строго USDT-фьючерсы Bitunix (USDC и Coin-M полностью исключены, DIAUSDT = Крипто)
{
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('BTCUSDT'), true);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('NVDAUSDT'), true);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('BTCUSDC'), false);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('SOXLUSDC'), false);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('ETHUSD'), false);
  assert.strictEqual(ctx.isTradfiV19_('DIAUSDT'), false, 'DIAUSDT ($0.19) — это крипто-токен, не TradFi!');
  pass('Strict USDT-only futures filter + DIAUSDT crypto check');
}

// Тест 11 (C4): Прокол инвалидации HL тенью закрытой 4H свечи (даже если close выше HL) -> BROKEN
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: 160, h: 163, l: 130.0, c: 155 });
  const res = ctx.analyze4hLuxAlgoV19_(bars, 156, cfg);
  assert.strictEqual(res.status, 'BROKEN', 'Тень закрытой 4H ниже HL должна давать BROKEN, получено: ' + JSON.stringify(res));
  pass('C4: Closed-bar wick invalidation triggers BROKEN:', res.reason);
}

// Тест 12 (H1): Продолжение импульса в хвосте + чистый лейбл при новом экстремуме
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 178], 10, 0.8);
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: 178, h: 200, l: 177, c: 196 });
  bars.push({ ts: last.ts + 8 * 3600 * 1000, o: 196, h: 197, l: 192, c: 194 });
  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'ACTIVE');
  assert(st.impHigh >= 200, 'impHigh должен расшириться до хвоста (200), получено: ' + st.impHigh);
  const resNewHigh = ctx.evaluateLivePoiFromStateV19_(st, 205, cfg);
  assert.strictEqual(resNewHigh.status, 'STRUCT_WAIT_POI');
  assert(resNewHigh.poiLabel.includes('Новый экстремум'), 'Ожидался лейбл Новый экстремум, получено: ' + resNewHigh.poiLabel);
  pass('H1: Tail impulse extension (impHigh=' + st.impHigh + ') & clean new-high label');
}

// Тест 13 (H1): Отработанный отбой от POI в хвосте (>= 1.5*ATR) -> WAIT_BOS
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 152], 10, 0.8);
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: 152, h: 168, l: 151, c: 166 });
  bars.push({ ts: last.ts + 8 * 3600 * 1000, o: 166, h: 174, l: 165, c: 173 });
  const res = ctx.analyze4hLuxAlgoV19_(bars, 155, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_BOS', 'После отбоя от POI >=1.5 ATR в хвосте должен быть STRUCT_WAIT_BOS, получено: ' + JSON.stringify(res));
  pass('H1: Tail post-POI bounce triggers STRUCT_WAIT_BOS:', res.poiLabel);
}

// Тест 14 (H2): Body BOS закрытием на свече СРАЗУ ПОСЛЕ вершины свинга
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 168, 148], 10, 0.8);
  let peakIdx = -1, peakH = -Infinity;
  for (let i = 0; i < bars.length; i++) {
    if (bars[i].h > peakH) { peakH = bars[i].h; peakIdx = i; }
  }
  // До вершины пивота HH (peakIdx) закрытия <= 150.0 (ниже пред. H 150.80), а свеча СРАЗУ ПОСЛЕ пика закрывается выше 150.80
  for (let i = peakIdx - 9; i <= peakIdx; i++) {
    bars[i].c = Math.min(bars[i].c, 150.0);
    bars[i].o = Math.min(bars[i].o, 149.0);
    if (i < peakIdx) bars[i].h = Math.min(bars[i].h, 150.5);
  }
  bars[peakIdx + 1] = { ts: bars[peakIdx + 1].ts, o: 152.0, h: 156.0, l: 151.5, c: 155.0 };
  const res = ctx.analyze4hLuxAlgoV19_(bars, 147, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Body BOS сразу после пика должен приниматься, получено: ' + JSON.stringify(res));
  pass('H2: Body BOS on bar after swing peak accepted:', res.poiLabel);
}

// Тест 15 (H3): Глубокий откат > 88% (вне IN_POI) + митигация FVG тенью
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const resDeep = ctx.analyze4hLuxAlgoV19_(bars, 134, cfg); // ~95% откат, выше HL 131.2
  assert.strictEqual(resDeep.status, 'STRUCT_WAIT_POI', 'Откат > 88% не должен попадать в IN_POI: ' + JSON.stringify(resDeep));
  assert(resDeep.poiLabel.includes('Глубокий откат'), 'Ожидался лейбл Глубокий откат, получено: ' + resDeep.poiLabel);
  pass('H3: Deep >88% pullback stays outside IN_POI with clear label:', resDeep.poiLabel);
}

// Тест 16 (C2 + M2): parse4hClosedBarsV19_ отклоняет API code !== 0 и отфильтровывает битые свечи low=0
{
  let threw = false;
  try {
    ctx.parse4hClosedBarsV19_(JSON.stringify({ code: 10003, data: null, msg: 'Rate limit' }));
  } catch (e) {
    threw = true;
  }
  assert.strictEqual(threw, true, 'parse4hClosedBarsV19_ обязан бросать ошибку при code !== 0!');
  const okJson = JSON.stringify({
    code: 0,
    data: [
      { time: 1700000000000, open: 100, high: 105, low: 0, close: 102 },
      { time: 1700014400000, open: 102, high: 108, low: 101, close: 106 }
    ]
  });
  const parsed = ctx.parse4hClosedBarsV19_(okJson);
  assert.strictEqual(parsed.length, 1, 'Битая свеча с low=0 должна быть отброшена');
  assert.strictEqual(parsed[0].l, 101);
  pass('C2+M2: parse4hClosedBarsV19_ throws on code!=0 and drops low=0 candles');
}

// Тест 17 (H4 + H5): Множители 100000/1M/kDOGS, защита от коллизий цен (BB $13.2 vs $0.0035), новые TradFi
{
  assert.strictEqual(ctx.stripMultBaseV19_('1MBABYDOGE'), 'BABYDOGE');
  assert.strictEqual(ctx.stripMultBaseV19_('100000PEPE'), 'PEPE');
  assert.strictEqual(ctx.stripMultBaseV19_('KDOGS'), 'DOGS');
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.0035, 13.20), false, 'OKX BB stock ($13.20) не должен склеиваться с Bitunix BBUSDT ($0.0035)');
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.000008, 0.008), true, '1000x множитель должен проходить проверку совместимости цен');
  assert.strictEqual(ctx.isTradfiV19_('RBLXUSDT'), true);
  assert.strictEqual(ctx.isTradfiV19_('IBITUSDT'), true);
  const volCheck = ctx.calcExtVolMapV19_('BBUSDT', 'Крипто', 0.0035, { BB: { okx: { v: 50000000, p: 13.2 }, gate: { v: 2000000, p: 0.00351 } } });
  assert.strictEqual(volCheck.sum, 2000000, 'Коллизия OKX BB должна быть отфильтрована, а Gate оставлен');
  pass('H4+H5: Multipliers, price-collision guard (BB), and TradFi set verified');
}

// Тест 18 (M1): Строгая валидация тикера и сохранение стейблов *USD -> *USDUSDT
{
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('BTC?X=1USDT'), false);
  assert.strictEqual(ctx.normalizeSymV19_('FDUSD'), 'FDUSDUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('eth/usdt'), 'ETHUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('RLUSD', { RLUSDUSDT: true }), 'RLUSDUSDT');
  pass('M1: Strict symbol regex & *USD stablecoin normalization verified');
}

// Тест 19 (ALLOUSDT): Свип ликвидности в хвосте (1 свеча выше HH + мгновенный SFP возврат телом внутрь) -> CHOP
{
  const bars = buildBarsFromPivots([0.160, 0.117, 0.152, 0.139, 0.192, 0.167, 0.176], 10, 0.001);
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: 0.1778, h: 0.1981, l: 0.1776, c: 0.1971 }); // 1 свеча выше 0.192
  bars.push({ ts: last.ts + 8 * 3600 * 1000, o: 0.1971, h: 0.2010, l: 0.1781, c: 0.1830 }); // SFP-свип и возврат ниже 0.192
  bars.push({ ts: last.ts + 12 * 3600 * 1000, o: 0.1830, h: 0.1860, l: 0.1790, c: 0.1810 });
  const res = ctx.analyze4hLuxAlgoV19_(bars, 0.1773, cfg);
  assert.strictEqual(res.status, 'CHOP', 'Свип ликвидности (1 свеча + SFP возврат) обязан отсеиваться как CHOP, получено: ' + JSON.stringify(res));
  assert(res.reason.includes('Свип ликвидности'), 'Ожидалась причина Свип ликвидности, получено: ' + res.reason);
  pass('ALLOUSDT liquidity sweep / SFP rejected:', res.reason);
}

// Тест 20 (SMC Wick-to-Body): Прокол тенью за Weak High — это Liquidity Sweep, НЕ BOS (Strong Low не двигается)
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 135, 145], 8, 0.8);
  const before = ctx.analyzeSmcTfV19_(bars, 145, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(before.dir, 'LONG');
  const strongBefore = before.strongLvl;
  const weakBefore = before.weakLvl;
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: weakBefore - 2, h: weakBefore + 5, l: weakBefore - 3, c: weakBefore - 1 });
  const after = ctx.analyzeSmcTfV19_(bars, weakBefore - 1, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(after.dir, 'LONG');
  assert.strictEqual(after.strongLvl, strongBefore, 'Свип тенью НЕ должен двигать Strong Low!');
  assert(after.weakLvl >= weakBefore + 4.9, 'Свип тенью должен расширять границу Weak High');
  assert(after.sweep && after.sweep.type === 'BSL_SWEEP', 'Должен фиксироваться BSL_SWEEP');
  pass('SMC Wick-to-Body Sweep extends Weak without moving Strong:', after.sweep.type);
}

// Тест 21 (SMC SFP): Однобарный пробой активного LuxAlgo Pivot Low + мгновенный возврат на след. свече = SSL_SFP (тренд LONG сохраняется)
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 135, 140], 8, 0.8);
  const before = ctx.analyzeSmcTfV19_(bars, 140, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(before.dir, 'LONG');
  const sl = before.pivL;
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: sl + 2, h: sl + 3, l: sl - 2, c: sl - 1 });
  bars.push({ ts: last.ts + 8 * 3600 * 1000, o: sl - 1, h: sl + 6, l: sl - 4, c: sl + 5 });
  const after = ctx.analyzeSmcTfV19_(bars, sl + 5, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(after.dir, 'LONG', 'SFP не должен разворачивать Swing-тренд!');
  assert(after.sweep && after.sweep.type === 'SSL_SFP', 'Ожидался SSL_SFP, получено: ' + JSON.stringify(after.sweep));
  pass('SMC SFP below Pivot Low keeps LONG bias:', after.sweep.type);
}

// Тест 22 (SMC CHoCH + Displacement + FVG): Истинный импульсный слом Pivot Low разворачивает Swing в SHORT
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 135, 140], 8, 0.8);
  const before = ctx.analyzeSmcTfV19_(bars, 140, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  const sl = before.pivL;
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 4 * 3600 * 1000, o: sl + 4, h: sl + 4.5, l: sl + 2, c: sl + 2.5 });
  bars.push({ ts: last.ts + 8 * 3600 * 1000, o: sl + 2.5, h: sl + 2.6, l: sl - 14, c: sl - 13 });
  bars.push({ ts: last.ts + 12 * 3600 * 1000, o: sl - 13, h: sl - 10, l: sl - 18, c: sl - 17 });
  const after = ctx.analyzeSmcTfV19_(bars, sl - 17, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(after.dir, 'SHORT', 'Истинный CHoCH должен переключить тренд в SHORT');
  assert.strictEqual(after.lastEvent, 'CHOCH');
  assert.strictEqual(after.hasDisp, true);
  assert.strictEqual(after.hasFvg, true);
  pass('SMC CHoCH with Displacement + FVG flips Swing to SHORT');
}

// Тест 23 (LuxAlgo Internal / Substructure): Внутренний откат внутри бычьего свинга и его слом вверх (Int LONG ↑ CHOCH)
{
  const bars = buildBarsFromPivots([100, 125, 112, 160, 148, 154, 142, 157], 6, 0.5);
  const res = ctx.analyzeSmcTfV19_(bars, 157, { tf: '4h', swingLen: 4, subLen: 2, poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(res.dir, 'LONG');
  assert.strictEqual(res.subDir, 'LONG', 'Ожидался слом Internal-структуры вверх, получено: ' + res.subStatus);
  assert(res.subStatus.includes('Int LONG ↑') && res.subStatus.includes('CHOCH'), 'Ожидался Int LONG ↑ CHOCH, получено: ' + res.subStatus);
  pass('LuxAlgo Internal CHoCH ↑ detected inside bullish swing:', res.subStatus);
}

// Тест 24 (SanchoDT Fake BOS + LuxAlgo MTF): 1D SHORT в Discount (<50%) + 4H сломалась в LONG -> FAKE_BOS_4H
{
  const w1Bars = buildBarsFromPivots([100, 75, 88, 50], 18, 0.5).concat(buildBarsFromPivots([50, 58], 3, 0.5));
  const d1Bars = buildBarsFromPivots([100, 75, 88, 50], 26, 0.5).concat(buildBarsFromPivots([50, 58], 4, 0.5));
  const h4Bars = buildBarsFromPivots([50, 56, 52, 60, 56, 63, 58], 10, 0.2);
  const mtf = ctx.buildBtcMtfChainV19_({ '1w': w1Bars, '1d': d1Bars, '4h': h4Bars, '1h': h4Bars, '15m': h4Bars }, 58, cfg);
  assert.strictEqual(mtf.byTf['1d'].dir, 'SHORT');
  assert.strictEqual(mtf.byTf['4h'].dir, 'LONG');
  assert.strictEqual(mtf.h4FakeBos, true, '4H LONG в 1D Discount должен помечаться как Fake BOS!');
  assert.strictEqual(mtf.masterCode, 'FAKE_BOS_4H');
  pass('SanchoDT Fake BOS detector flags counter-trend 4H in 1D Discount:', mtf.masterBadge);
}

// Тест 25 (LTF Gating + LuxAlgo MTF): Вне HTF POI -> LTF неактивен; внутри HTF POI с синхронным 1H/15m -> FULL_SYNC_POI
{
  const w1Bars = buildBarsFromPivots([100, 125, 112, 160], 18, 0.5).concat(buildBarsFromPivots([160, 152], 3, 0.5));
  const d1Bars = buildBarsFromPivots([100, 125, 112, 160], 26, 0.5).concat(buildBarsFromPivots([160, 152], 4, 0.5));
  const h4Bars = buildBarsFromPivots([100, 125, 112, 160], 14, 0.5).concat(buildBarsFromPivots([160, 152], 4, 0.5));
  const h1Bars = buildBarsFromPivots([120, 132, 125, 140], 14, 0.3).concat(buildBarsFromPivots([140, 136], 3, 0.3));
  const m15Bars = buildBarsFromPivots([120, 132, 125, 140], 22, 0.3).concat(buildBarsFromPivots([140, 136], 3, 0.3));
  const mtfOut = ctx.buildBtcMtfChainV19_({ '1w': w1Bars, '1d': d1Bars, '4h': h4Bars, '1h': h1Bars, '15m': m15Bars }, 154, cfg);
  assert.strictEqual(mtfOut.inHtfPoi, false);
  assert.strictEqual(mtfOut.ltfStatus, 'INACTIVE_OUTSIDE_POI');
  const mtfIn = ctx.buildBtcMtfChainV19_({ '1w': w1Bars, '1d': d1Bars, '4h': h4Bars, '1h': h1Bars, '15m': m15Bars }, 130, cfg);
  assert.strictEqual(mtfIn.inHtfPoi, true);
  assert.strictEqual(mtfIn.ltfStatus, 'ACTIVE_CONFIRMED');
  assert.strictEqual(mtfIn.masterCode, 'FULL_SYNC_POI');
  pass('LTF Gating rule verified (inactive outside POI -> FULL_SYNC_POI inside POI)');
}

// Тест 26 (Email POI Alert): формирование письма при появлении нового инструмента на листах 4H LONG/SHORT POI
{
  const p = ctx.buildPoiEmailPayloadV19_([
    { dir: 'LONG', sym: 'ETHUSDT', price: 2450, poiLabel: 'Fib 62% (Discount) + 4H OB', invLvl: 2300, distInvPct: 6.12, eff: 0.48, totalVol24: 1200000000 }
  ], '2026-12-24 03:20', 'BTC LuxAlgo: 1D SHORT', 'https://docs.google.com/spreadsheets/d/test');
  assert(p && p.subject.includes('ETHUSDT') && p.body.includes('ETHUSDT') && p.body.includes('2300'), 'Некорректное письмо POI: ' + JSON.stringify(p));
  assert.strictEqual(ctx.buildPoiEmailPayloadV19_([], '2026-12-24 03:20', '', ''), null);
  pass('Email POI alert payload verified:', p.subject);
}

// Тест 27 (Email Listing/Delisting Alert): формирование письма при листинге/делистинге OPEN *USDT пар Bitunix
{
  const p = ctx.buildListingEmailPayloadV19_({ changed: true, listed: ['NEWCOINUSDT'], delisted: ['OLDCOINUSDT'] }, '2026-12-24 03:20', 'https://docs.google.com/spreadsheets/d/test');
  assert(p && p.subject.includes('Листинг +1') && p.subject.includes('Делистинг -1'), 'Некорректная тема письма листинга: ' + JSON.stringify(p));
  assert(p.body.includes('NEWCOINUSDT') && p.body.includes('OLDCOINUSDT'), 'Некорректное тело письма листинга');
  assert.strictEqual(ctx.buildListingEmailPayloadV19_({ changed: false, listed: [], delisted: [] }, '2026-12-24 03:20', ''), null);
  pass('Email Listing/Delisting alert payload verified:', p.subject);
}

// Тест 28 (Карточка ПРОВЕРКА ВХОДА): 9-строчная 4H карточка + 5-TF LuxAlgo MTF с именем выбранного инструмента + проверка против тренда / ошибки
{
  const h4Bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const w1Bars = buildBarsFromPivots([100, 125, 112, 160, 152], 18, 0.5);
  const d1Bars = buildBarsFromPivots([100, 125, 112, 160, 152], 26, 0.5);
  const h1Bars = buildBarsFromPivots([120, 132, 125, 140, 134, 136], 38, 0.3);
  const barsByTf = { '1w': w1Bars, '1d': d1Bars, '4h': h4Bars, '1h': h1Bars, '15m': h1Bars };
  const cardOk = ctx.buildManualCardDataV19_('ETHUSDT', 'LONG', { price: 155, chgPct: 2.45, bv24: 50000000 }, barsByTf, cfg, {}, 'BTC LuxAlgo: 1D LONG', null);
  assert.strictEqual(cardOk.cardRows.length, 8, 'В упрощённой карточке должно быть ровно 8 главных строк (6 базовых + Ликвидность 1D и 4H)');
  assert(cardOk.cardRows[0].val.includes('В ЗОНЕ POI') && cardOk.cardRows[0].valBg === '#DCFCE7', 'Ожидался зелёный статус В ЗОНЕ POI: ' + JSON.stringify(cardOk.cardRows[0]));
  assert.strictEqual(cardOk.cardRows[3].valBg, '#FEF3C7', 'Строка уровня слома (инвалидации) должна быть подсвечена жёлтым #FEF3C7');
  assert.strictEqual(cardOk.mtf.rows.length, 5, 'Матрица MTF должна содержать 5 таймфреймов (1W→15m)');
  assert(cardOk.mtf.shortCtx.startsWith('ETHUSDT LuxAlgo:'), 'MTF должен использовать тикер инструмента, а не BTC: ' + cardOk.mtf.shortCtx);
  const cardOpp = ctx.buildManualCardDataV19_('ETHUSDT', 'SHORT', { price: 155, chgPct: 2.45, bv24: 50000000 }, barsByTf, cfg, {}, 'BTC LuxAlgo: 1D LONG', null);
  assert(cardOpp.cardRows[0].val.includes('ПРОТИВ 4H'), 'При выборе SHORT против 4H LONG должен быть статус ПРОТИВ 4H: ' + cardOpp.cardRows[0].val);
  const hRow = ctx.formatMtfRowHumanV19_(cardOk.mtf.rows[2], 2);
  assert.strictEqual(hRow.vals.length, 7, 'Упрощённая MTF строка должна содержать 7 колонок');
  assert(!hRow.vals.join(' ').includes('StructPro') && !hRow.vals.join(' ').includes('Int LONG'), 'В понятной таблице не должно быть технического жаргона StructPro / Int LONG');
  const cardErr = ctx.buildManualCardDataV19_('BTCUSDC', 'LONG', null, null, cfg, {}, 'BTC LuxAlgo: —', { verdict: '❌ ТОЛЬКО USDT-ФЬЮЧЕРСЫ', vBg: '#FEE2E2', vFc: '#991B1B', reason: 'Только USDT' });
  assert.strictEqual(cardErr.hasLink, false, 'Для не-USDT тикера не должно быть ссылки на Bitunix');
  assert.strictEqual(cardErr.cardRows[0].val, '❌ ТОЛЬКО USDT-ФЬЮЧЕРСЫ');
  pass('Manual single-instrument deep-dive card + 5-TF LuxAlgo MTF verified:', cardOk.cardRows[0].val);
}

// Тест 29 (StructPro v19.7): Детектор 1D БОКОВИКА после импульсного падения (аналог живого BTCUSDT Dec 2026)
{
  const downLeg = buildBarsFromPivots([87000, 62000, 72000, 40800], 22, 500);
  const boxPts = [40800, 51100, 46500, 48700, 42500, 47400, 44400, 49500, 47000];
  const boxLeg = buildBarsFromPivots(boxPts, 3, 400);
  const d1Bars = downLeg.concat(boxLeg);
  const w1Bars = buildBarsFromPivots([87000, 65000, 76000, 40800], 8, 800);
  const h4Bars = buildBarsFromPivots([42500, 46500, 43800, 47500, 44400, 49500, 47800], 6, 200);
  const mtf = ctx.buildBtcMtfChainV19_({ '1w': w1Bars, '1d': d1Bars, '4h': h4Bars, '1h': h4Bars, '15m': h4Bars }, 48200, cfg, 'BTC');
  assert.strictEqual(mtf.byTf['1d'].isRange, true, '1D обязан определяться как БОКОВИК (RANGE), получено: ' + JSON.stringify(mtf.byTf['1d']));
  assert.strictEqual(mtf.masterCode, 'RANGE_1D', 'Мастер-статус обязан быть RANGE_1D, получено: ' + mtf.masterCode);
  assert(mtf.masterBadge.includes('1D БОКОВИК'), 'Бейдж обязан содержать 1D БОКОВИК: ' + mtf.masterBadge);
  assert.strictEqual(mtf.h4FakeBos, false, 'При 1D БОКОВИКЕ 4H не должен ложно помечаться как FAKE BOS!');
  pass('StructPro v19.7 1D RANGE (БОКОВИК) detection + Top-Down propagation:', mtf.masterBadge);
}

// Тест 30 (StructPro v19.7): ATR-фильтр свингов отсекает мелкий шум < 1.3×ATR
{
  const noisy = buildBarsFromPivots([100, 120, 118.5, 119.8, 118.2, 119.5, 105, 130], 5, 0.5);
  const atr = ctx.calcAtr14V19_(noisy);
  const sw = ctx.extractStrictSwingsV19_(noisy, 3, 3, 1.3, atr);
  assert(sw.length >= 2 && sw.length <= 5, 'Шумовые микро-свинги < 1.3×ATR должны отсеиваться, осталось: ' + sw.length);
  pass('StructPro v19.7 ATR-prominence swing pruning verified (swings=' + sw.length + ')');
}

// Тест 31 (Свежий BOS по каждому ТФ отдельно): свежий BOS на 4H подсвечивается со своим уровнем, старый BOS и боковик — нет
{
  const freshH4 = buildBarsFromPivots([100, 125, 112, 150, 134, 154], 8, 0.5);
  const oldH4 = buildBarsFromPivots([100, 125, 112, 150, 134, 154], 8, 0.5)
    .concat(buildBarsFromPivots([154, 146, 152, 145], 4, 0.4));
  const w1 = buildBarsFromPivots([100, 125, 112, 160], 18, 0.5).concat(buildBarsFromPivots([160, 152], 3, 0.5));
  const d1 = buildBarsFromPivots([100, 125, 112, 160], 26, 0.5).concat(buildBarsFromPivots([160, 152], 4, 0.5));
  const mtfFresh = ctx.buildBtcMtfChainV19_({ '1w': w1, '1d': d1, '4h': freshH4, '1h': oldH4, '15m': oldH4 }, 153, cfg, 'ETHUSDT');
  assert.strictEqual(mtfFresh.byTf['4h'].isFreshBos, true, 'Свежий BOS на 4H должен подсвечиваться: ' + JSON.stringify(mtfFresh.byTf['4h']));
  assert.strictEqual(mtfFresh.byTf['4h'].freshBosDir, 'LONG');
  assert(mtfFresh.byTf['4h'].freshBosLvl > 0 && mtfFresh.byTf['4h'].freshBosAgo <= 3, 'Уровень и возраст свежего BOS на 4H должны быть корректны');
  assert.strictEqual(mtfFresh.byTf['1h'].isFreshBos, false, 'Устаревший BOS на 1H не должен помечаться как свежий');
  assert(mtfFresh.freshBosBadge.includes('4H ↑ @'), 'Сводный бейдж должен содержать 4H ↑ @ уровень: ' + mtfFresh.freshBosBadge);
  pass('Per-TF fresh BOS detection & badge verified:', mtfFresh.freshBosBadge);
}

// Тест 32 (CHoCH != BOS): свежий разворотный CHoCH (0–1 бар назад) НИКОГДА не должен ложно подсвечиваться как BOS
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 135, 140], 8, 0.8);
  const before = ctx.analyzeSmcTfV19_(bars, 140, { tf: '1w', swingLen: 5, internalLen: 3, minorLen: 2, strictLR: 3, minSwingAtr: 1.2, freshBosBars: 1 });
  const sl = before.pivL;
  const last = bars[bars.length - 1];
  bars.push({ ts: last.ts + 7 * 86400 * 1000, o: sl + 2, h: sl + 2.5, l: sl - 15, c: sl - 14 });
  const after = ctx.analyzeSmcTfV19_(bars, sl - 14, { tf: '1w', swingLen: 5, internalLen: 3, minorLen: 2, strictLR: 3, minSwingAtr: 1.2, freshBosBars: 1 });
  assert.strictEqual(after.dir, 'SHORT');
  assert.strictEqual(after.lastEvent, 'CHOCH', 'Разворот против тренда должен быть CHOCH, получено: ' + after.lastEvent);
  assert.strictEqual(after.isFreshBos, false, 'CHoCH НИКОГДА не должен помечаться как isFreshBos!');
  pass('CHoCH is never mislabeled as fresh BOS');
}

// Тест 33 (Порог свежести 1W): BOS 2 бара назад на 1W (> freshBosBars=1) НЕ подсвечивается как свежий
{
  const w1Stale = buildBarsFromPivots([100, 125, 112, 150, 134, 156], 8, 0.5)
    .concat([
      { ts: 1799000000000, o: 156, h: 157, l: 153, c: 155 },
      { ts: 1799604800000, o: 155, h: 156, l: 152, c: 154 }
    ]);
  const res = ctx.analyzeSmcTfV19_(w1Stale, 154, { tf: '1w', swingLen: 5, internalLen: 3, minorLen: 2, strictLR: 3, minSwingAtr: 1.2, freshBosBars: 1 });
  assert.strictEqual(res.lastEvent, 'BOS');
  assert(res.barsSinceEvent >= 2, 'Ожидался возраст BOS >= 2, получено: ' + res.barsSinceEvent);
  assert.strictEqual(res.isFreshBos, false, 'BOS 2+ баров назад на 1W не должен подсвечиваться как свежий!');
  pass('Stale 1W BOS (>=2 bars ago) is not highlighted as fresh (ago=' + res.barsSinceEvent + ')');
}

// 34. Боковая панель в стиле TradingView (Sidebar.html + watchlist toggle + строгий *USDT фильтр)
{
  const sidebarPath = path.join(__dirname, '..', 'apps_script', 'Sidebar.html');
  assert(fs.existsSync(sidebarPath), 'Отсутствует файл apps_script/Sidebar.html');
  const html = fs.readFileSync(sidebarPath, 'utf8');
  assert(html.includes('data-tab="long"'), 'Нет вкладки Лонг в Sidebar.html');
  assert(html.includes('data-tab="short"'), 'Нет вкладки Шорт в Sidebar.html');
  assert(html.includes('data-tab="watch"'), 'Нет вкладки Посмотреть в Sidebar.html');
  assert(html.includes('data-tab="all"'), 'Нет вкладки Все в Sidebar.html');
  assert(html.includes('ArrowDown') && html.includes('ArrowUp'), 'Нет клавиатурного переключения ↑/↓ в Sidebar.html');
  assert(html.includes('getSidebarDataV195') && html.includes('selectSidebarSymbolV195') && html.includes('setSidebarBucketV195'), 'Несовпадение RPC-вызовов в Sidebar.html');
  assert(html.includes('id="fSource"') && html.includes('id="fVol"') && html.includes('id="fMarket"') && html.includes('id="fMove"'), 'Нет быстрых фильтров в Sidebar.html');
  assert(html.includes('id="mLongBtn"') && html.includes('id="mShortBtn"') && html.includes('id="mWatchBtn"'), 'Нет кнопок переноса по вкладкам в Sidebar.html');

  let wl = ctx.toggleWatchlistListV19_([], 'BTCUSDT');
  assert.strictEqual(wl.join(','), 'BTCUSDT');
  wl = ctx.toggleWatchlistListV19_(wl, 'ETHUSDT');
  assert.strictEqual(wl.join(','), 'ETHUSDT,BTCUSDT');
  wl = ctx.toggleWatchlistListV19_(wl, 'BTCUSDC'); // не *USDT — должен игнорироваться
  assert.strictEqual(wl.join(','), 'ETHUSDT,BTCUSDT');
  wl = ctx.toggleWatchlistListV19_(wl, 'BTCUSDT'); // повторный клик удаляет
  assert.strictEqual(wl.join(','), 'ETHUSDT');
  pass('TradingView-style Sidebar.html (4 tabs + move buttons + 4 quick filters) verified');
}

// 35. Перенос инструментов между вкладками Лонг / Шорт / Посмотреть (setSidebarBucketMapV19_)
{
  let m = ctx.setSidebarBucketMapV19_({}, 'BTCUSDT', 'long');
  assert.strictEqual(m.BTCUSDT, 'long');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'short'); // перенос из Лонг в Шорт
  assert.strictEqual(m.BTCUSDT, 'short');
  m = ctx.setSidebarBucketMapV19_(m, 'ETHUSDT', 'watch');
  assert.strictEqual(m.ETHUSDT, 'watch');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDC', 'long'); // не *USDT — игнор
  assert.strictEqual(m.BTCUSDC, undefined);
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'short'); // повторное нажатие снимает метку
  assert.strictEqual(m.BTCUSDT, undefined);
  assert.strictEqual(m.ETHUSDT, 'watch');
  m = ctx.setSidebarBucketMapV19_(m, 'ETHUSDT', 'none');
  assert.strictEqual(m.ETHUSDT, undefined);
  pass('Sidebar multi-bucket move (Long / Short / Watch / Clear) & strict *USDT guard work');
}

// 36. Расширенная зона 4H OB/FVG (45–92%) в воронках + счётчики ожидания POI/BOS в A2
{
  const st = {
    st: 'ACTIVE', dir: 'LONG', eff: 0.52, atr: 2.0, chain: 'L:100 → H:140 → L:120 → H:200',
    impLow: 100, impHigh: 200, invLvl: 100,
    obLo: 108, obHi: 112, fvgLo: 151, fvgHi: 155
  };
  // 90% откат (вне 50–88%, но в 45–92%) с касанием 4H OB -> попадает в IN_POI
  const hitObDeep = ctx.evaluateLivePoiFromStateV19_(st, 110, cfg);
  assert.strictEqual(hitObDeep.status, 'IN_POI');
  assert(hitObDeep.poiLabel.includes('4H OB'), 'Ожидали 4H OB на 90% откате: ' + hitObDeep.poiLabel);

  // 47% откат (вне 50–88%, но в 45–92%) с касанием 4H FVG -> попадает в IN_POI
  const hitFvgShallow = ctx.evaluateLivePoiFromStateV19_(st, 153, cfg);
  assert.strictEqual(hitFvgShallow.status, 'IN_POI');
  assert(hitFvgShallow.poiLabel.includes('4H FVG'), 'Ожидали 4H FVG на 47% откате: ' + hitFvgShallow.poiLabel);

  // 90% откат БЕЗ OB/FVG -> остаётся вне IN_POI
  const stNoOb = Object.assign({}, st, { obLo: null, obHi: null, fvgLo: null, fvgHi: null });
  const missNoOb = ctx.evaluateLivePoiFromStateV19_(stNoOb, 110, cfg);
  assert.strictEqual(missNoOb.status, 'STRUCT_WAIT_POI');

  // 95% откат (>92%) даже рядом с OB -> НЕ попадает в IN_POI
  const stVeryDeep = Object.assign({}, st, { obLo: 103, obHi: 106 });
  const miss95 = ctx.evaluateLivePoiFromStateV19_(stVeryDeep, 105, cfg);
  assert.strictEqual(miss95.status, 'STRUCT_WAIT_POI');

  // Проверяем наличие счётчиков «ждут POI / ждут BOS» в коде шапки A2
  assert(code.includes('ждут POI ') && code.includes('ждут BOS '), 'Нет счётчиков ожидания POI/BOS в A2');
  pass('Extended 4H OB/FVG zone (45–92%) & A2 wait-POI/wait-BOS pipeline counters verified');
}

// 37. Списки «Ждут BOS» и «Ждут POI» в поиске/фильтрах боковой панели
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  assert(html.includes('value="wait_bos"') && html.includes('value="wait_poi"'), 'Нет опций wait_bos / wait_poi в фильтре Sidebar.html');
  const packed = ctx.packSidebarPipelineV19_(
    [{ sym: 'ETHUSDT', dir: 'LONG', price: 3200, retrace: 38, inv: '3050.0 (4.7%)', eff: 0.44 }, { sym: 'BTCUSDC', dir: 'LONG', price: 90000, retrace: 30, inv: '', eff: 0.5 }],
    [{ sym: 'SOLUSDT', dir: 'SHORT', price: 145, retrace: null, inv: '155.0 (6.9%)', eff: 0.51 }]
  );
  const unpacked = ctx.unpackSidebarPipelineV19_(packed);
  assert.strictEqual(unpacked.waitPoi.length, 1);
  assert.strictEqual(unpacked.waitPoi[0].sym, 'ETHUSDT');
  assert.strictEqual(unpacked.waitPoi[0].dir, 'LONG');
  assert.strictEqual(unpacked.waitPoi[0].retrace, 38);
  assert.strictEqual(unpacked.waitBos.length, 1);
  assert.strictEqual(unpacked.waitBos[0].sym, 'SOLUSDT');
  assert.strictEqual(unpacked.waitBos[0].dir, 'SHORT');
  pass('Sidebar wait_bos & wait_poi filter + compact pipeline packing verified');
}

// 38. Расчёт дневного % изменения строго от закрытия дневного бара 00:00 UTC (как в TradingView) + UTC-закрытие 1D
{
  const DAY_MS = 86400000;
  const H4_MS = 4 * 3600000;
  const today00 = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  // 1) 4H свечи: последняя закрытая свеча вчера (20:00 UTC) имеет close = 100, сегодняшняя (00:00 UTC) open = 100.1
  const bars4h = [
    { ts: today00 - 2 * H4_MS, o: 96, h: 99, l: 95, c: 98 },
    { ts: today00 - H4_MS, o: 98, h: 101, l: 97, c: 100 },
    { ts: today00, o: 100.1, h: 104, l: 99.5, c: 103 }
  ];
  const ref4h = ctx.extractUtcDayRefFromBarsV19_(bars4h, today00 + 5 * 3600000);
  assert.strictEqual(ref4h, 100, 'Ожидали закрытие 20:00–00:00 UTC = 100');
  const pct = ctx.calcUtcDayChgPctV19_(102.75, ref4h, -1.5);
  assert(Math.abs(pct - 2.75) < 1e-6, 'Ожидали +2.75% от 00:00 UTC, получили ' + pct);

  // 2) parseClosedBarsV19_ для 1D строго отбрасывает незакрытый текущий дневной бар (>= 00:00 UTC)
  const raw1d = JSON.stringify({
    code: 0,
    data: [
      { time: today00 - DAY_MS, open: 95, high: 101, low: 94, close: 100 },
      { time: today00, open: 100, high: 105, low: 99, close: 103 }
    ]
  });
  const closed1d = ctx.parseClosedBarsV19_(raw1d, 1440);
  assert.strictEqual(closed1d.length, 1, 'Текущий незакрытый UTC 1D бар должен отбрасываться');
  assert.strictEqual(closed1d[0].c, 100);
  assert.strictEqual(ctx.extractUtcDayRefFromBarsV19_(closed1d, today00 + 3600000), 100);
  pass('UTC 00:00 daily bar close & TradingView-style daily % change verified');
}

// 39. Стресс-тест «🎯 ПРОВЕРКА ВХОДА» + нормализация тикеров TradingView/OKX/KuCoin + кнопка полного обновления в панели
{
  assert.strictEqual(ctx.normalizeSymV19_('BTCUSDT.P'), 'BTCUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('BITUNIX:ETHUSDT.P'), 'ETHUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('ETH-USDT-SWAP'), 'ETHUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('SOL_USDT_PERP'), 'SOLUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('XBTUSDTM'), 'BTCUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('BTCUSDC'), 'BTCUSDC');
  assert.strictEqual(ctx.normalizeSymV19_('FDUSD'), 'FDUSDUSDT');

  const html = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  assert(code.includes('function refreshAllFromSidebarV195()'), 'Нет RPC refreshAllFromSidebarV195 в Код.js');
  assert(html.includes('refreshAllFromSidebarV195()'), 'Нет вызова refreshAllFromSidebarV195 в Sidebar.html');
  assert(!code.includes('Цена LIVE / Изм. 24ч'), 'Осталась устаревшая подпись Цена LIVE / Изм. 24ч');
  assert(code.includes('Цена LIVE / Изм. день UTC'), 'Нет обновлённой подписи Цена LIVE / Изм. день UTC');

  const assertCleanCard = (card, label) => {
    assert.strictEqual(card.cardRows.length, 8, label + ': должно быть 8 строк');
    for (const r of card.cardRows) {
      for (const f of [r.param, r.val, r.exp]) {
        const s = String(f);
        assert(!/(NaN|undefined|Infinity)/.test(s), label + ' битая ячейка: ' + s);
      }
    }
    if (card.mtf && Array.isArray(card.mtf.rows)) {
      for (const m of card.mtf.rows) {
        const s = JSON.stringify(m);
        assert(!/(NaN|Infinity)/.test(s), label + ' битый MTF: ' + s);
      }
    }
  };

  // 1) Нулевой ATR (200 плоских свечей)
  const flatBars = Array.from({ length: 200 }, (_, i) => ({ ts: 1700000000000 + i * 14400000, o: 1.5, h: 1.5, l: 1.5, c: 1.5 }));
  assertCleanCard(ctx.buildManualCardDataV19_('FLATUSDT', 'LONG', { price: 1.5, chgPct: 0, bv24: 0 }, { '1w': flatBars, '1d': flatBars, '4h': flatBars, '1h': flatBars, '15m': flatBars }, cfg, {}, '', null), 'flat');

  // 2) Микро-цена 1e-6 (мем-коин)
  const microBars = buildBarsFromPivots([0.0000010, 0.0000013, 0.00000115, 0.0000016, 0.00000135, 0.0000019, 0.0000016], 10, 0.00000001);
  assertCleanCard(ctx.buildManualCardDataV19_('1000PEPEUSDT', 'LONG', { price: 0.00000158, chgPct: 4.2, bv24: 15000000 }, { '4h': microBars }, cfg, {}, 'BTC', null), 'micro');

  // 3) Пустые бары (новый листинг) + NaN в тикере
  assertCleanCard(ctx.buildManualCardDataV19_('NEWUSDT', 'SHORT', { price: 0, chgPct: NaN, bv24: NaN }, {}, cfg, {}, '', null), 'empty');

  pass('Manual check stress-test invariants + TV/OKX/KuCoin ticker normalization + full sidebar refresh verified');
}

// 40. Регрессия AAPLUSDT: 1D SHORT + 4H LONG (контр-тренд) отсекается 1D-фильтром и предупреждает в ПРОВЕРКА ВХОДА
{
  const d1ShortBars = buildBarsFromPivots([362, 342, 355, 325], 22, 1.2).concat(buildBarsFromPivots([325, 345], 6, 1.0));
  const h4LongBounce = buildBarsFromPivots([318, 330, 324, 341, 336, 346, 341], 10, 0.4);
  const d1Bias = ctx.analyze1dBiasForScanV19_(d1ShortBars, 345);
  assert.strictEqual(d1Bias.dir, 'SHORT', 'Ожидался дневной тренд 1D SHORT: ' + JSON.stringify(d1Bias));
  assert.strictEqual(ctx.isCounterTrend1dV19_('LONG', d1Bias), true, '4H LONG против 1D SHORT обязан помечаться как контр-тренд!');
  assert.strictEqual(ctx.isCounterTrend1dV19_('SHORT', d1Bias), false, '4H SHORT по тренду 1D SHORT не должен отсекаться');
  assert.strictEqual(ctx.isCounterTrend1dV19_('LONG', { dir: 'RANGE', isRange: true }), false, 'При 1D боковике 4H не должен отсекаться');
  assert.strictEqual(ctx.isCounterTrend1dV19_('LONG', { dir: 'NONE', isRange: false }), false, 'При нехватке данных 1D (NONE) 4H не должен отсекаться');

  const cardLong = ctx.buildManualCardDataV19_('AAPLUSDT', 'LONG', { price: 345.09, chgPct: 0.8, bv24: 5000000 }, { '1w': d1ShortBars, '1d': d1ShortBars, '4h': h4LongBounce, '1h': h4LongBounce, '15m': h4LongBounce }, cfg, {}, 'BTC', null);
  assert(cardLong.cardRows[0].val.includes('ПРОТИВ 1D') && cardLong.cardRows[0].valBg === '#FEE2E2', 'Для AAPLUSDT LONG при 1D SHORT должно быть красное предупреждение ПРОТИВ 1D: ' + JSON.stringify(cardLong.cardRows[0]));

  const cardShort = ctx.buildManualCardDataV19_('AAPLUSDT', 'SHORT', { price: 345.09, chgPct: 0.8, bv24: 5000000 }, { '1w': d1ShortBars, '1d': d1ShortBars, '4h': h4LongBounce, '1h': h4LongBounce, '15m': h4LongBounce }, cfg, {}, 'BTC', null);
  assert(cardShort.cardRows[0].val.includes('1D SHORT') && cardShort.cardRows[0].val.includes('ОТКАТЕ'), 'Для AAPLUSDT SHORT при 1D SHORT + 4H откате должно быть пояснение про откат 4H: ' + JSON.stringify(cardShort.cardRows[0]));
  pass('AAPLUSDT 1D-vs-4H Top-Down counter-trend filter & manual card warning verified:', cardLong.cardRows[0].val);
}

// 41. Ускорение переключения инструментов: 15m кэш MTF + vol7Override + отсутствие flush/внешних бирж на клик + очередь в Sidebar
{
  const t1 = 1798114205000;
  const t2 = t1 + 60000; // внутри той же 15-минутной свечи
  const t3 = t1 + 960000; // следующая 15-минутная свеча
  assert.strictEqual(ctx.buildManualMtfCacheKeyV19_('ETHUSDT', t1, cfg), ctx.buildManualMtfCacheKeyV19_('ETHUSDT', t2, cfg));
  assert.notStrictEqual(ctx.buildManualMtfCacheKeyV19_('ETHUSDT', t1, cfg), ctx.buildManualMtfCacheKeyV19_('ETHUSDT', t3, cfg));

  const dummySnap = { h4State: { st: 'ACTIVE' }, mtf: { rows: [] }, cachedPrice: 100 };
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(dummySnap, 100.5), true, 'При движении <0.8% кэш должен переиспользоваться');
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(dummySnap, 101.0), false, 'При движении >=0.8% кэш должен обновляться');

  // Проверка precomputed + vol7Override в buildManualCardDataV19_
  const bars4h = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const h4State = ctx.extract4hStructureStateV19_(bars4h, cfg);
  const h4Res = ctx.evaluateLivePoiFromStateV19_(h4State, 155, cfg);
  const mtf = ctx.buildBtcMtfChainV19_({ '1w': bars4h, '1d': bars4h, '4h': bars4h, '1h': bars4h, '15m': bars4h }, 155, cfg, 'SOLUSDT');
  const fastCard = ctx.buildManualCardDataV19_('SOLUSDT', 'LONG', { price: 155, chgPct: 3.1, bv24: 10000000, vol7Override: 250000000, precomputed: { h4Res, mtf } }, {}, cfg, {}, 'BTC LuxAlgo: 1D LONG', null);
  assert(fastCard.cardRows[0].val.includes('В ЗОНЕ POI'), 'Precomputed 4H POI должен работать идентично');
  assert(fastCard.cardRows[1].exp.includes('$250M'), 'vol7Override должен отображаться в карточке: ' + fastCard.cardRows[1].exp);

  // Статические проверки: на клике в runManualCheckV19_ нет синхронного fetchExternalVolsV19_ и SpreadsheetApp.flush()
  const manualFnBody = code.slice(code.indexOf('function runManualCheckV19_'), code.indexOf('function ensureLiveTabV19_'));
  assert(!manualFnBody.includes('fetchExternalVolsV19_'), 'В runManualCheckV19_ не должно быть синхронного fetchExternalVolsV19_!');
  assert(!manualFnBody.includes('SpreadsheetApp.flush()'), 'В runManualCheckV19_ не должно быть блокирующего SpreadsheetApp.flush()!');

  const html = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  assert(html.includes('syncInFlight') && html.includes('pendingSync'), 'В Sidebar.html должна быть очередь запросов syncInFlight/pendingSync');
  pass('Fast-switch 15m MTF cache, vol7Override, no-flush/no-ext-API on click, and sidebar queue verified');
}

// ---------- TEST 42: 1D и 4H ликвидность (BSL/SSL, EQH/EQL, PDH/PDL, wick sweep, 1-bar SFP, истинный пробой ≠ sweep) ----------
{
  const mkBar = (o, h, l, c, i) => ({ t: 1700000000000 + i * 14400000, o, h, l, c, v: 1000 });

  // 1) 1D SSL wick sweep: свинг-лоу на 100.0, затем закол вниз до 98.8 и закрытие выше 100.0
  const d1Bars = [
    mkBar(108, 110, 106, 107, 0),
    mkBar(107, 108, 104, 105, 1),
    mkBar(105, 106, 102, 103, 2),
    mkBar(103, 104, 100.0, 101.5, 3), // Swing L @ 100.0 (pivotLR=2 -> confirmIdx=5)
    mkBar(101.5, 105, 101.2, 104.5, 4),
    mkBar(104.5, 109, 104.0, 108.5, 5),
    mkBar(108.5, 112.0, 107.0, 111.0, 6), // Swing H @ 112.0 (untouched BSL)
    mkBar(111.0, 111.5, 107.5, 108.0, 7),
    mkBar(108.0, 108.5, 104.0, 104.5, 8),
    mkBar(104.5, 105.0, 101.0, 102.0, 9),
    mkBar(102.0, 103.5, 98.8, 101.8, 10)  // Wick sweep SSL @ 100.0 (low 98.8 < 100.0, close 101.8 >= 100.0)
  ];
  const r1d = ctx.analyzeLiquidityTfV19_(d1Bars, 102.5, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: true });
  assert.strictEqual(r1d.ok, true, '1D ликвидность должна рассчитаться');
  assert.strictEqual(r1d.swept, true, 'На 1D должен определиться SSL sweep');
  assert.strictEqual(r1d.sweep.side, 'SSL', 'Сторона снятия должна быть SSL');
  assert.strictEqual(r1d.sweep.barsAgo, 0, 'Снятие произошло на последней закрытой свече');
  assert(r1d.nearestBsl && r1d.nearestBsl.kind === 'PDH' && r1d.nearestBsl.lvl === 103.5, 'Ближайший нетронутый BSL магнит на 1D должен быть актуальный вчерашний PDH @ 103.5: ' + JSON.stringify(r1d.nearestBsl));
  assert.strictEqual(r1d.untouchedBslCount, 2, 'Должны учитываться только актуальный PDH (103.5) и Swing H (112), без позавчерашнего PDH: ' + r1d.untouchedBslCount);
  const fmt1d = ctx.formatLiquidityCardRowV19_(r1d, '1D');
  assert(fmt1d.val.includes('✅ ДА — сняли SSL (снизу)') && fmt1d.valBg === '#DCFCE7', 'Неверный формат SSL sweep: ' + JSON.stringify(fmt1d));

  // 2) 4H BSL EQH sweep: два равных максимума ~200.0 и затем снятие сверху
  const h4Eqh = [
    mkBar(190, 192, 189, 191, 0),
    mkBar(191, 195, 190, 194, 1),
    mkBar(194, 198, 193, 197, 2),
    mkBar(197, 200.0, 196, 198, 3),   // Swing H #1 @ 200.0
    mkBar(198, 199, 195, 196, 4),
    mkBar(196, 197, 193, 194, 5),
    mkBar(194, 195, 191, 192, 6),
    mkBar(192, 193, 188.0, 190, 7),   // Swing L @ 188.0 (untouched SSL)
    mkBar(190, 194, 189, 193, 8),
    mkBar(193, 197, 192, 196, 9),
    mkBar(196, 200.1, 195, 198, 10),  // Swing H #2 @ 200.1 -> EQH @ 200.1
    mkBar(198, 199, 195, 196, 11),
    mkBar(196, 197, 194, 195, 12),
    mkBar(195, 196, 193, 194, 13),
    mkBar(194, 198, 193, 197, 14),
    mkBar(197, 202.0, 196.5, 198.5, 15) // Wick sweep EQH @ 200.1
  ];
  const r4hEqh = ctx.analyzeLiquidityTfV19_(h4Eqh, 197.5, { tf: '4h', pivotLR: 3, lookbackBars: 8, includePrevBar: false });
  assert.strictEqual(r4hEqh.swept, true, 'На 4H должен определиться BSL EQH sweep');
  assert.strictEqual(r4hEqh.sweep.side, 'BSL', 'Сторона снятия должна быть BSL');
  assert.strictEqual(r4hEqh.sweep.kind, 'EQH', 'При совпадении EQH должен иметь приоритет над Swing H: ' + JSON.stringify(r4hEqh.sweep));
  assert(r4hEqh.nearestSsl && r4hEqh.nearestSsl.lvl <= 188.1, 'Нетронутый SSL магнит должен быть ~188.0');
  const fmt4h = ctx.formatLiquidityCardRowV19_(r4hEqh, '4H');
  assert(fmt4h.val.includes('✅ ДА — сняли BSL (сверху)') && fmt4h.valBg === '#FEE2E2', 'Неверный формат BSL sweep: ' + JSON.stringify(fmt4h));

  // 3) 1-bar SFP (закрытие за уровнем и мгновенный возврат на следующей свече)
  const sfpBars = d1Bars.slice(0, 10).concat([
    mkBar(102.0, 102.5, 98.5, 99.2, 10),  // 1-е закрытие ниже 100.0
    mkBar(99.2, 103.0, 99.0, 102.4, 11)   // возврат и закрытие выше 100.0 (SFP_1BAR)
  ]);
  const rSfp = ctx.analyzeLiquidityTfV19_(sfpBars, 102.5, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rSfp.swept, true, '1-bar SFP должен считаться валидным снятием');
  assert.strictEqual(rSfp.sweep.sweepType, 'SFP_1BAR', 'Тип снятия должен быть SFP_1BAR: ' + JSON.stringify(rSfp.sweep));

  // 4) Истинный пробой (2 подряд закрытия за уровнем) НЕ должен считаться снятием
  const breakoutBars = d1Bars.slice(0, 10).concat([
    mkBar(102.0, 102.2, 98.5, 99.0, 10),
    mkBar(99.0, 99.5, 96.5, 97.2, 11)
  ]);
  const rBrk = ctx.analyzeLiquidityTfV19_(breakoutBars, 97.0, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rBrk.swept, false, '2 закрытия ниже уровня — это истинный пробой, а не снятие: ' + JSON.stringify(rBrk.sweep));

  // 5) Проверка наличия строк Ликвидность 1D и 4H в карточке buildManualCardDataV19_
  const cardLiq = ctx.buildManualCardDataV19_('BTCUSDT', 'LONG', { price: 102.5, chgPct: 1.2, bv24: 1e8 }, { '1d': d1Bars, '4h': h4Eqh, '1w': d1Bars, '1h': h4Eqh, '15m': h4Eqh }, cfg, {}, 'BTC', null);
  assert.strictEqual(cardLiq.cardRows.length, 8, 'В карточке должно быть 8 строк');
  assert(cardLiq.cardRows[6].param.includes('Ликвидность 1D') && cardLiq.cardRows[6].val.includes('ДА — сняли SSL'), 'Строка 7 должна показывать снятие SSL 1D: ' + JSON.stringify(cardLiq.cardRows[6]));
  assert(cardLiq.cardRows[7].param.includes('Ликвидность 4H') && cardLiq.cardRows[7].val.includes('ДА — сняли BSL'), 'Строка 8 должна показывать снятие BSL 4H: ' + JSON.stringify(cardLiq.cardRows[7]));

  // 6) Защита от ложного EQH (если между двумя максимумами уровень уже пробивали закрытием) и повторного свипа старого уровня
  const brokenEqhBars = [
    mkBar(90, 92, 89, 91, 0), mkBar(91, 95, 90, 94, 1), mkBar(94, 100.0, 93, 98, 2),
    mkBar(98, 99, 95, 96, 3), mkBar(96, 97, 94, 95, 4),
    mkBar(95, 115, 94, 112, 5), mkBar(112, 114, 106, 108, 6), // пробой выше 100.0 между двумя свингами
    mkBar(108, 109, 96, 97, 7), mkBar(97, 98, 93, 94, 8), mkBar(94, 97, 92, 95, 9),
    mkBar(95, 100.1, 94, 98, 10), mkBar(98, 99, 95, 96, 11), mkBar(96, 97, 94, 95, 12),
    mkBar(95, 101.5, 94.5, 98.5, 13) // свип Swing H #2 @ 100.1 — НЕ должен помечаться как EQH
  ];
  const rBrokenEqh = ctx.analyzeLiquidityTfV19_(brokenEqhBars, 98.5, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rBrokenEqh.swept, true, 'Свип Swing H #2 должен определиться');
  assert.strictEqual(rBrokenEqh.sweep.kind, 'Swing H', 'Пробитый ранее максимум не должен образовывать ложный EQH: ' + JSON.stringify(rBrokenEqh.sweep));

  // 7) Микро-прокол (< 0.05% и < 0.05×ATR) НЕ должен считаться снятием ликвидности
  const microPierceBars = d1Bars.slice(0, 10).concat([
    mkBar(102.0, 103.5, 99.98, 101.8, 10) // прокол всего 0.02 ниже 100.0 (< 0.05% и < 0.05×ATR)
  ]);
  const rMicro = ctx.analyzeLiquidityTfV19_(microPierceBars, 102.0, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rMicro.swept, false, 'Микро-прокол (<0.05% / <0.05×ATR) должен отсеиваться как тиковый шум: ' + JSON.stringify(rMicro.sweep));

  // 8) Внутридневной фильтр 1D магнитов: если сегодня на 4H уже прокололи вчерашний PDH (103.5), он НЕ должен оставаться в нетронутых 1D магнитах
  const rIntra = ctx.analyzeLiquidityTfV19_(d1Bars, 102.5, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: true, intradayHigh: 104.2, intradayLow: 101.0 });
  assert(rIntra.nearestBsl && rIntra.nearestBsl.kind === 'Swing H' && rIntra.nearestBsl.lvl === 112.0, 'Уже снятый сегодня на 4H PDH (103.5) должен исключаться из 1D магнитов, уступая Swing H 112.0: ' + JSON.stringify(rIntra.nearestBsl));

  pass('1D & 4H Liquidity Pools (BSL/SSL, EQH/EQL, PDH/PDL), Sweeps vs true breakouts, intraday magnet filter, and card rows verified');
}

// ---------- TEST 43 (S1-01): getMultFactorV19_ + unitPrice comparison + no fail-open + no intra-exchange mixing ----------
{
  assert.strictEqual(ctx.getMultFactorV19_('1000CAT'), 1e3);
  assert.strictEqual(ctx.getMultFactorV19_('10000CAT'), 1e4);
  assert.strictEqual(ctx.getMultFactorV19_('100000PEPE'), 1e5);
  assert.strictEqual(ctx.getMultFactorV19_('1MBABYDOGE'), 1e6);
  assert.strictEqual(ctx.getMultFactorV19_('KDOGS'), 1e3);
  assert.strictEqual(ctx.getMultFactorV19_('ON'), 1);

  // Ложная 1000x-склейка ONUSDT ($0.075, 1x) vs акция ON ($69.00, 1x) -> false
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.075, 69.0, 1, 1), false, 'ONUSDT ($0.075) не должен склеиваться с акцией ON ($69.00)');
  // Корректная 10x-связка 1000CATUSDT ($0.00119, 1000x) vs 10000CATUSDTM ($0.0119, 10000x) -> true
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.00119, 0.0119, 1e3, 1e4), true, '1000CAT vs 10000CAT должны совпадать по unitPrice');
  // Запрет fail-open при нулевой/невалидной цене внешней биржи
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.075, 0), false, 'Fail-open при pExt=0 запрещён');
  assert.strictEqual(ctx.isPriceCompatibleV19_(0.075, Infinity), false, 'Fail-open при pExt=Infinity запрещён');

  // Проверка защиты от смешивания внутри одной биржи (Bitget 1000CATUSDT + акция CATUSDT)
  let putCalled = false;
  const mockCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: () => null,
        getAll: () => ({}),
        putAll: () => { putCalled = true; }
      })
    },
    UrlFetchApp: {
      fetchAll: (reqs) => reqs.map((r, i) => {
        if (i === 2) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              data: [
                { symbol: '1000CATUSDT', quoteVolume: '5000000', lastPr: '0.00119' },
                { symbol: 'CATUSDT', quoteVolume: '80000000', lastPr: '589.08' }
              ]
            })
          };
        }
        if (i === 4) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              data: [
                { symbol: '10000CATUSDTM', turnoverOf24h: '3000000', lastTradePrice: '0.0119' }
              ]
            })
          };
        }
        return { getResponseCode: () => 500, getContentText: () => '' };
      })
    }
  });
  vm.runInContext(code, mockCtx);
  const extRes = mockCtx.fetchExternalVolsV19_(true);
  assert.strictEqual(putCalled, true);
  assert.strictEqual(extRes.okCount, 2);
  const catVol = mockCtx.calcExtVolMapV19_('1000CATUSDT', 'Крипто', 0.00119, extRes.map);
  assert.strictEqual(catVol.sum, 8000000, '1000CATUSDT должен получить Bitget 5M + KuCoin 10000CAT 3M = 8M, без акции CAT 80M: ' + JSON.stringify(catVol));
  const stockCatVol = mockCtx.calcExtVolMapV19_('CATUSDT', 'Крипто', 589.08, extRes.map);
  assert.strictEqual(stockCatVol.sum, 80000000, 'CATUSDT ($589) должен получить только 80M: ' + JSON.stringify(stockCatVol));

  pass('S1-01: unitPrice multiplier matching, ON false-merge guard, no fail-open, and intra-exchange isolation verified');
}

// ---------- TEST 44 (S1-02): fetchExternalVolsV19_ per-request fallback + no caching of empty data: [] ----------
{
  let cachedCount = 0;
  const fallbackCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: () => null,
        getAll: () => ({}),
        putAll: () => { cachedCount++; }
      })
    },
    UrlFetchApp: {
      fetchAll: () => { throw new Error('Simulated timeout on one host'); },
      fetch: (url) => {
        if (url.includes('okx.com')) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              data: [{ instId: 'BTC-USDT-SWAP', last: '100000', volCcy24h: '50' }]
            })
          };
        }
        throw new Error('Other host down');
      }
    }
  });
  vm.runInContext(code, fallbackCtx);
  const rFallback = fallbackCtx.fetchExternalVolsV19_(true);
  assert.strictEqual(rFallback.okCount, 1, 'Поштучный fallback обязан спасти рабочую биржу OKX');
  assert.strictEqual(cachedCount, 1);
  const btcExt = fallbackCtx.calcExtVolMapV19_('BTCUSDT', 'Крипто', 100000, rFallback.map);
  assert.strictEqual(btcExt.sum, 5000000);

  let emptyCached = false;
  const emptyCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: () => null,
        getAll: () => ({}),
        putAll: () => { emptyCached = true; }
      })
    },
    UrlFetchApp: {
      fetchAll: (reqs) => reqs.map((r, i) => ({
        getResponseCode: () => 200,
        getContentText: () => (i === 1 ? '[]' : JSON.stringify({ data: [] }))
      }))
    }
  });
  vm.runInContext(code, emptyCtx);
  const rEmpty = emptyCtx.fetchExternalVolsV19_(true);
  assert.strictEqual(rEmpty.okCount, 0, 'Пустой ответ data: [] не должен инкрементировать okCount');
  assert.strictEqual(emptyCached, false, 'Пустая карта объёмов НЕ должна кэшироваться!');

  pass('S1-02: fetchAll per-request fallback and empty data: [] no-cache guard verified');
}

// ---------- TEST 45 (S1-03, S1-06): candle dedup by ts, code null/"", k==null, Infinity, firstPosNumV19_ ----------
{
  assert.strictEqual(ctx.firstPosNumV19_('0', '1.25', '2.0'), 1.25, 'Строковый "0" должен пропускаться к "1.25"');
  assert.strictEqual(ctx.firstPosNumV19_('0', '', '0.000'), 0);
  assert.strictEqual(ctx.firstPosNumV19_(Infinity, '3.5', '4.0'), 3.5);

  for (const bad of [{ code: null, data: [] }, { code: '', data: [] }, { code: '   ', data: [] }]) {
    let threw = false;
    try { ctx.parseClosedBarsV19_(JSON.stringify(bad), 240); } catch (e) { threw = true; }
    assert.strictEqual(threw, true, 'Ожидалась ошибка при bad code: ' + JSON.stringify(bad));
  }

  const rawDup = JSON.stringify({
    code: 0,
    data: [
      null,
      { time: 1700000000000, open: 100, high: 105, low: 99, close: 102 },
      { time: 1700000000000, open: 100, high: 108, low: 98, close: 106 }, // дубликат ts — остаётся последний
      { time: 1700014400000, open: 106, high: Infinity, low: 104, close: 107 }, // Infinity отсеивается
      { time: 1700028800000, open: 107, high: 110, low: 105, close: 109 }
    ]
  });
  const parsed = ctx.parseClosedBarsV19_(rawDup, 240);
  assert.strictEqual(parsed.length, 2, 'Дубликат ts, null и Infinity должны корректно обрабатываться: ' + JSON.stringify(parsed));
  assert.strictEqual(parsed[0].c, 106, 'При дубликате ts должна сохраняться последняя запись');
  assert.strictEqual(parsed[1].ts, 1700028800000);

  pass('S1-03+S1-06: candle dedup, bad code/null/Infinity rejection, and firstPosNumV19_ verified');
}

// ---------- TEST 46 (S1-04): utcRefUpdated = true on restore from cachedStates + isFinite in calcUtcDayChgPctV19_ ----------
{
  assert.strictEqual(ctx.calcUtcDayChgPctV19_(Infinity, 100, 2.5), 2.5);
  assert.strictEqual(ctx.calcUtcDayChgPctV19_(105, 0, NaN), 0);
  assert.strictEqual(ctx.calcUtcDayChgPctV19_(105, 100, 0), 5);

  const scanBody = code.slice(code.indexOf('function run4hPoiScanV19_'), code.indexOf('function buildPoiEmailPayloadV19_'));
  assert(
    /if\s*\(!utcRefMap\[item\.sym\]\s*&&\s*cSt\.utcRef\s*>\s*0\)\s*\{\s*utcRefMap\[item\.sym\]\s*=\s*cSt\.utcRef;\s*utcRefUpdated\s*=\s*true;/.test(scanBody),
    'При восстановлении utcRefMap из cSt.utcRef обязан выставляться utcRefUpdated = true!'
  );

  pass('S1-04: utcRefUpdated restore flag and calcUtcDayChgPctV19_ isFinite guards verified');
}

// ---------- TEST 47 (S3B-06): analyzeLiquidityTfV19_ with lp=0 / Infinity + JSON round-trip ----------
{
  const mk = (o, h, l, c, i) => ({ t: 1700000000000 + i * 14400000, o, h, l, c, v: 1000 });
  const badBars = Array.from({ length: 12 }, (_, i) => mk(0, 0, 0, 0, i));
  const rZero = ctx.analyzeLiquidityTfV19_(badBars, 0, { tf: '1d', pivotLR: 2 });
  assert.strictEqual(rZero.ok, false, 'При lp=0 и битых свечах должен возвращаться ok: false');
  const fmtZero = ctx.formatLiquidityCardRowV19_(JSON.parse(JSON.stringify(rZero)), '1D');
  assert(!/(NaN|Infinity)/.test(fmtZero.exp));

  const validBars = [
    mk(108, 110, 106, 107, 0), mk(107, 108, 104, 105, 1), mk(105, 106, 102, 103, 2),
    mk(103, 104, 100, 101.5, 3), mk(101.5, 105, 101.2, 104.5, 4), mk(104.5, 109, 104, 108.5, 5),
    mk(108.5, 112, 107, 111, 6), mk(111, 111.5, 107.5, 108, 7), mk(108, 108.5, 104, 104.5, 8),
    mk(104.5, 105, 101, 102, 9), mk(102, 103.5, 98.8, 101.8, 10)
  ];
  const rInf = ctx.analyzeLiquidityTfV19_(validBars, Infinity, { tf: '1d', pivotLR: 2 });
  assert.strictEqual(rInf.ok, true, 'При lp=Infinity должен использоваться валидный lastClose');
  const rtInf = JSON.parse(JSON.stringify(rInf));
  const fmtInf = ctx.formatLiquidityCardRowV19_(rtInf, '1D');
  assert(!/(NaN|Infinity)/.test(fmtInf.exp) && !/(NaN|Infinity)/.test(fmtInf.shortTargets));

  // Ручной битый объект после JSON-сериализации (distPct: null) не должен падать на .toFixed(1)
  const fmtNullDist = ctx.formatLiquidityCardRowV19_({
    ok: true, tf: '1d', lookbackBars: 5, swept: false, sweep: null,
    nearestBsl: { kind: 'PDH', lvl: 105, distPct: null },
    nearestSsl: { kind: 'PDL', lvl: 95, distPct: undefined }
  }, '1D');
  assert(!fmtNullDist.exp.includes('0.0%') && fmtNullDist.exp.includes('+—, PDH') && fmtNullDist.exp.includes('-—, PDL'), 'При distPct=null/undefined оба магнита обязаны выводить —: ' + fmtNullDist.exp);

  pass('S3B-06: liquidity lp=0/Infinity & JSON round-trip .toFixed(1) safety verified');
}

// ---------- TEST 48 (S1-10): отсутствие жёстких диапазонов D4:D2500 / A4:A2500 и очистка при vals.length === 0 ----------
{
  assert(!code.includes('D4:D2500'), 'Обнаружен жёсткий диапазон D4:D2500 в Код.js!');
  assert(!code.includes('A4:A2500'), 'Обнаружен жёсткий диапазон A4:A2500 в Код.js!');
  const writeLiveBody = code.slice(code.indexOf('function writeLiveMarketSheetV19_'), code.indexOf('function cleanupAndOrderTabsV19_'));
  assert(writeLiveBody.includes('clearContent()') && writeLiveBody.includes('clearConditionalFormatRules()'), 'writeLiveMarketSheetV19_ должен очищать строки и правила при vals.length === 0');
  pass('S1-10: dynamic sheet ranges (no D4:D2500/A4:A2500) and empty live-sheet cleanup verified');
}

// ---------- TEST 49 (S4-01, S4-02, S4-03, S4-06): единый ScriptLock, порядок setupAndRunV195, coalesce в onEditV195, lock в selectSidebarSymbolV195 ----------
{
  assert(!code.includes('getDocumentLock('), 'Все мутирующие точки входа должны использовать единый ScriptLock (без getDocumentLock)!');

  for (const fnName of ['resetSettingsMenuV195', 'checkManualEntriesMenuV195', 'clearManualEntriesMenuV195']) {
    const start = code.indexOf('function ' + fnName);
    const body = code.slice(start, start + 600);
    assert(body.includes('getScriptLock()'), fnName + ' должен использовать LockService.getScriptLock()');
  }

  const setupStart = code.indexOf('function setupAndRunV195');
  const setupEnd = code.indexOf('function scan4hPoiMenuV195');
  const setupBody = code.slice(setupStart, setupEnd);
  assert(setupBody.indexOf('deleteTrigger(') < setupBody.indexOf('run4hPoiScanV19_'), 'setupAndRunV195 должен пересоздавать триггеры ДО холодного скана (защита от 6-мин таймаута GAS)');
  assert.strictEqual((setupBody.match(/cleanupAndOrderTabsV19_\(/g) || []).length, 1, 'В setupAndRunV195 должен быть только 1 вызов cleanupAndOrderTabsV19_');

  const onEditStart = code.indexOf('function onEditV195');
  const onEditEnd = code.indexOf('function toggleWatchlistListV19_');
  const onEditBody = code.slice(onEditStart, onEditEnd);
  assert(onEditBody.includes('tryLock(10000)'), 'onEditV195 должен ждать lock не менее 10000ms');
  assert(onEditBody.includes('afterKey !== handledKey'), 'onEditV195 должен перечитывать B2:D2 после выполнения (coalescing)');

  const selStart = code.indexOf('function selectSidebarSymbolV195');
  const selEnd = code.indexOf('function refreshAllFromSidebarV195');
  const selBody = code.slice(selStart, selEnd);
  assert(selBody.indexOf('tryLock(8000)') < selBody.indexOf('ensureManualTabV19_'), 'selectSidebarSymbolV195 должен вызывать ensureManualTabV19_ строго ПОСЛЕ tryLock');
  assert(selBody.indexOf('tryLock(8000)') < selBody.indexOf('setActiveSheet('), 'selectSidebarSymbolV195 должен переключать вкладку строго ПОСЛЕ tryLock');

  pass('S4-01+S4-02+S4-03+S4-06: unified ScriptLock, trigger ordering, onEdit coalescing, and selectSidebarSymbol lock order verified');
}

// ---------- TEST 50 (S5-01): явное целевое состояние корзины (explicit), отказ при !locked и проброс ошибки записи ----------
{
  // 1) setSidebarBucketMapV19_ с explicit=true (идемпотентная установка без нежелательного toggle)
  let m = ctx.setSidebarBucketMapV19_({}, 'BTCUSDT', 'long', true);
  assert.strictEqual(m.BTCUSDT, 'long');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'long', true);
  assert.strictEqual(m.BTCUSDT, 'long', 'При explicit=true повторная запись long НЕ должна снимать метку');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'short', { explicit: true });
  assert.strictEqual(m.BTCUSDT, 'short');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'none', true);
  assert.strictEqual(m.BTCUSDT, undefined, 'explicit none обязан удалять ключ');
  m = ctx.setSidebarBucketMapV19_(m, 'BTCUSDT', 'none', true);
  assert.strictEqual(m.BTCUSDT, undefined);

  // 2) setSidebarBucketV195: штатная запись при locked=true, отказ без мутации при !locked и проброс ошибки setProperty
  const store = {};
  let lockAllowed = true;
  let throwOnSave = false;
  let releaseCount = 0;
  let setPropCount = 0;
  const bucketCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => lockAllowed,
        releaseLock: () => { releaseCount++; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
        setProperty: (k, v) => {
          if (throwOnSave) throw new Error('Quota exceeded');
          setPropCount++;
          store[k] = String(v);
        }
      })
    }
  });
  vm.runInContext(code, bucketCtx);

  const r1 = bucketCtx.setSidebarBucketV195('BTCUSDT', 'long', true);
  assert.strictEqual(r1.BTCUSDT, 'long');
  assert.strictEqual(releaseCount, 1);
  // Повторный explicit 'long' остаётся идемпотентным в PropertiesService
  const r2 = bucketCtx.setSidebarBucketV195('BTCUSDT', 'long', true);
  assert.strictEqual(r2.BTCUSDT, 'long');
  const r3 = bucketCtx.setSidebarBucketV195('ETHUSDT', 'watch', { explicit: true });
  assert.strictEqual(r3.BTCUSDT, 'long');
  assert.strictEqual(r3.ETHUSDT, 'watch');
  assert.strictEqual(store.WATCHLIST_V19, 'ETHUSDT');

  // При !locked обязан выбрасывать ошибку и НЕ изменять PropertiesService
  const snapBeforeLockFail = store.SIDEBAR_BUCKETS_V19;
  const writesBeforeLockFail = setPropCount;
  lockAllowed = false;
  let lockThrew = false;
  try {
    bucketCtx.setSidebarBucketV195('BTCUSDT', 'none', true);
  } catch (e) {
    lockThrew = true;
  }
  assert.strictEqual(lockThrew, true, 'При !locked setSidebarBucketV195 обязан выбрасывать ошибку');
  assert.strictEqual(setPropCount, writesBeforeLockFail, 'При !locked запись в PropertiesService запрещена');
  assert.strictEqual(store.SIDEBAR_BUCKETS_V19, snapBeforeLockFail, 'Данные корзин при !locked не должны изменяться');

  // При сбое PropertiesService.setProperty ошибка обязана пробрасываться клиенту, а lock — освобождаться
  lockAllowed = true;
  throwOnSave = true;
  const releasesBeforeSaveErr = releaseCount;
  let saveThrew = false;
  try {
    bucketCtx.setSidebarBucketV195('SOLUSDT', 'short', true);
  } catch (e) {
    saveThrew = /Quota exceeded/.test(String(e));
  }
  assert.strictEqual(saveThrew, true, 'saveSidebarBucketsV19_ обязан пробрасывать ошибку записи');
  assert.strictEqual(releaseCount, releasesBeforeSaveErr + 1, 'Lock должен освобождаться в finally при ошибке записи');

  pass('S5-01: explicit bucket state, fail-closed tryLock guard, and save error propagation verified');
}

// ---------- TEST 51 (S5-02, S5-03, S5-04, S5-06 + S5-01/S5-05/S5-16): VM-тест клиентского JS из Sidebar.html ----------
{
  const sidebarHtml = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  const scriptMatch = sidebarHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(scriptMatch && scriptMatch[1], 'Не найден блок <script> в Sidebar.html');
  const sidebarJs = scriptMatch[1] + '\n;this.__state = state;';
  // Проверка синтаксиса клиентского JS
  new vm.Script(sidebarJs, { filename: 'Sidebar.html' });

  const els = {};
  const docListeners = {};
  function mkEl(tag, id) {
    const classes = new Set();
    const listeners = {};
    const el = {
      id: id || '',
      tagName: String(tag || 'DIV').toUpperCase(),
      textContent: '',
      _innerHTML: '',
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) {
        this._innerHTML = String(v);
        if (v === '') this.children = [];
      },
      _cls: '',
      get className() { return this._cls; },
      set className(v) {
        this._cls = String(v || '');
        classes.clear();
        this._cls.split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
      },
      value: '',
      disabled: false,
      href: '',
      dataset: {},
      style: {},
      children: [],
      classList: {
        add: (c) => { classes.add(c); el._cls = Array.from(classes).join(' '); },
        remove: (c) => { classes.delete(c); el._cls = Array.from(classes).join(' '); },
        toggle: (c, force) => {
          const on = (force === undefined) ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c); else classes.delete(c);
          el._cls = Array.from(classes).join(' ');
          return on;
        },
        contains: (c) => classes.has(c)
      },
      addEventListener: (ev, fn) => {
        if (!listeners[ev]) listeners[ev] = [];
        listeners[ev].push(fn);
      },
      appendChild: (child) => {
        if (child && child._isFrag) child.children.forEach(c => el.children.push(c));
        else if (child) el.children.push(child);
      },
      focus: () => { doc.activeElement = el; },
      select: () => {},
      scrollIntoView: () => {}
    };
    return el;
  }

  const tabs = ['long', 'short', 'watch', 'all'].map(t => {
    const b = mkEl('BUTTON', 'tab_' + t);
    b.dataset.tab = t;
    return b;
  });
  const doc = {
    activeElement: mkEl('DIV', 'list'),
    getElementById: (id) => {
      if (!els[id]) els[id] = mkEl(id === 'searchInput' ? 'INPUT' : 'DIV', id);
      return els[id];
    },
    createElement: (tag) => mkEl(tag, ''),
    createDocumentFragment: () => ({
      _isFrag: true,
      children: [],
      appendChild(c) { this.children.push(c); }
    }),
    querySelector: (sel) => {
      const listChildren = (els.list && els.list.children) || [];
      if (sel === '#list .row.selected') return listChildren.find(r => r.classList.contains('selected')) || null;
      const m = sel.match(/^#list \.row\[data-idx="(\d+)"\]$/);
      if (m) return listChildren.find(r => String(r.dataset.idx) === m[1]) || null;
      return null;
    },
    querySelectorAll: (sel) => (sel === '.tab' ? tabs : []),
    addEventListener: (ev, fn) => {
      if (!docListeners[ev]) docListeners[ev] = [];
      docListeners[ev].push(fn);
    }
  };

  let timerSeq = 0;
  const timers = new Map();
  const rpcCalls = [];
  function makeRunner(onSuccess, onFailure) {
    return {
      withSuccessHandler: (fn) => makeRunner(fn, onFailure),
      withFailureHandler: (fn) => makeRunner(onSuccess, fn),
      getSidebarDataV195: (...args) => { rpcCalls.push({ method: 'getSidebarDataV195', args, onSuccess, onFailure }); },
      selectSidebarSymbolV195: (...args) => { rpcCalls.push({ method: 'selectSidebarSymbolV195', args, onSuccess, onFailure }); },
      setSidebarBucketV195: (...args) => { rpcCalls.push({ method: 'setSidebarBucketV195', args, onSuccess, onFailure }); },
      refreshAllFromSidebarV195: (...args) => { rpcCalls.push({ method: 'refreshAllFromSidebarV195', args, onSuccess, onFailure }); }
    };
  }

  const sbCtx = vm.createContext({
    console,
    document: doc,
    google: { script: { run: makeRunner(null, null) } },
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    encodeURIComponent
  });
  vm.runInContext(sidebarJs, sbCtx);
  const st = sbCtx.__state;

  // Стартовый loadData() отправил getSidebarDataV195
  assert.strictEqual(rpcCalls.length, 1);
  assert.strictEqual(rpcCalls.shift().method, 'getSidebarDataV195');

  // 1) S5-03: applyData(null) и applyData(undefined) не падают с TypeError
  assert.doesNotThrow(() => sbCtx.applyData(null), 'applyData(null) не должен бросать исключение');
  assert.doesNotThrow(() => sbCtx.applyData(undefined), 'applyData(undefined) не должен бросать исключение');
  assert.strictEqual(st.all.length, 0);

  // 2) S5-04 + S5-05: escHtml экранирует XSS-символы, applyData фильтрует не-*USDT, статус показывает livePricesOk=false и utcSyncedCount=0
  const escaped = sbCtx.escHtml('<img src=x onerror="alert(1)">&\'');
  assert.strictEqual(escaped, '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;');

  sbCtx.applyData({
    all: [
      { sym: 'SYM1USDT', price: 10, chg: 1.5, vol: 30000000 },
      { sym: 'SYM2USDT', price: 20, chg: -2.1, vol: 20000000 },
      { sym: 'SYM3USDT', price: 30, chg: 0.4, vol: 10000000 },
      { sym: '<script>evil()</script>USDT', price: 1, chg: 0, vol: 99999999 },
      { sym: 'BTCUSDC', price: 90000, chg: 0, vol: 99999999 }
    ],
    shorts: [{ sym: 'SYM2USDT', price: 20, poiLabel: '4H OB', retrace: 65, inv: '22', eff: 0.5 }],
    buckets: { SYM2USDT: 'long', BAD_XSS: 'watch' },
    livePricesOk: false,
    utcSyncedCount: 0
  });
  assert.strictEqual(st.all.length, 3, 'Клиентская валидация обязана отсеять XSS и не-*USDT тикеры');
  assert(els.statusTxt.textContent.includes('LIVE API недоступен') && els.statusTxt.textContent.includes('% дня: кэш листа'),
    'S5-05: статус обязан предупреждать о livePricesOk=false и utcSyncedCount=0: ' + els.statusTxt.textContent);

  // Прямая проверка экранирования item.sym внутри renderList (defense-in-depth)
  st.filtered.push({ sym: '<svg onload="x">', price: 1, chg: 0, vol: 1 });
  sbCtx.renderList();
  const xssRowHtml = els.list.children[els.list.children.length - 1].innerHTML;
  assert(!xssRowHtml.includes('<svg') && xssRowHtml.includes('&lt;svg onload=&quot;x&quot;&gt;'),
    'renderList обязан экранировать item.sym через escHtml: ' + xssRowHtml);
  sbCtx.rebuildFiltered(false);

  // 3) S5-06: приоритет направления в getDirHintForSym (SYM2USDT в ручной корзине long И в 4H SHORT POI)
  st.tab = 'short';
  assert.strictEqual(sbCtx.getDirHintForSym('SYM2USDT'), 'SHORT', 'На вкладке short обязан возвращаться SHORT даже при ручной корзине long');
  st.tab = 'long';
  assert.strictEqual(sbCtx.getDirHintForSym('SYM2USDT'), 'LONG');
  st.tab = 'all';
  assert.strictEqual(sbCtx.getDirHintForSym('SYM2USDT'), 'SHORT', 'На вкладке all автоматический 4H POI должен быть приоритетнее ручной корзины');

  // 4) S5-02: гонка scheduleAutoSync + syncToSheet (клик SYM1 -> клик SYM2 -> ArrowDown SYM3, завершение RPC #1 до 200ms)
  sbCtx.rebuildFiltered(false); // filtered = [SYM1USDT, SYM2USDT, SYM3USDT]
  rpcCalls.length = 0;
  timers.clear();

  sbCtx.selectIndex(0, true, true);  // стартует RPC #1 (SYM1USDT)
  assert.strictEqual(rpcCalls.length, 1);
  const rpc1 = rpcCalls.shift();
  assert.strictEqual(rpc1.args[0], 'SYM1USDT');

  sbCtx.selectIndex(1, true, true);  // в полёте -> SYM2USDT в очередь
  sbCtx.selectIndex(2, true, false); // ArrowDown на SYM3USDT -> scheduleAutoSync
  assert.strictEqual(st.selectedSym, 'SYM3USDT');

  // RPC #1 завершается раньше 200ms
  rpc1.onSuccess({ ok: true, sym: 'SYM1USDT' });
  assert.strictEqual(rpcCalls.length, 1, 'Должен сразу отправиться запрос для актуальной пары SYM3USDT');
  const rpc2 = rpcCalls.shift();
  assert.strictEqual(rpc2.args[0], 'SYM3USDT', 'Таблица НЕ должна оставаться на устаревшей SYM2USDT');
  rpc2.onSuccess({ ok: true, sym: 'SYM3USDT' });
  assert.strictEqual(els.statusTxt.textContent, '✅ Открыт в таблице: SYM3USDT');

  // 5) S5-01 (клиент): сериализованная очередь assignBucket/cycleBucket + явный target + откат в withFailureHandler
  rpcCalls.length = 0;
  sbCtx.cycleBucket('SYM1USDT'); // '' -> 'watch' (RPC B1 в полёте)
  sbCtx.cycleBucket('SYM1USDT'); // 'watch' -> 'long' (в очереди pendingBuckets)
  assert.strictEqual(st.buckets.SYM1USDT, 'long');
  assert.strictEqual(rpcCalls.length, 1, 'Второй запрос корзины не должен уходить параллельно первому');
  const bRpc1 = rpcCalls.shift();
  assert.deepStrictEqual(bRpc1.args, ['SYM1USDT', 'watch', true]);
  bRpc1.onSuccess({ SYM1USDT: 'watch', SYM2USDT: 'long' });
  assert.strictEqual(rpcCalls.length, 1, 'После завершения B1 обязан отправиться B2 из очереди');
  const bRpc2 = rpcCalls.shift();
  assert.deepStrictEqual(bRpc2.args, ['SYM1USDT', 'long', true]);
  assert.strictEqual(st.buckets.SYM1USDT, 'long', 'Оптимистичное состояние не должно мигать старым ответом B1');
  bRpc2.onSuccess({ SYM1USDT: 'long', SYM2USDT: 'long' });

  // Снятие метки нажатием L отправляет явный 'none', а при ошибке откатывает обратно в 'long'
  sbCtx.assignBucket('SYM1USDT', 'long');
  assert.strictEqual(st.buckets.SYM1USDT, undefined);
  const bRpcFail = rpcCalls.shift();
  assert.deepStrictEqual(bRpcFail.args, ['SYM1USDT', 'none', true]);
  bRpcFail.onFailure(new Error('Lock busy'));
  assert.strictEqual(st.buckets.SYM1USDT, 'long', 'При ошибке RPC состояние корзины обязано откатиться к подтверждённому');
  assert(els.statusTxt.textContent.includes('Lock busy'));

  // 6) S5-16: модификаторы Cmd/Ctrl/Alt не перехватываются глобальным keydown
  rpcCalls.length = 0;
  st.selectedSym = 'SYM3USDT';
  let prevented = false;
  (docListeners.keydown || []).forEach(fn => fn({ key: 'f', metaKey: true, ctrlKey: false, altKey: false, preventDefault: () => { prevented = true; } }));
  assert.strictEqual(prevented, false, 'Cmd+F не должен перехватываться горячими клавишами сайдбара');
  assert.strictEqual(st.buckets.SYM3USDT, undefined);
  assert.strictEqual(rpcCalls.length, 0);

  pass('S5-02+S5-03+S5-04+S5-06 (+S5-01/S5-05/S5-16): Sidebar.html VM tests passed');
}

// ---------- TEST 52 (S2-01): 1-барный SFP-прокол impHigh в хвосте после отбоя >= 1.5*ATR сохраняет STRUCT_WAIT_BOS ----------
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 152], 10, 0.8);
  const last = bars[bars.length - 1];
  const h4Ms = 4 * 3600 * 1000;
  // Отбой от POI >= 1.5*ATR
  bars.push({ ts: last.ts + h4Ms, o: 152, h: 170, l: 151, c: 168 });
  // 1-барный SFP-прокол выше impHigh (~185.8), но закрытие обратно внутри (172)
  bars.push({ ts: last.ts + 2 * h4Ms, o: 168, h: 186.5, l: 167, c: 172 });
  // Слив обратно в район 55% отката
  bars.push({ ts: last.ts + 3 * h4Ms, o: 172, h: 173, l: 154, c: 155 });
  const res = ctx.analyze4hLuxAlgoV19_(bars, 155, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_BOS', 'SFP-прокол impHigh тенью не должен сбрасывать WAIT_BOS обратно в IN_POI: ' + JSON.stringify(res));
  pass('S2-01: 1-bar SFP wick above impHigh preserves STRUCT_WAIT_BOS:', res.poiLabel);
}

// ---------- TEST 53 (S2-02): инвертированная цепочка H:80 -> L:68 -> H:100 -> L:112 -> H:150 отклоняется в CHOP ----------
{
  const h4Ms = 4 * 3600 * 1000;
  let t = 1700000000000;
  const bars = [];
  const pushB = (o, h, l, c) => { bars.push({ ts: t, o, h, l, c }); t += h4Ms; };
  // 5 баров слева от H:80
  for (let i = 0; i < 6; i++) pushB(72, 74, 70, 73);
  pushB(78, 80, 77, 79); // Pivot H:80
  for (let i = 0; i < 5; i++) pushB(76, 77, 74, 75);
  pushB(69, 71, 68, 70); // Pivot L:68
  for (let i = 0; i < 4; i++) pushB(75, 78, 74, 77);
  pushB(88, 96, 94, 95); // l=94 < 95 гарантирует, что H:100 не станет PL
  pushB(98, 100, 95, 99); // Pivot H:100 (l=95 < 96 гарантирует, что следующие 5 баров не станут PL)
  for (let i = 0; i < 5; i++) pushB(97, 99, 96, 98);
  // Резкий гэп вверх -> Pivot L:112 (выше предыдущего Pivot H:100!)
  for (let i = 0; i < 5; i++) pushB(118, 121, 116, 120);
  pushB(114, 116, 112, 115); // Pivot L:112 > H:100
  for (let i = 0; i < 5; i++) pushB(120, 124, 118, 123);
  pushB(147, 150, 145, 149); // Pivot H:150
  for (let i = 0; i < 6; i++) pushB(132, 136, 130, 134);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 130, cfg);
  assert.strictEqual(res.status, 'CHOP', 'Инвертированная структура с HL >= prev HH должна отклоняться в CHOP: ' + JSON.stringify(res));
  assert(res.chain && res.chain.includes('H:100') && res.chain.includes('L:112'), 'Тест должен реально проверять инверсию H:100 -> L:112: ' + JSON.stringify(res));
  pass('S2-02: inverted swing chain (HL >= prev HH) rejected as CHOP:', res.reason);
}

// ---------- TEST 54 (S2-03): пробой свежего bounceInv на последующей закрытой 4H свече возвращает BROKEN ----------
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 152], 10, 0.8);
  const last = bars[bars.length - 1];
  const h4Ms = 4 * 3600 * 1000;
  // Отбой от POI -> формируется свежий bounceInv ~ 151.0 (выше старого HL 131.2)
  bars.push({ ts: last.ts + h4Ms, o: 152, h: 170, l: 151, c: 168 });
  // Следующая закрытая 4H свеча прокалывает свежий bounceInv (142 < 151), но остаётся выше старого HL (131.2)
  bars.push({ ts: last.ts + 2 * h4Ms, o: 168, h: 169, l: 142, c: 148 });
  const res = ctx.analyze4hLuxAlgoV19_(bars, 155, cfg);
  assert.strictEqual(res.status, 'BROKEN', 'Пробой свежего bounceInv обязан возвращать BROKEN: ' + JSON.stringify(res));
  assert(res.invLvl >= 149 && res.invLvl <= 153, 'invLvl должен быть свежим bounceInv (~151): ' + res.invLvl);
  pass('S2-03: subsequent closed-bar break of bounceInv returns BROKEN:', 'invLvl=' + res.invLvl);
}

// ---------- TEST 55 (S2-04): maxConsec >= 2 не затирается sfpPeak + 1-я полнотелая пробойная свеча в хвосте WAIT_BOS != SFP ----------
{
  // 1) 1-я полнотелая пробойная свеча в хвосте WAIT_BOS (закрылась выше sw[3]) остаётся WAIT_BOS, а не CHOP (SFP)
  const waitBars = buildBarsFromPivots([100, 125, 112, 150, 132, 175, 156, 168], 10, 0.5);
  const wl = waitBars[waitBars.length - 1];
  waitBars.push({ ts: wl.ts + 4 * 3600 * 1000, o: 168, h: 184, l: 167, c: 182 }); // 1-е закрытие выше ~175.5
  const rWait = ctx.analyze4hLuxAlgoV19_(waitBars, 181, cfg);
  assert.strictEqual(rWait.status, 'STRUCT_WAIT_BOS', '1-я полнотелая пробойная свеча в хвосте не должна помечаться как SFP: ' + JSON.stringify(rWait));

  // 2) Подтверждённый BOS (maxConsec >= 2) не затирается одиночной тенью на пике выше уровня с закрытием внутри
  const bosBars = buildBarsFromPivots([100, 125, 112, 150, 132, 158, 144], 10, 0.8);
  let peakIdx = -1, peakH = -Infinity;
  for (let i = 0; i < bosBars.length; i++) {
    if (bosBars[i].h > peakH) { peakH = bosBars[i].h; peakIdx = i; }
  }
  // На самом пике делаем тень выше 150.80 с закрытием <= 150.80, но ДО этого было >= 2 последовательных закрытий выше 150.80
  bosBars[peakIdx - 2].c = 153; bosBars[peakIdx - 2].o = 151; bosBars[peakIdx - 2].h = 154; bosBars[peakIdx - 2].l = 150;
  bosBars[peakIdx - 1].c = 155; bosBars[peakIdx - 1].o = 153; bosBars[peakIdx - 1].h = 156; bosBars[peakIdx - 1].l = 152;
  bosBars[peakIdx].o = 154; bosBars[peakIdx].h = Math.max(peakH, 165); bosBars[peakIdx].l = 149.5; bosBars[peakIdx].c = 150.0;
  const rBos = ctx.analyze4hLuxAlgoV19_(bosBars, 146, cfg);
  assert.notStrictEqual(rBos.status, 'CHOP', 'Подтверждённый maxConsec>=2 BOS не должен затираться тенью sfpPeak: ' + JSON.stringify(rBos));

  pass('S2-04: confirmed maxConsec>=2 BOS survives sfpPeak & 1st breakout bar stays STRUCT_WAIT_BOS');
}

// ---------- TEST 56 (S2-05): динамический пересчёт priceInBox / RANGE без инвалидации дневного кэша D1_BIAS_V19_ ----------
{
  const downLeg = buildBarsFromPivots([87000, 62000, 72000, 40800], 22, 500);
  const boxLeg = buildBarsFromPivots([40800, 51100, 46500, 48700, 42500, 47400, 44400, 49500, 47000], 3, 400);
  const d1Bars = downLeg.concat(boxLeg);
  const cachedInside = ctx.analyze1dBiasForScanV19_(d1Bars, 48200);
  assert.strictEqual(cachedInside.isRange, true, 'Внутри 1D-коробки (48200) должно быть isRange=true');
  assert.strictEqual(cachedInside.dir, 'RANGE');
  assert.strictEqual(cachedInside.rangeCondMet, true, 'Кэш D1_BIAS_V19_ обязан сохранять параметры коробки');

  // После JSON round-trip (как из CacheService) смена livePrice на выход из коробки (56000) снимает RANGE
  const rt = JSON.parse(JSON.stringify(cachedInside));
  const exited = ctx.resolveD1BiasForPriceV19_(rt, 56000);
  assert.strictEqual(exited.isRange, false, 'При выходе цены (56000) из 1D-коробки RANGE должен сниматься');
  assert.notStrictEqual(exited.dir, 'RANGE');
  // Возврат внутрь коробки снова включает RANGE
  const reentered = ctx.resolveD1BiasForPriceV19_(rt, 47000);
  assert.strictEqual(reentered.isRange, true);
  assert.strictEqual(reentered.dir, 'RANGE');

  // Статическая проверка использования resolveD1BiasForPriceV19_ в run4hPoiScanV19_
  const scanBody = code.slice(code.indexOf('function run4hPoiScanV19_'), code.indexOf('function buildPoiEmailPayloadV19_'));
  assert(scanBody.includes('resolveD1BiasForPriceV19_(d1BiasMap[item.sym], item.price)'), 'run4hPoiScanV19_ обязан пересчитывать RANGE через resolveD1BiasForPriceV19_');

  pass('S2-05: D1_BIAS_V19_ livePrice RANGE/priceInBox recomputation verified');
}

// ---------- TEST 57 (S2-06, S2-07; S3A-06 отложен на Волну 2B): сохранение глубокого 4H FVG + порог отбоя 45% OB/FVG ----------
{
  // 1) S2-06: глубокий 4H FVG (в зоне 45–92%) не перезаписывается верхним мелким FVG
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 165], 10, 0.5);
  let impStart = -1, impEnd = -1, lowP = Infinity, highP = -Infinity;
  for (let i = 0; i < bars.length; i++) {
    if (i >= 30 && i <= 50 && bars[i].l < lowP) { lowP = bars[i].l; impStart = i; }
    if (i >= 45 && i <= 60 && bars[i].h > highP) { highP = bars[i].h; impEnd = i; }
  }
  // FVG #1 глубокий (в районе 48–52% отката импульса ~131.5 -> ~185.5, середина ~158.5)
  const g1 = impStart + 4;
  bars[g1 - 2].h = 157.0;
  bars[g1 - 1].l = 157.0; bars[g1 - 1].h = 161.0; bars[g1 - 1].o = 157.5; bars[g1 - 1].c = 160.5;
  bars[g1].l = 160.5;
  // Делаем так, чтобы свечи между g1 и g2 не митигировали FVG #1
  for (let m = g1 + 1; m < bars.length; m++) {
    bars[m].l = Math.max(bars[m].l, 162.0);
  }
  // FVG #2 верхний (в районе 15–20% отката)
  const g2 = impEnd - 1;
  bars[g2 - 2].h = 175.0;
  bars[g2 - 1].l = 175.0; bars[g2 - 1].h = 178.0; bars[g2 - 1].o = 175.5; bars[g2 - 1].c = 177.5;
  bars[g2].l = 178.0;
  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'ACTIVE', 'Состояние должно быть ACTIVE: ' + JSON.stringify(st));
  assert(Array.isArray(st.fvgs) && st.fvgs.length >= 2, 'В состоянии должен сохраняться массив активных FVG: ' + JSON.stringify(st.fvgs));
  const resDeepFvg = ctx.evaluateLivePoiFromStateV19_(st, 159.0, cfg);
  assert.strictEqual(resDeepFvg.status, 'IN_POI', 'Цена внутри глубокого FVG #1 должна попадать в IN_POI: ' + JSON.stringify(resDeepFvg));
  assert.strictEqual(resDeepFvg.hitFvg, true);

  // 2) S2-07: отбой >= 1.5*ATR от FVG на откате 47% (вне Fib 50%, но внутри OB/FVG 45–92%) -> WAIT_BOS
  const bars47 = bars.slice();
  const l47 = bars47[bars47.length - 1];
  // Глубокий FVG на 157.0..160.5 (~46–52% отката от 185.5 к 131.5). Заходим тенью до 160.2 (~47%) и отскакиваем >= 1.5*ATR
  bars47.push({ ts: l47.ts + 4 * 3600 * 1000, o: 163, h: 175, l: 160.2, c: 174 });
  const st47 = ctx.extract4hStructureStateV19_(bars47, cfg);
  assert.strictEqual(st47.st, 'WAIT_BOS', 'Отбой от 4H FVG на 47% (в зоне 45–92%) должен переводить в WAIT_BOS: ' + JSON.stringify(st47));
  // Синхронизация текстов 45–92%
  assert(code.includes("OB/FVG 45–92%"), 'Подписи OB/FVG 45–92% должны быть синхронизированы');

  // 3) S3A-06: в analyzeSmcTfV19_ глубокий FVG также не перезаписывается более верхним FVG
  const smcRes = ctx.analyzeSmcTfV19_(bars, 159.0, {
    tf: '4h', swingLen: 5, internalLen: 3, minorLen: 2,
    poiFibMin: 62, poiFibMax: 82, strictLR: 3, minSwingAtr: 1.2
  });
  assert(Array.isArray(smcRes.fvgs) && smcRes.fvgs.length >= 2, 'S3A-06: analyzeSmcTfV19_ должен сохранять массив активных FVG: ' + JSON.stringify(smcRes.fvgs));
  assert.strictEqual(smcRes.hitFvg, true, 'S3A-06: цена внутри глубокого FVG должна давать hitFvg=true: ' + JSON.stringify(smcRes));
  assert.strictEqual(smcRes.inPoi, true, 'S3A-06: глубокий FVG в зоне 45–92% должен давать inPoi=true: ' + JSON.stringify(smcRes));

  pass('S2-06+S3A-06+S2-07: deep FVG array preserved in 4H & MTF cores + 45% OB/FVG bounce threshold verified');
}

// ---------- TEST 58 (S3A-01, S3A-05): свежий CHOCH обнуляет застой в detectRangeRegimeV19_; barsSinceExt=1 ----------
{
  const h4Ms = 4 * 3600 * 1000;
  let t = 1700000000000;
  const pushB = (arr, o, h, l, c) => { arr.push({ ts: t, o, h, l, c }); t += h4Ms; };

  // 1) S3A-01: свежий CHOCH (2 бара назад) сбрасывает barsSinceStrictBos в detectRangeRegimeV19_
  const bars = [];
  for (let i = 0; i < 6; i++) pushB(bars, 100, 102, 99, 101);
  pushB(bars, 101, 103, 95, 96); // Swing L @ 95
  for (let i = 0; i < 6; i++) pushB(bars, 100, 102, 99, 101);
  pushB(bars, 101, 108, 100, 106); // Swing H @ 108
  for (let i = 0; i < 16; i++) pushB(bars, 101, 103, 99, 101); // плоский застой
  // Резкий пробой вниз (CHOCH 2 бара назад)
  pushB(bars, 100, 101, 90, 91);
  pushB(bars, 91, 93, 89, 92);
  pushB(bars, 92, 94, 90, 91);

  const atr = ctx.calcAtr14V19_(bars);
  const strictSwings = ctx.extractStrictSwingsV19_(bars, 3, 3, 1.0, atr);
  const strictBos = ctx.runStrictBosCheckV19_(bars, strictSwings, atr, { strictLR: 3 });
  const rngAfterChoch = ctx.detectRangeRegimeV19_(bars, strictBos, strictSwings, strictBos, 91, atr, {
    boxWin: 20, staleExtBars: 10, staleBosBars: 14
  });
  assert(rngAfterChoch.barsSinceStrictBos <= 5,
    'S3A-01: свежий CHOCH/BOS обязан сбрасывать barsSinceStrictBos (а не тянуть старый BOS): ' + JSON.stringify(rngAfterChoch));

  // 2) S3A-05: при barsSinceExt = 1 (свежий экстремум на краю коробки) isRange === false и boxAge унифицирован
  const freshExtSw = { dir: 'LONG', weakIdx: bars.length - 2, weakLvl: bars[bars.length - 2].l, barsSinceEvent: 1 };
  const rngFreshExt = ctx.detectRangeRegimeV19_(bars, freshExtSw, strictSwings, { barsSinceBos: 25, barsSinceEvent: 25 }, 91, atr, {
    boxWin: 20, staleExtBars: 10, staleBosBars: 14
  });
  assert.strictEqual(rngFreshExt.barsSinceExt, 1, 'S3A-05: ожидался barsSinceExt=1: ' + JSON.stringify(rngFreshExt));
  assert.strictEqual(rngFreshExt.isRange, false, 'S3A-05: свежий экстремум 1 бар назад не должен давать isRange=true');
  assert.strictEqual(rngFreshExt.boxAge, 1, 'S3A-05: boxAge должен совпадать с ageForCheck (=1)');

  pass('S3A-01+S3A-05: fresh CHOCH resets range staleness & barsSinceExt=1 prevents false RANGE');
}

// ---------- TEST 59 (S3A-02): runLuxAlgoLegV19_ не пропускает бар i+1 после SFP (обновление противоположного trail) ----------
{
  const h4Ms = 4 * 3600 * 1000;
  let t = 1700000000000;
  const bars = [];
  const pushB = (o, h, l, c) => { bars.push({ ts: t, o, h, l, c }); t += h4Ms; };
  // Создаём валидный пивот H @ 110 и пивот L @ 95
  for (let i = 0; i < 4; i++) pushB(100, 102, 98, 101);
  pushB(105, 110, 104, 108); // pivH @ 110
  for (let i = 0; i < 4; i++) pushB(104, 106, 102, 103);
  pushB(98, 100, 95, 97);   // pivL @ 95
  for (let i = 0; i < 4; i++) pushB(102, 106, 101, 105);
  // Бар i: закрывается выше pivH (110) -> кандидат на пробой
  pushB(108, 112, 107, 111.5);
  // Бар i+1: BSL_SFP (h > 112, c <= 110), НО одновременно глубоко пробивает вниз trailBot (l=80 << 95)!
  pushB(111, 115, 80, 109);
  // Бар i+2: спокойная свеча внутри диапазона (не должна перезаписывать trailBot ниже 80)
  pushB(108, 109, 100, 105);

  const leg = ctx.runLuxAlgoLegV19_(bars, 3, 2.0);
  assert(leg.sweep && leg.sweep.type === 'SSL_SWEEP' && leg.sweep.idx === 15, 'S3A-02: на баре i+1 после BSL_SFP должен обработаться SSL_SWEEP на idx=15: ' + JSON.stringify(leg));
  assert.strictEqual(leg.trailBot, 80, 'S3A-02: после BSL_SFP бар i+1 обязан обработаться и обновить trailBot=80: ' + JSON.stringify(leg));
  assert.strictEqual(leg.trailTop, 115, 'S3A-02: trailTop должен обновиться на 115');
  pass('S3A-02: runLuxAlgoLegV19_ processes bar i+1 trail & pivots after SFP without i++ skip');
}

// ---------- TEST 60 (S3A-03, S3A-04): согласованность masterCode/masterHuman/ltfStatus при FAKE_BOS_4H и 1D NONE && 1W LONG ----------
{
  // 1) S3A-03: FAKE_BOS_4H (1D SHORT вне POI, 4H LONG в 4H POI) -> ltfStatus НЕ может быть ACTIVE_CONFIRMED
  const w1Short = buildBarsFromPivots([100, 75, 88, 50], 18, 0.5).concat(buildBarsFromPivots([50, 58], 3, 0.5));
  const d1Short = buildBarsFromPivots([100, 75, 88, 50], 26, 0.5).concat(buildBarsFromPivots([50, 58], 4, 0.5));
  const h4LongPoi = buildBarsFromPivots([50, 56, 52, 60, 56, 63, 58], 10, 0.2);
  const mtfFake = ctx.buildBtcMtfChainV19_({ '1w': w1Short, '1d': d1Short, '4h': h4LongPoi, '1h': d1Short, '15m': d1Short }, 58, cfg);
  assert.strictEqual(mtfFake.masterCode, 'FAKE_BOS_4H', 'Ожидался FAKE_BOS_4H: ' + JSON.stringify(mtfFake.masterCode));
  assert.strictEqual(mtfFake.ltfStatus, 'INACTIVE_OUTSIDE_POI', 'S3A-03: при FAKE_BOS_4H && !d1.inPoi ltfStatus не должен быть ACTIVE_*: ' + mtfFake.ltfStatus);
  assert.strictEqual(mtfFake.inHtfPoi, false, 'S3A-03: контр-трендовая 4H POI не должна засчитываться как inHtfPoi');

  // 2) S3A-04: 1D = NONE (мало свечей), 1W = LONG, 4H = SHORT -> masterHuman согласован с masterBadge (не "Нет чёткого тренда")
  const w1Long = buildBarsFromPivots([100, 125, 112, 160], 18, 0.5).concat(buildBarsFromPivots([160, 152], 3, 0.5));
  const h4Short = buildBarsFromPivots([160, 145, 152, 138, 146, 130, 136], 10, 0.3);
  const mtfD1None = ctx.buildBtcMtfChainV19_({ '1w': w1Long, '1d': [], '4h': h4Short, '1h': h4Short, '15m': h4Short }, 136, cfg);
  assert.strictEqual(mtfD1None.byTf['1d'].dir, 'NONE');
  assert.strictEqual(mtfD1None.byTf['1w'].dir, 'LONG');
  assert.strictEqual(mtfD1None.masterCode, 'MIXED');
  assert(mtfD1None.masterHuman.includes('1D без тренда') && mtfD1None.masterHuman.includes('1W вверх'),
    'S3A-04: masterHuman обязан отражать 1D без тренда и 1W вверх: ' + mtfD1None.masterHuman);

  pass('S3A-03+S3A-04: FAKE_BOS_4H ltfStatus consistency & 1D NONE / 1W LONG masterHuman verified');
}

// ---------- TEST 61 (S3B-01, S3B-02, S3B-04): сырые Swing H/L + EQH brokenBetween по теням + dedupePools 0.30% ----------
{
  const mkBar = (o, h, l, c, i) => ({ ts: 1700000000000 + i * 14400000, o, h, l, c, v: 1000 });

  // 1) S3B-01: промежуточный Swing H2 (101.5) после H1 (105.0) НЕ теряется и его свип фиксируется;
  //    а уже зафиксированный свип H1=100.0 НЕ исчезает после подтверждения нового более высокого PH=101.4
  const vanishBars = [
    mkBar(95, 96, 94, 95.5, 0),
    mkBar(95.5, 97, 95, 96.5, 1),
    mkBar(96.5, 98, 96, 97.5, 2),
    mkBar(97.5, 100.0, 97, 98.5, 3), // rawH1 @ 100.0 (confirmIdx=6)
    mkBar(98.5, 99, 96, 97, 4),
    mkBar(97, 98, 95, 96, 5),
    mkBar(96, 97.5, 94.5, 95.5, 6),
    mkBar(95.5, 96.5, 93, 95, 7),
    mkBar(95, 97, 94, 96.5, 8),
    mkBar(96.5, 98, 95.5, 97.5, 9),
    mkBar(97.5, 99, 96.5, 98.5, 10),
    mkBar(98.5, 99.5, 97.5, 99.0, 11),
    mkBar(99.0, 101.4, 98.0, 99.0, 12), // WICK-свип H1=100.0 (на 16-й свече сам станет PH=101.4)
    mkBar(99.0, 99.5, 97.0, 98.0, 13),
    mkBar(98.0, 98.5, 96.5, 97.5, 14),
    mkBar(97.5, 98.0, 96.0, 97.0, 15)
  ];
  const rBefore = ctx.analyzeLiquidityTfV19_(vanishBars.slice(0, 15), 97.5, { tf: '4h', pivotLR: 3, lookbackBars: 8, includePrevBar: false });
  const rAfter = ctx.analyzeLiquidityTfV19_(vanishBars, 97.0, { tf: '4h', pivotLR: 3, lookbackBars: 8, includePrevBar: false });
  assert.strictEqual(rBefore.swept, true, 'До подтверждения PH=101.4 свип H1=100.0 должен быть виден');
  assert.strictEqual(rAfter.swept, true, 'S3B-01: после подтверждения PH=101.4 свип H1=100.0 НЕ должен исчезать!');

  // 2) S3B-02: тень выше refLvl между двумя пивотами разрушает EQH
  const eqhWickBetween = [
    mkBar(90, 92, 89, 91, 0),
    mkBar(91, 95, 90, 94, 1),
    mkBar(94, 100.0, 93, 98, 2),   // H1 @ 100.0
    mkBar(98, 99, 94, 95, 3),
    mkBar(95, 96, 92, 93, 4),
    mkBar(93, 104.5, 92.5, 99.4, 5), // вынос тенью 104.5 > 100.0 (закрытие 99.4 <= 100.0!)
    mkBar(99.4, 99.5, 94, 95, 6),
    mkBar(95, 97, 92, 96, 7),
    mkBar(96, 99.9, 94, 97, 8),    // H2 @ 99.9
    mkBar(97, 98, 93, 94, 9),
    mkBar(94, 96, 92, 93, 10),
    mkBar(93, 95, 92, 94, 11)
  ];
  const rWickBet = ctx.analyzeLiquidityTfV19_(eqhWickBetween, 94, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert(rWickBet.nearestBsl && rWickBet.nearestBsl.kind !== 'EQH',
    'S3B-02: прокол тенью между свингами обязан отменять EQH: ' + JSON.stringify(rWickBet.nearestBsl));

  // 3) S3B-04: EQH (100.24 vs 100.00, разница 0.24%) не прячется за Swing H (100.00) в dedupePools
  const eqh024 = [
    mkBar(90, 92, 89, 91, 0),
    mkBar(91, 95, 90, 94, 1),
    mkBar(94, 100.00, 93, 98, 2),
    mkBar(98, 99, 94, 95, 3),
    mkBar(95, 96, 92, 93, 4),
    mkBar(93, 95, 91, 92, 5),
    mkBar(92, 96, 91.5, 95, 6),
    mkBar(95, 100.24, 94, 98, 7), // 0.24% от 100.00 -> EQH @ 100.24 (priority 3)
    mkBar(98, 99, 94, 95, 8),
    mkBar(95, 96, 93, 94, 9),
    mkBar(94, 96, 93, 95, 10)
  ];
  const r024 = ctx.analyzeLiquidityTfV19_(eqh024, 95, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert(r024.nearestBsl && r024.nearestBsl.kind === 'EQH',
    'S3B-04: EQH с разницей 0.24% должен побеждать Swing H в dedupePools: ' + JSON.stringify(r024.nearestBsl));
  assert.strictEqual(r024.untouchedBslCount, 1, 'S3B-04: EQH и его составляющий Swing H должны склеиваться в 1 пул');

  pass('S3B-01+S3B-02+S3B-04: raw pivots keep sweeps, EQH checks wicks between, dedupePools matches 0.30%');
}

// ---------- TEST 62 (S3B-03, S3B-05, S3B-07): инвалидация 1D-свипа по 4H и close за lvl; 00:00–04:00 UTC; outside-bar tie-break ----------
{
  const DAY_MS = 86400000;
  const H1_MS = 3600000;
  const mkBarTs = (ts, o, h, l, c) => ({ ts, o, h, l, c, v: 1000 });

  // 1) S3B-03a: 1D SSL-свип (PDL=100000, sweepExt=99200) инвалидируется при внутридневном проливе на 4H / lp=93000
  const baseTs = 1760000000000;
  const d1Sweep = [
    mkBarTs(baseTs + 0 * DAY_MS, 105000, 106000, 104000, 105500),
    mkBarTs(baseTs + 1 * DAY_MS, 105500, 106000, 103000, 103500),
    mkBarTs(baseTs + 2 * DAY_MS, 103500, 104000, 102000, 102500),
    mkBarTs(baseTs + 3 * DAY_MS, 102500, 103000, 101000, 101500),
    mkBarTs(baseTs + 4 * DAY_MS, 101500, 102000, 100500, 101000),
    mkBarTs(baseTs + 5 * DAY_MS, 101000, 101500, 100200, 100800),
    mkBarTs(baseTs + 6 * DAY_MS, 100800, 101200, 100100, 100500),
    mkBarTs(baseTs + 7 * DAY_MS, 100500, 101000, 100050, 100400),
    mkBarTs(baseTs + 8 * DAY_MS, 100400, 101500, 100000, 101200), // PDL @ 100000
    mkBarTs(baseTs + 9 * DAY_MS, 101200, 102000, 99200, 101400)   // ieri SSL wick sweep PDL=100000 (ext=99200)
  ];
  const rInv4h = ctx.analyzeLiquidityTfV19_(d1Sweep, 93000, {
    tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: true,
    intradayHigh: 101400, intradayLow: 92800, intradayCloseHigh: 101000, intradayCloseLow: 93000
  });
  assert.strictEqual(rInv4h.swept, false, 'S3B-03: 1D SSL-свип обязан инвалидироваться при пробое sweepExt на 4H / lp: ' + JSON.stringify(rInv4h.sweep));

  // 2) S3B-03b: закрытие существенно выше lvl (104.5 при lvl=100, sweepExt=105) инвалидирует BSL-свип
  const wideWick = [
    mkBarTs(baseTs + 0 * DAY_MS, 95, 96, 94, 95.5),
    mkBarTs(baseTs + 1 * DAY_MS, 95.5, 97, 95, 96.5),
    mkBarTs(baseTs + 2 * DAY_MS, 96.5, 100.0, 96, 97.5), // Swing H @ 100.0
    mkBarTs(baseTs + 3 * DAY_MS, 97.5, 98.5, 95, 96),
    mkBarTs(baseTs + 4 * DAY_MS, 96, 97, 94, 95),
    mkBarTs(baseTs + 5 * DAY_MS, 95, 96.5, 94, 95.5),
    mkBarTs(baseTs + 6 * DAY_MS, 95.5, 98, 95, 97.5),
    mkBarTs(baseTs + 7 * DAY_MS, 97.5, 105.0, 97, 99.0), // широкий свип BSL до 105.0
    mkBarTs(baseTs + 8 * DAY_MS, 99.0, 104.8, 98.5, 104.5), // закрытие 104.5 существенно выше lvl=100 (внутри тени 105)
    mkBarTs(baseTs + 9 * DAY_MS, 104.5, 104.9, 102.0, 103.5)
  ];
  const rInvClose = ctx.analyzeLiquidityTfV19_(wideWick, 103.5, { tf: '4h', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rInvClose.swept, false, 'S3B-03: закрытие 104.5 существенно выше lvl=100 должно инвалидировать BSL-свип: ' + JSON.stringify(rInvClose.sweep));

  // 3) S3B-05: в окне 00:00–04:00 UTC (нет закрытых 4H свечей дня) 1h/15m свечи снимают PDH из liq1d.nearestBsl
  const d1Today = d1Sweep.slice(0, 9).concat([mkBarTs(baseTs + 9 * DAY_MS, 100500, 100000, 98000, 99000)]); // PDH = 100000
  const todayStart = (baseTs + 9 * DAY_MS) + DAY_MS;
  const h1Early = [mkBarTs(todayStart + 0 * H1_MS, 99000, 101500, 98800, 99200)]; // снял PDH=100000 в 00:00–01:00 UTC!
  const mtfEarly = ctx.buildBtcMtfChainV19_({ '1w': [], '1d': d1Today, '4h': [], '1h': h1Early, '15m': [] }, 99200, cfg, 'BTC');
  assert(!mtfEarly.liq1d.nearestBsl || mtfEarly.liq1d.nearestBsl.kind !== 'PDH',
    'S3B-05: снятый в 00:00–04:00 UTC на 1h PDH не должен оставаться в нетронутых 1D магнитах: ' + JSON.stringify(mtfEarly.liq1d.nearestBsl));

  // 4) S3B-07: outside-bar свеча с глубоким проколом SSL (-5.0) и мелким проколом BSL (+0.25) -> побеждает SSL
  const outsideBar = [
    mkBarTs(baseTs + 0 * DAY_MS, 95, 96, 94, 95),
    mkBarTs(baseTs + 1 * DAY_MS, 95, 97, 94.5, 96.5),
    mkBarTs(baseTs + 2 * DAY_MS, 96.5, 100.0, 96, 98),  // Swing H @ 100.0
    mkBarTs(baseTs + 3 * DAY_MS, 98, 99, 95, 96),
    mkBarTs(baseTs + 4 * DAY_MS, 96, 97, 94, 95),
    mkBarTs(baseTs + 5 * DAY_MS, 95, 96, 93.0, 94.5),   // Swing L @ 93.0
    mkBarTs(baseTs + 6 * DAY_MS, 94.5, 97, 94, 96.5),
    mkBarTs(baseTs + 7 * DAY_MS, 96.5, 98, 95, 97),
    mkBarTs(baseTs + 8 * DAY_MS, 97, 98.5, 96, 97.5),
    mkBarTs(baseTs + 9 * DAY_MS, 97.5, 100.25, 88.0, 99.95) // outside-bar: BSL +0.25 vs SSL -5.0
  ];
  const rOut = ctx.analyzeLiquidityTfV19_(outsideBar, 99.95, { tf: '4h', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rOut.swept, true);
  assert.strictEqual(rOut.sweep.side, 'SSL', 'S3B-07: на outside-bar свече должен победить более глубокий прокол SSL (-5.0 vs +0.25): ' + JSON.stringify(rOut.sweep));

  pass('S3B-03+S3B-05+S3B-07: 1D sweep 4H/close invalidation, 00:00–04:00 UTC 1h/15m magnet filter & outside-bar tie-break verified');
}

// ---------- TEST 63 (S1-07, S1-08, S1-09): isApiSupported===false -> TradFi, дедупликация /tickers, normalizeSymV19_('PERP') === 'PERPUSDT' ----------
{
  // S1-07 + S1-08: mock trading_pairs (>=100 OPEN) + /tickers с дубликатом BTCUSDT и пробелами
  const pairsData = [];
  const tickersData = [];
  for (let i = 0; i < 100; i++) {
    const sym = (i === 0) ? 'BTCUSDT' : (i === 1 ? 'PEPUSDT' : 'COIN' + i + 'USDT');
    pairsData.push({
      symbol: (i === 0) ? ' BTCUSDT ' : sym,
      symbolStatus: 'OPEN',
      isApiSupported: (i === 1) ? false : true
    });
    tickersData.push({
      symbol: (i === 0) ? ' BTCUSDT ' : sym,
      lastPrice: (i === 0) ? '90000' : (i === 1 ? '150' : '10'),
      open: (i === 0) ? '89000' : '10',
      high: (i === 0) ? '91000' : '11',
      low: (i === 0) ? '88000' : '9',
      quoteVol: '1000000'
    });
  }
  // Добавляем дубликат BTCUSDT в /tickers (сначала невалидная запись не должна блокировать валидную, а второй валидный дубль должен отсеиваться)
  tickersData.push({ symbol: 'BTCUSDT', lastPrice: '90500', open: '89000', quoteVol: '9999999' });
  tickersData.unshift({ symbol: 'BTCUSDT', lastPrice: '0', open: '89000', quoteVol: '123' });

  const cacheStore63 = {};
  const bxCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(cacheStore63, k) ? cacheStore63[k] : null),
        getAll: (keys) => {
          const out = {};
          keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(cacheStore63, k)) out[k] = cacheStore63[k]; });
          return out;
        },
        putAll: (map) => { Object.assign(cacheStore63, map); },
        removeAll: (keys) => { keys.forEach(k => delete cacheStore63[k]); }
      })
    },
    UrlFetchApp: {
      fetchAll: () => [
        { getResponseCode: () => 200, getContentText: () => JSON.stringify({ code: 0, data: pairsData }) },
        { getResponseCode: () => 200, getContentText: () => JSON.stringify({ code: 0, data: tickersData }) }
      ]
    }
  });
  vm.runInContext(code, bxCtx);
  const bxRes = bxCtx.fetchBitunixTickersV19_();
  assert.strictEqual(bxRes.tickers.length, 100, 'S1-08: дубликаты в /tickers должны быть отсеяны (ожидалось 100 уникальных): ' + bxRes.tickers.length);
  const btcRows = bxRes.tickers.filter(x => x.sym === 'BTCUSDT');
  assert.strictEqual(btcRows.length, 1, 'S1-08: BTCUSDT должен встречаться ровно 1 раз');
  assert.strictEqual(btcRows[0].last, 90000, 'S1-08: битая запись с lastPrice=0 не должна блокировать валидную запись 90000');
  const pepRow = bxRes.tickers.find(x => x.sym === 'PEPUSDT');
  assert(pepRow && pepRow.mkt === 'TradFi', 'S1-07: контракт с isApiSupported===false обязан помечаться как TradFi: ' + JSON.stringify(pepRow));
  assert.strictEqual(bxCtx.isTradfiV19_('PEPUSDT', bxRes.tradfiApiSet), true, 'S1-07: tradfiApiSet обязан распознавать PEPUSDT');

  // S1-09: normalizeSymV19_ не ломает PERP и SUPERP, но корректно срезает USDTPERP и BTCPERP при наличии BTCUSDT в openSet
  assert.strictEqual(ctx.normalizeSymV19_('PERP'), 'PERPUSDT', 'S1-09: PERP должен нормализоваться в PERPUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('SUPERP'), 'SUPERPUSDT', 'S1-09: SUPERP не должен превращаться в SUUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('SUPERP', { SUPERPUSDT: true }), 'SUPERPUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('BTCUSDTPERP'), 'BTCUSDT');
  assert.strictEqual(ctx.normalizeSymV19_('BTCPERP', { BTCUSDT: true }), 'BTCUSDT');

  pass('S1-07+S1-08+S1-09: isApiSupported===false -> TradFi, /tickers dedup & trim, PERP/SUPERP normalization verified');
}

// ---------- TEST 64 (S1-05, S2-08, S5-09): utcChecked: 1 для новых листингов дня, Math.round(minEff * 1000), UTF-8 контроль SIDEBAR_PIPE_V19 ----------
{
  // 1) S1-05: новый листинг текущего UTC-дня возвращает bars[0].o
  const DAY_MS = 86400000;
  const nowMs = Date.UTC(2026, 11, 26, 12, 0, 0);
  const today00 = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const newListBars = [
    { ts: today00 + 4 * 3600000, o: 1.25, h: 1.40, l: 1.20, c: 1.35 },
    { ts: today00 + 8 * 3600000, o: 1.35, h: 1.50, l: 1.30, c: 1.42 }
  ];
  assert.strictEqual(ctx.extractUtcDayRefFromBarsV19_(newListBars, nowMs), 1.25, 'S1-05: новый листинг дня обязан брать bars[0].o');

  const scanBody = code.slice(code.indexOf('function run4hPoiScanV19_'), code.indexOf('function buildPoiEmailPayloadV19_'));
  assert(scanBody.includes('utcChecked: 1') && scanBody.includes('cSt.utcChecked === 1'), 'S1-05: run4hPoiScanV19_ обязан ставить и проверять utcChecked: 1');
  assert(scanBody.indexOf('let utcRefUpdated = false;') < scanBody.indexOf('scanList.forEach('), 'S2-08: utcRefUpdated обязан объявляться ДО scanList.forEach (защита от TDZ)');
  assert(scanBody.includes('delete utcRefMap[k]') && scanBody.includes('delete d1BiasMap[k]'), 'S2-08: делистинги обязаны чиститься в utcRefMap и d1BiasMap');
  assert(scanBody.includes('if (st.reason) slim.reason = st.reason;') && scanBody.includes('if (st.chain) slim.chain = st.chain;'), 'S2-08: усечённый кэш должен сохранять reason и chain');

  // 2) S2-08 (+S4-12): Math.round(minEff * 1000) в ключах кэша
  assert(scanBody.includes('Math.round(cfg.minEff * 1000)'), 'S2-08: ключ STR4H_V198U_ обязан использовать Math.round(cfg.minEff * 1000)');
  const k354 = ctx.buildManualMtfCacheKeyV19_('ETHUSDT', nowMs, { swingLen: 5, minEff: 0.354, poiFibMin: 50, poiFibMax: 88 });
  const k355 = ctx.buildManualMtfCacheKeyV19_('ETHUSDT', nowMs, { swingLen: 5, minEff: 0.355, poiFibMin: 50, poiFibMax: 88 });
  assert.notStrictEqual(k354, k355, 'S2-08/S4-12: minEff 0.354 и 0.355 обязаны давать разные ключи кэша: ' + k354 + ' vs ' + k355);

  // 3) S5-09: UTF-8 байтовый лимит для SIDEBAR_PIPE_V19 (многобайтовые символы кириллицы/эмодзи)
  let savedPipeRaw = '';
  const pipeCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: { getScriptCache: () => ({ get: () => null, getAll: () => ({}), putAll: () => {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        setProperty: (k, v) => { if (k === 'SIDEBAR_PIPE_V19') savedPipeRaw = String(v); }
      })
    }
  });
  vm.runInContext(code, pipeCtx);
  const wpLong = Array.from({ length: 80 }, (_, i) => ({
    sym: 'SYM' + i + 'USDT', dir: 'LONG', price: 10 + i, retrace: 40,
    inv: '⚠️ уровень инвалидации кириллицей ' + 'Ж'.repeat(35),
    eff: 0.4 + (i % 10) * 0.01
  }));
  const wbLong = Array.from({ length: 80 }, (_, i) => ({
    sym: 'BOS' + i + 'USDT', dir: 'SHORT', price: 20 + i, retrace: null,
    inv: '🔴 пробой ' + 'Я'.repeat(35),
    eff: 0.5 + (i % 10) * 0.01
  }));
  pipeCtx.saveSidebarPipelineV19_(wpLong, wbLong);
  const byteLen = Buffer.byteLength(savedPipeRaw, 'utf8');
  assert(savedPipeRaw.length > 0 && byteLen <= 8000, 'S5-09: SIDEBAR_PIPE_V19 обязан укладываться в <= 8000 байт UTF-8, получено ' + byteLen + ' байт');
  const packedSorted = pipeCtx.packSidebarPipelineV19_(
    [{ sym: 'LOWUSDT', dir: 'LONG', price: 1, eff: 0.35 }, { sym: 'HIGHUSDT', dir: 'LONG', price: 2, eff: 0.62 }],
    []
  );
  assert.strictEqual(packedSorted.wp[0].s, 'HIGHUSDT', 'S5-09: packSidebarPipelineV19_ должен сортировать по eff перед slice(0, 80)');

  pass('S1-05+S2-08+S5-09: utcChecked: 1, minEff*1000 cache keys, delisting cleanup & UTF-8 SIDEBAR_PIPE_V19 verified');
}

// ---------- TEST 65 (S1-11, S1-13): клэмп ttlSec [1,21600], контроль длины чанков, readSettingsV19_ на ' ', fmtVolV19_(Infinity) ----------
{
  // 1) S1-11: клэмп ttlSec и контроль целостности chunks.length:raw.length
  const cStore = {};
  const ttls = [];
  const cacheCtx = vm.createContext({
    console,
    Logger: { log: () => {} },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(cStore, k) ? cStore[k] : null),
        getAll: (keys) => {
          const out = {};
          keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(cStore, k)) out[k] = cStore[k]; });
          return out;
        },
        putAll: (map, ttl) => { ttls.push(ttl); Object.assign(cStore, map); },
        removeAll: (keys) => { keys.forEach(k => delete cStore[k]); }
      })
    }
  });
  vm.runInContext(code, cacheCtx);

  cacheCtx.cachePutChunkedV19_('BIG_', { s: 'x'.repeat(100) }, 999999);
  cacheCtx.cachePutChunkedV19_('NEG_', { a: 1 }, -5);
  cacheCtx.cachePutChunkedV19_('FLT_', { a: 2 }, 123.9);
  assert.strictEqual(ttls[0], 21600, 'S1-11: ttlSec > 21600 должен клэмпиться в 21600');
  assert.strictEqual(ttls[1], 1, 'S1-11: ttlSec < 1 должен клэмпиться в 1');
  assert.strictEqual(ttls[2], 123, 'S1-11: дробный ttlSec должен приводиться к целому');
  assert(String(cStore['BIG_N']).includes(':'), 'S1-11: мета-ключ обязан хранить формат chunks.length:raw.length: ' + cStore['BIG_N']);
  const gotBig = cacheCtx.cacheGetChunkedV19_('BIG_');
  assert(gotBig && gotBig.s === 'x'.repeat(100), 'S1-11: корректные чанки должны восстанавливаться');
  // Порча длины чанка должна возвращать null
  cStore['BIG_N'] = '1:5';
  assert.strictEqual(cacheCtx.cacheGetChunkedV19_('BIG_'), null, 'S1-11: несовпадение длины чанков должно возвращать null');
  // Удаление устаревших хвостов при уменьшении числа чанков
  cacheCtx.cachePutChunkedV19_('SHR_', { s: 'a'.repeat(35000) }, 300);
  assert(cStore['SHR_1'] !== undefined);
  cacheCtx.cachePutChunkedV19_('SHR_', { s: 'tiny' }, 300);
  assert.strictEqual(cStore['SHR_1'], undefined, 'S1-11: старый хвостовой чанк должен удаляться');

  // 2) S1-13: readSettingsV19_ на пробелах ' ' и fmtVolV19_(Infinity)
  assert.strictEqual(ctx.fmtVolV19_(Infinity), '—', 'S1-13: fmtVolV19_(Infinity) должен возвращать —');
  assert.strictEqual(ctx.fmtVolV19_(-Infinity), '—');
  assert.strictEqual(ctx.fmtVolV19_(NaN), '—');

  const wsSheet = {
    getRange: (r) => {
      if (r === 'A1') return { getValue: () => '⚙️ НАСТРОЙКИ (v19.9)' };
      if (r === 'B4:B12') return { getValues: () => [[' '], ['   '], [' '], [' '], [' '], [' '], [''], ['  '], [' ']] };
      return { getValue: () => '' };
    }
  };
  const setCtx = vm.createContext({
    console,
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) }
  });
  vm.runInContext(code, setCtx);
  const parsedCfg = setCtx.readSettingsV19_({ getSheetByName: () => wsSheet });
  assert.strictEqual(parsedCfg.swingLen, 5, 'S1-13: пробельная строка не должна сбивать swingLen на 3');
  assert.strictEqual(parsedCfg.minEff, 0.35, 'S1-13: пробельная строка не должна сбивать minEff на 0.20');
  assert.strictEqual(parsedCfg.poiFibMin, 50, 'S1-13: пробельная строка не должна сбивать poiFibMin на 38');
  assert.strictEqual(parsedCfg.poiFibMax, 88, 'S1-13: пробельная строка не должна сбивать poiFibMax');
  assert(code.includes('SCANNER v19.9'), 'S1-13: шапка Код.js должна соответствовать версии v19.9');

  pass('S1-11+S1-13: ttlSec clamp [1,21600], chunk length integrity, whitespace readSettings & fmtVolV19_(Infinity) verified');
}

// ---------- TEST 66 (S4-04, S4-09): пересчёт distPct в cachedSnap и честная подпись (Bitunix, кэш 7 бирж устарел) ----------
{
  // 1) S4-04: recomputeMtfForLivePriceV19_ пересчитывает distPct, retracePct и rangePosPct без мутации исходного снимка
  const snapMtf = {
    liq1d: { ok: true, nearestBsl: { kind: 'PDH', lvl: 110, distPct: 10 }, nearestSsl: { kind: 'PDL', lvl: 90, distPct: 10 } },
    liq4h: { ok: true, nearestBsl: { kind: 'Swing H', lvl: 105, distPct: 5 }, nearestSsl: { kind: 'Swing L', lvl: 95, distPct: 5 } },
    rows: [
      { tf: '4h', dir: 'LONG', biasDir: 'LONG', isRange: false, strongLvl: 80, weakLvl: 120, retracePct: 50, zone: 'Discount' },
      { tf: '1d', dir: 'RANGE', biasDir: 'LONG', isRange: true, rangeScore: 4, atr: 2, boxLo: 90, boxHi: 110, rangePosPct: 50, retracePct: 50, zone: 'Середина боковика (EQ)' }
    ],
    byTf: {}
  };
  snapMtf.byTf['4h'] = snapMtf.rows[0];
  snapMtf.byTf['1d'] = snapMtf.rows[1];

  const recomputed = ctx.recomputeMtfForLivePriceV19_(snapMtf, 100.8);
  assert.strictEqual(recomputed.liq1d.nearestBsl.distPct, 9.13, 'S4-04: ожидался пересчёт 1D BSL distPct для 100.8: ' + JSON.stringify(recomputed.liq1d.nearestBsl));
  assert.strictEqual(recomputed.liq4h.nearestSsl.distPct, 5.75, 'S4-04: ожидался пересчёт 4H SSL distPct для 100.8: ' + JSON.stringify(recomputed.liq4h.nearestSsl));
  assert.strictEqual(recomputed.rows[0].retracePct, 48, 'S4-04: ожидался пересчёт 4H retracePct=48: ' + recomputed.rows[0].retracePct);
  assert.strictEqual(recomputed.rows[1].rangePosPct, 54, 'S4-04: ожидался пересчёт 1D rangePosPct=54: ' + recomputed.rows[1].rangePosPct);
  assert.strictEqual(recomputed.byTf['4h'].retracePct, 48, 'S4-04: byTf должен ссылаться на обновлённую строку');
  // Исходный снимок не мутирован
  assert.strictEqual(snapMtf.liq1d.nearestBsl.distPct, 10, 'S4-04: исходный cachedSnap.mtf не должен мутироваться');

  // Выход за границы коробки 1D снимает RANGE
  const exitedRange = ctx.recomputeMtfForLivePriceV19_(snapMtf, 115);
  assert.strictEqual(exitedRange.byTf['1d'].isRange, false, 'S4-04: при выходе цены из коробки isRange должен стать false');
  assert.strictEqual(exitedRange.byTf['1d'].dir, 'LONG');

  const manualFnBody = code.slice(code.indexOf('function runManualCheckV19_'), code.indexOf('function ensureLiveTabV19_'));
  assert(manualFnBody.includes('recomputeMtfForLivePriceV19_(cachedSnap.mtf, livePrice)'), 'S4-04: runManualCheckV19_ обязан пересчитывать cachedSnap.mtf');

  // 2) S4-09: честная подпись объёма при пустом кэше 7 бирж
  const cardNoExt = ctx.buildManualCardDataV19_('BTCUSDT', 'LONG', { price: 90000, chgPct: 1.1, bv24: 120000000 }, {}, cfg, {}, 'BTC', null);
  assert(cardNoExt.cardRows[1].exp.includes('(Bitunix, кэш 7 бирж устарел)'), 'S4-09: при пустых VOL7/EXT_VOL7 подпись обязана честно указывать устаревший кэш: ' + cardNoExt.cardRows[1].exp);

  const cardWithExt = ctx.buildManualCardDataV19_('BTCUSDT', 'LONG', { price: 90000, chgPct: 1.1, bv24: 120000000, vol7Override: 500000000 }, {}, cfg, {}, 'BTC', null);
  assert(cardWithExt.cardRows[1].exp.includes('(7 бирж)') && cardWithExt.cardRows[1].exp.includes('$500M'), 'S4-09: при наличии vol7Override подпись должна показывать (7 бирж): ' + cardWithExt.cardRows[1].exp);

  pass('S4-04+S4-09: cachedSnap distPct/retracePct/RANGE recomputation & honest stale-volume label verified');
}

// ---------- TEST 67 (S6-03): синтаксис JS в Sidebar.html, права +x на deploy_live_v1831.command, отсутствие schedule: в scan.yml ----------
{
  const rootDir = path.join(__dirname, '..');
  // 1) Проверка синтаксиса JS внутри apps_script/Sidebar.html
  const sbHtml = fs.readFileSync(path.join(rootDir, 'apps_script', 'Sidebar.html'), 'utf8');
  const scriptBlock = sbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(scriptBlock && scriptBlock[1], 'S6-03: не найден тег <script> в apps_script/Sidebar.html');
  assert.doesNotThrow(() => new vm.Script(scriptBlock[1], { filename: 'Sidebar.html' }), 'S6-03: ошибка синтаксиса JS в apps_script/Sidebar.html');

  // 2) Проверка прав +x на deploy_live_v1831.command и S6-02 / v19.7
  const deployPath = path.join(rootDir, 'deploy_live_v1831.command');
  const mode = fs.statSync(deployPath).mode;
  assert((mode & 0o111) !== 0, 'S6-03: deploy_live_v1831.command обязан иметь права на исполнение (+x)');
  const deployText = fs.readFileSync(deployPath, 'utf8');
  assert(deployText.includes('v19.9') && !deployText.includes('v19.5'), 'S6-03: deploy_live_v1831.command должен отображать версию v19.9');
  assert(deployText.includes('--force-offline'), 'S6-02: deploy_live_v1831.command должен блокировать деплой при сбое git push без --force-offline');

  // 3) Проверка отсутствия schedule: в .github/workflows/scan.yml (R12)
  const scanYml = fs.readFileSync(path.join(rootDir, '.github', 'workflows', 'scan.yml'), 'utf8');
  assert(!/^\s*schedule:/m.test(scanYml), 'S6-03/R12: в .github/workflows/scan.yml запрещён schedule:');

  // 4) Проверка CI deploy_gas.yml (Sidebar JS, +x, if: always() cleanup)
  const deployYml = fs.readFileSync(path.join(rootDir, '.github', 'workflows', 'deploy_gas.yml'), 'utf8');
  assert(deployYml.includes('Sidebar.html') && deployYml.includes('vm.Script'), 'S6-03: deploy_gas.yml обязан проверять синтаксис Sidebar.html');
  assert(deployYml.includes('if: always()'), 'S6-03: очистка clasp credentials должна выполняться в if: always()');

  // 5) Сохранность 7 вкладок (включая 📜 ИСТОРИЯ POI) и 30-мин триггера (R12)
  assert.strictEqual(vm.runInContext('KEEP_TABS_V19.length', ctx), 7, 'Должно быть строго 7 вкладок (6 базовых + История POI)');
  assert(code.includes('everyMinutes(30)'), 'R12: должен сохраняться 30-минутный триггер');

  // 6) S5-14 / S5-13 / S5-11 / S5-08 / S5-15 статические проверки Sidebar.html
  assert(sbHtml.includes("if (n >= 99950000) return (n / 1e6).toFixed(0) + 'M';"), 'S5-14: fmtVol в Sidebar.html должен совпадать с Код.js для >= $100M');
  assert(sbHtml.includes('refreshInFlight'), 'S5-08: в Sidebar.html должен быть флаг refreshInFlight');
  assert(sbHtml.includes('document.activeElement !== searchEl'), 'S5-11: applyData не должен перехватывать фокус из поиска');
  assert(sbHtml.includes("chgVal > 0 ? 'chg-cell pos' : (chgVal < 0 ? 'chg-cell neg' : 'chg-cell')"), 'S5-13: 0.00% должен быть нейтрального цвета');

  pass('S6-03 (+S6-02/R6/R12/S5 polish): Sidebar JS syntax, +x deploy script, no scan.yml schedule:, CI always() cleanup verified');
}

// Тест 68 (S3A-07): Локальный 14-барный ATR в extractStrictSwingsV19_ защищает исторические свинги спокойного режима от всплеска волатильности в хвосте
{
  const calm = buildBarsFromPivots([100, 108, 102, 112, 105, 115], 6, 0.4);
  const lastCalm = calm[calm.length - 1];
  const spike = [];
  for (let i = 0; i < 16; i++) {
    const ts = lastCalm.ts + (i + 1) * 86400 * 1000;
    const base = 115 + (i % 2 === 0 ? 18 : -18);
    spike.push({ ts: ts, o: base, h: base + 12, l: base - 12, c: base + (i % 2 === 0 ? 8 : -8), v: 1000 });
  }
  const combined = calm.concat(spike);
  const tailAtr = ctx.calcAtr14V19_(combined);
  assert(tailAtr > 15, 'Хвостовой ATR должен отражать всплеск волатильности: ' + tailAtr);
  const sw = ctx.extractStrictSwingsV19_(combined, 2, 2, 1.3, tailAtr);
  const calmSwings = sw.filter(s => s.i < calm.length);
  assert(calmSwings.length >= 3, 'S3A-07: исторические свинги спокойного режима не должны стираться хвостовым всплеском ATR: ' + JSON.stringify(calmSwings));
  pass('S3A-07: local 14-bar ATR swing pruning preserves calm-regime historical swings during late volatility spike');
}

// Тест 69 (S3B-08): В 2-свечном SFP_1BAR для PDH/PDL есть проверка reclaimOk (возврат тела >= minPierce или тень >= 30%), а Swing H/L SFP_1BAR работает штатно
{
  const mkD = (o, h, l, c, idx) => ({ ts: 1700000000000 + idx * 86400000, o, h, l, c, v: 1000 });
  const swingSfpBars = [
    mkD(98, 99, 97, 98.5, 0),
    mkD(98.5, 99.5, 98, 99, 1),
    mkD(99, 101, 99, 100.5, 2),
    mkD(100.5, 102, 100, 101.5, 3),
    mkD(101.5, 105.0, 101, 103, 4), // Swing H = 105.0 (pivotLR=2 -> confirmIdx=6)
    mkD(103, 104, 101, 102, 5),
    mkD(102, 103, 100.5, 101.5, 6),
    mkD(101.5, 102.5, 100, 102, 7),
    mkD(102, 106.5, 101.8, 105.8, 8), // b: close > 105.0
    mkD(105.8, 105.9, 104.99, 105.0, 9) // nb: close === 105.0 (Swing H -> isPdPool=false -> валиден)
  ];
  const rSwingSfp = ctx.analyzeLiquidityTfV19_(swingSfpBars, 104.9, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: false });
  assert.strictEqual(rSwingSfp.swept, true, 'S3B-08: Swing H SFP_1BAR должен оставаться валидным');
  assert.strictEqual(rSwingSfp.sweep.sweepType, 'SFP_1BAR', 'S3B-08: тип снятия должен быть SFP_1BAR');

  // Поведенческая проверка PDH SFP_1BAR через bars[n-3] (F-01 + S3B-08): слабый возврат отклоняется, сильный принимается
  const pdhBase = [
    mkD(90, 92, 89, 91, 0),
    mkD(91, 93, 90, 92, 1),
    mkD(92, 94, 91, 93, 2),
    mkD(93, 95, 92, 94, 3),
    mkD(94, 96, 93, 95, 4),
    mkD(95, 97, 94, 96, 5),
    mkD(96, 98, 95, 97, 6),
    mkD(97, 100.0, 96, 99, 7)
  ];
  const pdhWeakSfp = pdhBase.concat([
    mkD(99, 102.0, 98.5, 101.2, 8),
    mkD(101.2, 101.3, 99.9, 99.98, 9)
  ]);
  const rPdhWeak = ctx.analyzeLiquidityTfV19_(pdhWeakSfp, 99.95, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: true });
  assert.strictEqual(rPdhWeak.swept, false, 'F-01/S3B-08: слабый PDH SFP_1BAR без reclaimOk должен отклоняться');

  const pdhStrongSfp = pdhBase.concat([
    mkD(99, 102.0, 98.5, 101.2, 8),
    mkD(101.2, 101.5, 98.0, 98.5, 9)
  ]);
  const rPdhStrong = ctx.analyzeLiquidityTfV19_(pdhStrongSfp, 98.4, { tf: '1d', pivotLR: 2, lookbackBars: 5, includePrevBar: true });
  assert.strictEqual(rPdhStrong.swept, true, 'F-01/S3B-08: сильный 2-свечной PDH SFP_1BAR должен детектироваться');
  assert.strictEqual(rPdhStrong.sweep.kind, 'PDH', 'F-01/S3B-08: kind должен быть PDH');
  assert.strictEqual(rPdhStrong.sweep.sweepType, 'SFP_1BAR', 'F-01/S3B-08: sweepType должен быть SFP_1BAR');
  pass('S3B-08: PDH/PDL SFP_1BAR reclaim/wick guard verified behaviorally without regressing Swing H/L SFP_1BAR');
}

// Тест 70 (S6-01): Минимальные oauthScopes и webapp.access === MYSELF в apps_script/appsscript.json
{
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'appsscript.json'), 'utf8'));
  assert.strictEqual(manifest.webapp && manifest.webapp.access, 'MYSELF', 'S6-01: webapp.access должен быть MYSELF');
  assert(Array.isArray(manifest.oauthScopes) && manifest.oauthScopes.length === 6, 'S6-01: должно быть 6 минимальных oauthScopes');
  assert(manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets.currentonly'), 'S6-01: должен использоваться spreadsheets.currentonly');
  assert(!manifest.oauthScopes.includes('https://www.googleapis.com/auth/spreadsheets'), 'S6-01: широкий скоуп spreadsheets не должен использоваться');
  assert(!manifest.oauthScopes.some(s => s.includes('/drive')), 'S6-01: скоуп drive не должен использоваться');
  pass('S6-01: appsscript.json minimal oauthScopes (6 scopes, currentonly) & webapp.access=MYSELF verified');
}

// Тест 71: Снятие искусственных лимитов сайдбара (waitPoi/waitBos > 80, корзины > 300 с чанкингом PropertiesService)
{
  const manyPipe = [];
  for (let i = 0; i < 120; i++) {
    manyPipe.push({ sym: 'P' + i + 'USDT', dir: i % 2 === 0 ? 'LONG' : 'SHORT', price: 10 + i, retrace: 55, inv: '9.5', eff: 0.4 + (i % 10) * 0.01, totalVol24: 1e6 + i });
  }
  const packedMany = ctx.packSidebarPipelineV19_(manyPipe, manyPipe);
  assert.strictEqual(packedMany.wp.length, 120, 'packSidebarPipelineV19_ не должен резать waitPoi на 80 элементах');
  assert.strictEqual(packedMany.wb.length, 120, 'packSidebarPipelineV19_ не должен резать waitBos на 80 элементах');

  const bigBuckets = {};
  for (let i = 0; i < 450; i++) bigBuckets['COIN' + i + 'USDT'] = (i % 3 === 0 ? 'long' : (i % 3 === 1 ? 'short' : 'watch'));
  const store71 = {};
  const chunkCtx = vm.createContext({
    console, Math, Date, JSON, Number, String, Boolean, Array, Object, RegExp, Error, isFinite, isNaN, parseFloat, parseInt,
    Logger: { log: () => {} },
    Utilities: { newBlob: (s) => ({ getBytes: () => Buffer.from(String(s), 'utf8') }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(store71, k) ? store71[k] : null),
        setProperty: (k, v) => { assert(Buffer.byteLength(String(v), 'utf8') <= 9000, 'Ключ PropertiesService ' + k + ' превысил 9 КБ'); store71[k] = String(v); },
        setProperties: (map) => { store71.__batchCalls = (store71.__batchCalls || 0) + 1; Object.keys(map).forEach(k => { assert(Buffer.byteLength(String(map[k]), 'utf8') <= 9000, 'Ключ PropertiesService ' + k + ' превысил 9 КБ'); store71[k] = String(map[k]); }); },
        deleteProperty: (k) => { delete store71[k]; }
      })
    }
  });
  vm.runInContext(code, chunkCtx);
  chunkCtx.saveSidebarBucketsV19_(bigBuckets);
  assert.strictEqual(store71.__batchCalls, 1, 'F-02: чанки корзин должны записываться атомарно одним вызовом setProperties');
  assert(Number(store71.SIDEBAR_BUCKETS_V19_N) >= 2, 'Большая карта корзин (450 пар) должна сохраняться чанками');
  const restored = chunkCtx.readSidebarBucketsV19_();
  assert.strictEqual(Object.keys(restored).length, 450, 'Чанкованное чтение корзин должно восстановить все 450 пар без потерь');
  pass('Unlimited sidebar pipeline (>80) & atomic chunked PropertiesService buckets (450 pairs) verified');
}

// Тест 72: История POI — 3-уровневая группировка (Месяц -> Неделя -> День), стык года и отсутствие лимитов (600+ записей)
{
  const recs = [];
  // 600 записей через 6 месяцев + переход года 2026-12-31 -> 2027-01-01 + дубль
  const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'];
  for (let i = 0; i < 600; i++) {
    const mo = months[i % months.length];
    const day = String((i % 28) + 1).padStart(2, '0');
    const hh = String(i % 24).padStart(2, '0');
    recs.push({
      tsStr: mo + '-' + day + ' ' + hh + ':30',
      dir: i % 2 === 0 ? 'LONG' : 'SHORT',
      sym: 'H' + i + 'USDT',
      mkt: 'Крипто',
      price: 10 + i,
      poiLabel: 'OTE 62%',
      retracePct: 62,
      impBoundsStr: '9->12',
      invStr: '8.5 (5%)',
      invPrefix: '8.5',
      eff: 0.45,
      volStr: '$12M'
    });
  }
  // Специально добавим переход года (31 дек 2026 и 1 янв 2027) и точный дубль первой записи
  recs.push({ tsStr: '2026-12-31 23:30', dir: 'LONG', sym: 'BTCUSDT', mkt: 'Крипто', price: 95000, poiLabel: 'OB', retracePct: 55, impBoundsStr: '90000->98000', invStr: '90000 (5%)', invPrefix: '90000', eff: 0.5, volStr: '$5B' });
  recs.push({ tsStr: '2027-01-01 00:30', dir: 'SHORT', sym: 'ETHUSDT', mkt: 'Крипто', price: 3400, poiLabel: 'FVG', retracePct: 60, impBoundsStr: '3600->3200', invStr: '3600 (5%)', invPrefix: '3600', eff: 0.48, volStr: '$2B' });
  recs.push(Object.assign({}, recs[0])); // дубль

  const model = ctx.buildHistoryGroupedModelV19_(recs);
  assert.strictEqual(model.totalCount, 602, 'История не должна иметь искусственных лимитов и должна дедуплицировать повторы');
  assert.strictEqual(model.monthsCount, 6, 'Должно быть 6 месяцев');
  assert(model.monthGroups.length === 6 && model.weekGroups.length >= 6 && model.dayGroups.length >= 28, 'Должны быть сформированы группы Месяцев, Недель и Дней');
  assert.strictEqual(model.rows[0].kind, 'MONTH', 'Строка 4 должна быть заголовком самого свежего месяца');
  assert.strictEqual(model.rows[0].rowNum, 4, 'Нумерация строк модели должна начинаться со строки 4');
  // Проверяем строгое вложение групп: строка 4 не сдвигается, недели строго внутри месяцев, дни строго внутри недель
  model.monthGroups.forEach(mg => {
    assert(mg.startRow > 4 && mg.endRow >= mg.startRow, 'Группа месяца не должна захватывать строку 4');
    const childWeeks = model.weekGroups.filter(wg => wg.monthKey === mg.key);
    assert(childWeeks.length >= 1, 'В каждом месяце должна быть хотя бы 1 неделя');
    childWeeks.forEach(wg => {
      assert(wg.headerRow >= mg.startRow && wg.startRow > wg.headerRow && wg.endRow <= mg.endRow, 'Неделя должна быть строго вложена в свой месяц');
      const childDays = model.dayGroups.filter(dg => dg.weekKey === wg.key);
      assert(childDays.length >= 1, 'В каждой неделе должен быть хотя бы 1 день');
      childDays.forEach(dg => {
        assert(dg.headerRow >= wg.startRow && dg.startRow > dg.headerRow && dg.endRow <= wg.endRow, 'День должен быть строго вложен в свою неделю');
      });
    });
  });
  pass('History POI 3-level grouping (Month->Week->Day), year boundary, dedup & zero limits (602 records) verified');
}

// Тест 73: Время появления POI (сохранение firstSeen при удержании, новая запись при смене inv/повторном входе) + снятие потолка maxScanPairs
{
  const active = { 'LONG|BTCUSDT': { firstSeenStr: '2026-12-26 10:00', invPrefix: '90000' } };
  const longPoi = [
    { sym: 'BTCUSDT', mkt: 'Крипто', price: 93000, poiLabel: 'OTE', retracePct: 60, impBoundsStr: '90000->98000', invLvl: 90000, distInvPct: 3.2, eff: 0.45, totalVol24: 1e9 },
    { sym: 'SOLUSDT', mkt: 'Крипто', price: 180, poiLabel: 'OB', retracePct: 55, impBoundsStr: '170->200', invLvl: 170, distInvPct: 5.5, eff: 0.50, totalVol24: 5e8 }
  ];
  const shortPoi = [
    { sym: 'BTCUSDT', mkt: 'Крипто', price: 93000, poiLabel: 'FVG', retracePct: 65, impBoundsStr: '98000->90000', invLvl: 98000, distInvPct: 5.3, eff: 0.42, totalVol24: 1e9 }
  ];
  const fresh = ctx.assignFirstSeenAndCollectHistoryV19_(active, longPoi, shortPoi, '2026-12-26 10:30');
  assert.strictEqual(longPoi[0].firstSeenStr, '2026-12-26 10:00', 'Удерживаемая в POI пара должна сохранять исходное время появления');
  assert.strictEqual(longPoi[1].firstSeenStr, '2026-12-26 10:30', 'Новая пара в POI должна получать текущее время появления');
  assert.strictEqual(shortPoi[0].firstSeenStr, '2026-12-26 10:30', 'Противоположное направление должно фиксироваться как новое появление');
  assert.strictEqual(fresh.length, 2, 'В историю должны добавиться только 2 новых появления (SOL LONG и BTC SHORT), без дубля BTC LONG');

  // Если у BTC LONG сменился уровень инвалидации (новый 4H импульс), фиксируется новое появление
  const longPoiNewImp = [{ sym: 'BTCUSDT', mkt: 'Крипто', price: 95000, poiLabel: 'OTE', retracePct: 58, impBoundsStr: '92000->99000', invLvl: 92000, distInvPct: 3.1, eff: 0.47, totalVol24: 1e9 }];
  const fresh2 = ctx.assignFirstSeenAndCollectHistoryV19_(active, longPoiNewImp, [], '2026-12-26 14:30');
  assert.strictEqual(longPoiNewImp[0].firstSeenStr, '2026-12-26 14:30', 'Новый импульс с новым invLvl должен обновлять время появления');
  assert.strictEqual(fresh2.length, 1, 'Новый импульс должен записываться в историю');

  // Проверка отсутствия искусственного потолка 10000 в readSettingsV19_
  assert(!code.includes('Math.min(10000'), 'В readSettingsV19_ не должно оставаться искусственного потолка 10000 на maxScanPairs');
  pass('POI firstSeen timestamp persistence, new-impulse history logging & zero maxScanPairs cap verified');
}

// Тест 74: Walk-forward 0.00% zero-repainting (extractStrictSwingsV19_ + runStrictBosCheckV19_ + runLuxAlgoLegV19_)
{
  const bars = buildBarsFromPivots([100, 128, 114, 152, 134, 146, 122, 138, 108, 130, 118, 155, 136, 162], 7, 1.1);
  let prevSw = null, prevStrict = null, prevLux = null;
  let swRepaints = 0, strictRepaints = 0, luxRepaints = 0, steps = 0;
  for (let t = 35; t < bars.length; t++) {
    const slice = bars.slice(0, t + 1);
    const atr = ctx.calcAtr14V19_(slice);
    const sw = ctx.extractStrictSwingsV19_(slice, 5, 3, 2.0, atr);
    const sb = ctx.runStrictBosCheckV19_(slice, sw, atr, { strictR: 3, minClosePenAtr: 0.35 });
    const lx = ctx.runLuxAlgoLegV19_(slice, 5, atr);
    if (prevSw) {
      steps++;
      for (let k = 0; k < prevSw.length - 1; k++) {
        if (!sw[k] || sw[k].i !== prevSw[k].i || sw[k].t !== prevSw[k].t || sw[k].p !== prevSw[k].p) {
          swRepaints++;
          break;
        }
      }
      if (prevStrict.lastTagIdx >= 0 && sb.lastTagIdx !== t) {
        if (sb.lastTagIdx !== prevStrict.lastTagIdx || sb.lastTag !== prevStrict.lastTag || sb.dir !== prevStrict.dir) {
          strictRepaints++;
        }
      }
      if (prevLux.lastTagIdx >= 0 && lx.lastTagIdx !== t) {
        if (lx.lastTagIdx !== prevLux.lastTagIdx || lx.lastTag !== prevLux.lastTag || lx.dir !== prevLux.dir) {
          luxRepaints++;
        }
      }
    }
    prevSw = sw; prevStrict = sb; prevLux = lx;
  }
  assert(steps >= 40, 'Недостаточно шагов walk-forward: ' + steps);
  assert.strictEqual(swRepaints, 0, 'extractStrictSwingsV19_ не должен перерисовывать историю!');
  assert.strictEqual(strictRepaints, 0, 'runStrictBosCheckV19_ не должен перерисовывать историю!');
  assert.strictEqual(luxRepaints, 0, 'runLuxAlgoLegV19_ не должен перерисовывать историю!');
  pass('Walk-forward 0.00% zero-repainting across strict swings, Strict BOS & LuxAlgo BOS verified (' + steps + ' steps)');
}

// Тест 75: 100% паритет recomputeMtfForLivePriceV19_ с buildBtcMtfChainV19_ (dir/isRange/inPoi/masterCode/liq1d.swept)
{
  const bars1d = buildBarsFromPivots([100, 120, 108, 136, 122, 130, 124, 132, 125, 131], 8, 1.0);
  const bars4h = buildBarsFromPivots([115, 132, 122, 140, 128, 134], 10, 0.9);
  const bars1h = buildBarsFromPivots([126, 135, 129, 138, 131, 134], 10, 0.6);
  const bars15m = buildBarsFromPivots([131, 136, 132, 137, 133, 134], 10, 0.4);
  const baseLp = 134;
  const barsMap = { '1w': bars1d, '1d': bars1d, '4h': bars4h, '1h': bars1h, '15m': bars15m };
  const baseChain = ctx.buildBtcMtfChainV19_(barsMap, baseLp, { poiFibMin: 50, poiFibMax: 88 }, 'BTC');
  assert.notStrictEqual(baseChain.byTf['4h'].status, 'NO_DATA', 'Тест 75 обязан работать на реальных свечах, а не NO_DATA');
  for (const mult of [0.92, 0.97, 0.996, 1.004, 1.03, 1.08]) {
    const lp = Number((baseLp * mult).toFixed(4));
    const fresh = ctx.buildBtcMtfChainV19_(barsMap, lp, { poiFibMin: 50, poiFibMax: 88 }, 'BTC');
    const recomp = ctx.recomputeMtfForLivePriceV19_(JSON.parse(JSON.stringify(baseChain)), lp);
    assert.strictEqual(recomp.masterCode, fresh.masterCode, 'masterCode mismatch при lp=' + lp);
    assert.strictEqual(recomp.htfDir, fresh.htfDir, 'htfDir mismatch при lp=' + lp);
    assert.strictEqual(!!recomp.inHtfPoi, !!fresh.inHtfPoi, 'inHtfPoi mismatch при lp=' + lp);
    assert.strictEqual(recomp.ltfStatus, fresh.ltfStatus, 'ltfStatus mismatch при lp=' + lp);
    for (const k of ['1w', '1d', '4h', '1h', '15m']) {
      assert.strictEqual(recomp.byTf[k].dir, fresh.byTf[k].dir, 'TF ' + k + ' dir mismatch при lp=' + lp);
      assert.strictEqual(!!recomp.byTf[k].isRange, !!fresh.byTf[k].isRange, 'TF ' + k + ' isRange mismatch при lp=' + lp);
      assert.strictEqual(!!recomp.byTf[k].inPoi, !!fresh.byTf[k].inPoi, 'TF ' + k + ' inPoi mismatch при lp=' + lp);
      assert.strictEqual(recomp.byTf[k].status, fresh.byTf[k].status, 'TF ' + k + ' status mismatch при lp=' + lp);
    }
    if (ctx.canReuseManualMtfCacheV19_({ cachedPrice: baseLp, h4State: { st: 'ACTIVE' }, mtf: baseChain }, lp)) {
      assert.strictEqual(Boolean(recomp.liq1d && recomp.liq1d.swept), Boolean(fresh.liq1d && fresh.liq1d.swept), 'liq1d.swept mismatch при lp=' + lp);
    }
  }
  pass('recomputeMtfForLivePriceV19_ 100% cache parity with buildBtcMtfChainV19_ verified');
}

// Тест 76: Микроцены fmtPriceV19_, гарды cfg=undefined / impRange=0 / livePrice=0, и граничное округление 88.1% > 88%
{
  const microStr = ctx.fmtPriceV19_(1.23e-8);
  assert(microStr.includes('123') && Number(microStr) > 0, 'Микроцена 1.23e-8 не должна обнуляться: ' + microStr);
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 160], 8, 0.8);
  const stNoCfg = ctx.extract4hStructureStateV19_(bars, undefined);
  assert(stNoCfg && stNoCfg.st, 'extract4hStructureStateV19_ не должен падать без cfg');
  const evNoCfg = ctx.evaluateLivePoiFromStateV19_(stNoCfg, 145, undefined);
  assert(evNoCfg && evNoCfg.status, 'evaluateLivePoiFromStateV19_ не должен падать без cfg');
  const evBadPrice = ctx.evaluateLivePoiFromStateV19_(stNoCfg, 0, { poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(evBadPrice.status, 'NO_DATA', 'Невалидная livePrice=0 должна безопасно возвращать NO_DATA');
  const zeroImpSt = Object.assign({}, stNoCfg, { st: 'ACTIVE', dir: 'LONG', impHigh: 150, impLow: 150, invLvl: 140 });
  const evZeroImp = ctx.evaluateLivePoiFromStateV19_(zeroImpSt, 150, { poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(evZeroImp.status, 'NO_DATA', 'Нулевой диапазон импульса impRange=0 должен безопасно возвращать NO_DATA');
  const deepSt = { st: 'ACTIVE', dir: 'LONG', impLow: 100, impHigh: 200, invLvl: 100, eff: 0.5, atr: 2, obs: [], fvgs: [] };
  const evDeep = ctx.evaluateLivePoiFromStateV19_(deepSt, 111.96, { poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(evDeep.status, 'STRUCT_WAIT_POI');
  assert((evDeep.poiLabel || '').includes('88.1% > 88%'), 'Ожидалась метка 88.1% > 88%, получено: ' + evDeep.poiLabel);
  pass('Micro-price fmtPriceV19_, undefined/zero-range guards & 88.1%>88% boundary rounding verified:', microStr);
}

// Тест 77: computeCounterTrendRoomV19_ — точная геометрия ETHUSDT и все 7 краевых случаев
{
  const lp = 1577.1;
  const w1Short = { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 };
  const rW1 = ctx.computeCounterTrendRoomV19_(w1Short, lp);
  assert.strictEqual(rW1.state, 'BEFORE_POI');
  assert.strictEqual(rW1.nearestLabel, '50%');
  assert(Math.abs(rW1.nearestLvl - 2055.2) < 0.1, '1W 50% должен быть ~2055.2, получено: ' + rW1.nearestLvl);
  assert(rW1.text.includes('+30.3%') && rW1.text.includes('OB 1W') && rW1.text.includes('+66.5%') && rW1.text.includes('+78.0%'), 'Неверный текст 1W room: ' + rW1.text);

  const d1Long = { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80 };
  const rD1 = ctx.computeCounterTrendRoomV19_(d1Long, lp);
  assert.strictEqual(rD1.state, 'BEFORE_POI');
  assert(rD1.text.includes('1464.6') && rD1.text.includes('-7.1%') && rD1.text.includes('-10.3%') && rD1.text.includes('-17.3%'), 'Неверный текст 1D room: ' + rD1.text);

  const h4Long = { tf: '4h', label: '4H', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30 };
  const rH4 = ctx.computeCounterTrendRoomV19_(h4Long, lp);
  assert.strictEqual(rH4.state, 'BEFORE_POI');
  assert.strictEqual(rH4.nearestLabel, 'FVG');
  assert(rH4.text.includes('1520.8') && rH4.text.includes('-3.6%') && rH4.text.includes('-8.4%'), 'Неверный текст 4H room: ' + rH4.text);

  // INSIDE_POI, PAST_FIBMAX_BEFORE_STRONG, INVALIDATED, RANGE, micro-price, 0.0% boundary
  const rIn = ctx.computeCounterTrendRoomV19_(Object.assign({}, d1Long, { inPoi: true, retracePct: 60 }), 1432.4);
  assert.strictEqual(rIn.state, 'INSIDE_POI');
  assert(rIn.text.includes('Потолок слома 1D'));
  const rPast = ctx.computeCounterTrendRoomV19_(Object.assign({}, d1Long, { inPoi: false, retracePct: 90 }), 1335.9);
  assert.strictEqual(rPast.state, 'PAST_FIBMAX_BEFORE_STRONG');
  const rInv = ctx.computeCounterTrendRoomV19_(d1Long, 1300);
  assert.strictEqual(rInv.state, 'INVALIDATED');
  const rRng = ctx.computeCounterTrendRoomV19_({ tf: '1d', label: '1D', isRange: true, boxLo: 1400, boxHi: 1600 }, 1500);
  assert.strictEqual(rRng.state, 'RANGE');
  assert(rRng.text.includes('↑') && rRng.text.includes('↓'));
  const rMicro = ctx.computeCounterTrendRoomV19_({ tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1.0e-7, weakLvl: 2.0e-7, fibMin: 50, fibMax: 85, retracePct: 10 }, 1.9e-7);
  assert.strictEqual(rMicro.state, 'BEFORE_POI');
  assert(!rMicro.text.includes('-0.0%'), 'Не должно быть -0.0%');
  const rZero = ctx.computeCounterTrendRoomV19_({ tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, retracePct: 50 }, 150.0001);
  assert(!rZero.text.includes('-0.0%'), 'Граница 0.0% не должна давать -0.0%: ' + rZero.text);
  pass('computeCounterTrendRoomV19_ ETHUSDT exact geometry & all 7 edge cases verified');
}

// Тест 78: populateMtfRolesAndRoomV19_ — запас хода в roleHuman и строгий запрет торговых сигналов
{
  const lp = 1577.1;
  const byTf = {
    '1w': { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, zone: 'Discount', obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 },
    '1d': { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, zone: 'Premium', obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80, hasDisp: true, hasFvg: true },
    '4h': { tf: '4h', label: '4H', dir: 'LONG', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, zone: 'Premium', obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30, hasDisp: true, hasFvg: true },
    '1h': { tf: '1h', label: '1H', dir: 'SHORT', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, retracePct: 20, zone: 'Discount' },
    '15m': { tf: '15m', label: '15m', dir: 'SHORT', minorDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, retracePct: 30, zone: 'Discount' }
  };
  const sum = ctx.populateMtfRolesAndRoomV19_(byTf, lp, 'ETHUSDT');
  assert(sum.h4SubFakeBos === true && sum.h1FakeBos === true, 'Ожидались h4SubFakeBos и h1FakeBos');
  assert(byTf['1d'].roleHuman.includes('Запас до 1W 50%: 2055.2 (+30.3%)'), '1D roleHuman без запаса до 1W: ' + byTf['1d'].roleHuman);
  assert(byTf['4h'].roleHuman.includes('Запас до 4H FVG: 1520.8 (-3.6%)'), '4H roleHuman без запаса до 4H FVG: ' + byTf['4h'].roleHuman);
  assert(byTf['1h'].roleHuman.includes('До 4H FVG: 1520.8 (-3.6%)') && byTf['1h'].roleHuman.includes('До 1D 50%: 1464.6 (-7.1%)'), '1H roleHuman без запаса: ' + byTf['1h'].roleHuman);
  assert(byTf['15m'].roleHuman.includes('До 4H FVG: 1520.8 (-3.6%)'), '15m roleHuman без запаса: ' + byTf['15m'].roleHuman);
  const forbidden = /(tvx|твх|стоп-лосс|тейк-профит|покупай|продавай|stop-loss|take-profit)/i;
  for (const k of ['1w', '1d', '4h', '1h', '15m']) {
    assert(!forbidden.test(byTf[k].roleHuman || ''), 'Запрещённые торговые сигналы в ' + k + ': ' + byTf[k].roleHuman);
  }
  pass('populateMtfRolesAndRoomV19_ counter-trend room formatting & zero-signal invariant verified');
}

// Тест 79: 100% cache parity recomputeMtfForLivePriceV19_ по roleHuman, ctRoom, masterHuman и ltfHuman
{
  const bars1d = buildBarsFromPivots([100, 140, 120, 180, 150, 210], 14, 1.8);
  const bars4h = buildBarsFromPivots([180, 200, 188, 210, 195, 205], 12, 0.9);
  const bars1h = buildBarsFromPivots([205, 198, 202, 193, 197, 190], 10, 0.5);
  const bars15m = buildBarsFromPivots([197, 192, 195, 190, 193, 189], 10, 0.3);
  const barsByTf = { '1w': [], '1d': bars1d, '4h': bars4h, '1h': bars1h, '15m': bars15m };
  const cfg = { swingLen: 5, poiFibMin: 50, poiFibMax: 88 };
  const baseLp = bars15m[bars15m.length - 1].c;
  const baseChain = ctx.buildBtcMtfChainV19_(barsByTf, baseLp, cfg, 'ETHUSDT');
  for (const mult of [0.90, 0.96, 1.04, 1.10]) {
    const lp = Number((baseLp * mult).toFixed(4));
    const fresh = ctx.buildBtcMtfChainV19_(barsByTf, lp, cfg, 'ETHUSDT');
    const recomp = ctx.recomputeMtfForLivePriceV19_(JSON.parse(JSON.stringify(baseChain)), lp);
    assert.strictEqual(recomp.masterHuman, fresh.masterHuman, 'masterHuman mismatch при lp=' + lp);
    assert.strictEqual(recomp.ltfHuman, fresh.ltfHuman, 'ltfHuman mismatch при lp=' + lp);
    assert.strictEqual(recomp.h4SubFakeBos, fresh.h4SubFakeBos, 'h4SubFakeBos mismatch при lp=' + lp);
    assert.strictEqual(recomp.h1FakeBos, fresh.h1FakeBos, 'h1FakeBos mismatch при lp=' + lp);
    for (const k of ['1w', '1d', '4h', '1h', '15m']) {
      assert.strictEqual(recomp.byTf[k].roleHuman, fresh.byTf[k].roleHuman, 'TF ' + k + ' roleHuman mismatch при lp=' + lp);
      const fState = fresh.byTf[k].ctRoom ? fresh.byTf[k].ctRoom.state : null;
      const rState = recomp.byTf[k].ctRoom ? recomp.byTf[k].ctRoom.state : null;
      assert.strictEqual(rState, fState, 'TF ' + k + ' ctRoom.state mismatch при lp=' + lp);
    }
  }
  pass('recomputeMtfForLivePriceV19_ 100% cache parity on roleHuman, ctRoom, masterHuman & ltfHuman verified');
}


// Тест 80: 1W room-to-POI + 1D vs 1W ETHUSDT + отрицательный retracePct (beyondExtreme)
{
  const lp = 1577.1;
  const byTf = {
    '1w': { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, zone: 'Discount', obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 },
    '1d': { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, zone: 'Premium', obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80, hasDisp: true, hasFvg: true },
    '4h': { tf: '4h', label: '4H', dir: 'LONG', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, zone: 'Premium', obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30, hasDisp: true, hasFvg: true },
    '1h': { tf: '1h', label: '1H', dir: 'SHORT', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, retracePct: 20, zone: 'Discount' },
    '15m': { tf: '15m', label: '15m', dir: 'SHORT', minorDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, retracePct: 30, zone: 'Discount' }
  };
  const sum = ctx.populateMtfRolesAndRoomV19_(byTf, lp, 'ETHUSDT');
  assert.strictEqual(sum.d1VsW1, true, 'Ожидался флаг d1VsW1=true для ETHUSDT');
  assert(byTf['1w'].roleHuman.includes('Запас до 1W 50%: 2055.2 (+30.3%)'), '1W должен показывать запас до 1W 50%: ' + byTf['1w'].roleHuman);
  assert(byTf['1d'].roleHuman.includes('Запас до 1W 50%: 2055.2 (+30.3%)'), '1D должен показывать запас до 1W 50%: ' + byTf['1d'].roleHuman);
  // Отрицательный retracePct (новый экстремум за Weak)
  const extRoom = ctx.computeCounterTrendRoomV19_({ tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1300, weakLvl: 1600, fibMin: 50, fibMax: 85 }, 1650);
  assert.strictEqual(extRoom.state, 'BEFORE_POI');
  assert.strictEqual(extRoom.beyondExtreme, true, 'Ожидался beyondExtreme=true при цене выше Weak');
  assert(extRoom.text.includes('(за Weak)'), 'Ожидалась пометка (за Weak): ' + extRoom.text);
  pass('1W room-to-POI, d1VsW1 & beyondExtreme (negative retracePct) verified');
}

// Тест 81: buildManualCardDataV19_ Block 1 (строки 5, 7, 9 Fib, 10 OB/FVG)
{
  const lp = 1577.1;
  const byTf = {
    '1w': { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, zone: 'Discount', obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 },
    '1d': { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, zone: 'Premium', obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80, hasDisp: true, hasFvg: true },
    '4h': { tf: '4h', label: '4H', dir: 'LONG', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, zone: 'Premium', obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30, hasDisp: true, hasFvg: true },
    '1h': { tf: '1h', label: '1H', dir: 'SHORT', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, retracePct: 20, zone: 'Discount' },
    '15m': { tf: '15m', label: '15m', dir: 'SHORT', minorDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, retracePct: 30, zone: 'Discount' }
  };
  const mtf = Object.assign({ byTf, rows: ['1w','1d','4h','1h','15m'].map(k => byTf[k]) }, ctx.populateMtfRolesAndRoomV19_(byTf, lp, 'ETHUSDT'));
  const pre = {
    h4Res: {
      status: 'STRUCT_WAIT_POI', dir: 'SHORT', inPoi: false, retracePct: 27,
      impBoundsStr: '1445.3 – 1625.4', invLvl: 1445.3, distInvPct: 8.4, eff: 0.62,
      oteZoneStr: '1535.3 – 1477.7', obZoneStr: '1445.3 – 1507.9', fvgZoneStr: '1519.0 – 1520.8',
      hitOte: false, hitOb: false, hitFvg: false, reason: 'Откат против 1D'
    },
    mtf
  };
  const card = ctx.buildManualCardDataV19_('ETHUSDT', 'SHORT', { price: lp, chgPct: 1.2, bv24: 5e7, vol7Override: 1e9, precomputed: pre }, {}, { minEff: 0.35, poiFibMin: 50, poiFibMax: 88 }, {}, 'BTC LuxAlgo: —', null);
  assert.strictEqual(card.cardRows.length, 8, 'В блоке 1 должно остаться ровно 8 строк');
  assert(card.cardRows[0].exp.includes('До 1D 50%: 1464.6 (-7.1%)'), 'Row 5 без запаса 1D: ' + card.cardRows[0].exp);
  assert(card.cardRows[2].exp.includes('1D против 1W: До 1W 50%: 2055.2 (+30.3%)'), 'Row 7 без запаса 1D≠1W: ' + card.cardRows[2].exp);
  assert(card.cardRows[4].exp.includes('до края -2.7%') || card.cardRows[4].exp.includes('до края -2.6%'), 'Row 9 Fib без % дистанции: ' + card.cardRows[4].exp);
  assert(card.cardRows[5].exp.includes('OB: до края') && card.cardRows[5].exp.includes('FVG: до края'), 'Row 10 OB/FVG без % дистанции: ' + card.cardRows[5].exp);
  pass('buildManualCardDataV19_ Block 1 room-to-POI in rows 5, 7, 9, 10 verified');
}

// Тест 82: masterHuman и ltfHuman баннеры содержат запас хода и флаг 1D≠1W
{
  const lp = 1577.1;
  const byTf = {
    '1w': { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, zone: 'Discount', obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 },
    '1d': { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, zone: 'Premium', obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80, hasDisp: true, hasFvg: true },
    '4h': { tf: '4h', label: '4H', dir: 'LONG', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, zone: 'Premium', obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30, hasDisp: true, hasFvg: true },
    '1h': { tf: '1h', label: '1H', dir: 'SHORT', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, retracePct: 20, zone: 'Discount' },
    '15m': { tf: '15m', label: '15m', dir: 'SHORT', minorDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, retracePct: 30, zone: 'Discount' }
  };
  const sum = ctx.populateMtfRolesAndRoomV19_(byTf, lp, 'ETHUSDT');
  assert(sum.masterHuman.includes('1D≠1W') && sum.masterHuman.includes('До 4H FVG: 1520.8 (-3.6%)') && sum.masterHuman.includes('До 1W 50%: 2055.2 (+30.3%)'), 'masterHuman без флага/запаса: ' + sum.masterHuman);
  assert(sum.ltfHuman.includes('До 4H FVG: 1520.8 (-3.6%)') && sum.ltfHuman.includes('1W 50%: 2055.2 (+30.3%)'), 'ltfHuman без запаса: ' + sum.ltfHuman);
  pass('masterHuman & ltfHuman banners room-to-POI and 1D≠1W flag verified');
}

// Тест 83: Восстановление устаревшего кэша (mixed-case byTf, без label/ctRoom/roleHuman)
{
  const stale = {
    priceUsed: 1550,
    byTf: {
      '1W': { tf: '1W', dir: 'SHORT', biasDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, atr: 350 },
      '1D': { tf: '1D', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, atr: 80 },
      '4H': { tf: '4H', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, atr: 30 },
      '1H': { tf: '1H', dir: 'SHORT', biasDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, atr: 15 },
      '15M': { tf: '15M', dir: 'SHORT', biasDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, atr: 8 }
    },
    rows: []
  };
  const rec = ctx.recomputeMtfForLivePriceV19_(stale, 1577.1);
  assert(rec.byTf['1w'] && rec.byTf['1w'].label === '1W', 'Ожидалась нормализация ключа 1w и label 1W');
  assert(rec.byTf['1d'].ctRoom && rec.byTf['1d'].ctRoom.state === 'BEFORE_POI', 'Ожидалось восстановление ctRoom на 1D');
  assert(rec.byTf['1w'].roleHuman.includes('Запас до 1W 50%: 2055.2 (+30.3%)'), 'Ожидалось восстановление 1W roleHuman');
  assert(rec.masterHuman && rec.masterHuman.includes('1D≠1W'), 'Ожидалось восстановление masterHuman');
  assert.strictEqual(rec.rows.length, 5, 'recomputeMtfForLivePriceV19_ обязан восстанавливать 5 строк out.rows из byTf');
  pass('Stale pre-deploy cache recovery (mixed-case byTf & missing label/ctRoom) verified');
}

// Тест 84: Кириллический аудит нулевых торговых сигналов + 7 вкладок в KEEP_TABS_V19
{
  const lp = 1577.1;
  const byTf = {
    '1w': { tf: '1w', label: '1W', dir: 'SHORT', isRange: false, inPoi: false, strongLvl: 2806.6, weakLvl: 1303.8, fibMin: 50, fibMax: 79, retracePct: 18, zone: 'Discount', obLo: 2626.4, obHi: 2806.6, fvgs: [{ lo: 2159.3, hi: 2173.0 }], atr: 350 },
    '1d': { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 1303.8, weakLvl: 1625.4, fibMin: 50, fibMax: 85, retracePct: 15, zone: 'Premium', obLo: 1303.8, obHi: 1414.4, fvgs: [], atr: 80, hasDisp: true, hasFvg: true },
    '4h': { tf: '4h', label: '4H', dir: 'LONG', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1445.3, weakLvl: 1625.4, fibMin: 62, fibMax: 82, retracePct: 27, zone: 'Premium', obLo: 1445.3, obHi: 1507.9, fvgs: [{ lo: 1519.0, hi: 1520.8 }], atr: 30, hasDisp: true, hasFvg: true },
    '1h': { tf: '1h', label: '1H', dir: 'SHORT', subDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1600, weakLvl: 1550, fibMin: 50, fibMax: 65, retracePct: 20, zone: 'Discount' },
    '15m': { tf: '15m', label: '15m', dir: 'SHORT', minorDir: 'SHORT', isRange: false, inPoi: false, strongLvl: 1590, weakLvl: 1570, fibMin: 50, fibMax: 65, retracePct: 30, zone: 'Discount' }
  };
  const sum = ctx.populateMtfRolesAndRoomV19_(byTf, lp, 'ETHUSDT');
  const forbidden = /(tvx|твх|стоп-лосс|тейк-профит|точка входа|покупай|продавай|сигнал|stop-loss|take-profit|entry point)/i;
  const allTexts = [sum.masterHuman, sum.ltfHuman, ...['1w','1d','4h','1h','15m'].map(k => byTf[k].roleHuman || '')];
  for (const t of allTexts) {
    assert(!forbidden.test(t), 'Запрещённое слово в тексте: ' + t);
  }
  assert.strictEqual(vm.runInContext('KEEP_TABS_V19.length', ctx), 7, 'В KEEP_TABS_V19 должно быть ровно 7 вкладок (одна вкладка ИСТОРИЯ POI)');
  pass('Zero-signal Cyrillic audit & 7-tab single-history invariant verified');
}


// Тест 85 (AUD-02): !isFreshImpulse close-only после 2-свечного BOS не стирает WAIT_BOS/BROKEN 1-барным SFP
{
  const cfg85 = { swingLen: 5, minEff: 0.20, poiFibMin: 50, poiFibMax: 88 };
  // 5+ чередующихся свингов, последний подтверждённый sw[4] = L:145 (5+ баров справа, пик 192 ещё не подтверждён как свинговый H)
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 175, 145], 10, 0.8);
  const lastTs = bars[bars.length - 1].ts;
  const h4Ms = 4 * 3600 * 1000;
  const mk = (idx, o, h, l, c) => ({ ts: lastTs + idx * h4Ms, o, h, l, c, v: 100 });
  // 3 свечи подъёма от 145 к 172 + 2 свечи BOS > 175 (подтверждают sw[4]=L:145, но не делают 192 пивотом)
  bars.push(mk(1, 146, 156, 146, 155));
  bars.push(mk(2, 155, 165, 154, 164));
  bars.push(mk(3, 164, 173, 163, 172));
  bars.push(mk(4, 172, 185, 171, 183));
  bars.push(mk(5, 183, 192, 182, 190));
  // Откат в 60% POI (imp 145..192 -> 50%=168.5, 60%=163.8) + отскок >= 1.5*ATR
  bars.push(mk(6, 189, 190, 163, 168));
  bars.push(mk(7, 168, 186, 167, 184));
  // 1-барный SFP тенью выше 192 (c=166 < 192) с пробоем bounceInv=163 (l=158)
  bars.push(mk(8, 184, 195, 158, 166));
  const st = ctx.extract4hStructureStateV19_(bars, cfg85);
  assert.strictEqual(st.st, 'BROKEN', 'AUD-02: SFP-тень после 2-свечного BOS не должна обнулять слом bounceInv (получено ' + JSON.stringify(st) + ')');
  pass('AUD-02: !isFreshImpulse close-only tail BOS preserves bounceInv break against 1-bar SFP');
}

// Тест 86 (AUD-04): canReuseManualMtfCacheV19_ инвалидирует кэш при пробое магнита + recompute сбрасывает isFreshBos на RANGE
{
  const cached = {
    cachedPrice: 100.0,
    h4State: { st: 'ACTIVE' },
    mtf: {
      liq1d: { nearestBsl: { lvl: 100.3, kind: 'PDH', distPct: 0.3 }, nearestSsl: { lvl: 99.4, kind: 'PDL', distPct: 0.6 } },
      liq4h: null
    }
  };
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cached, 100.2), true, 'До пробоя магнита (<0.8%) кэш валиден');
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cached, 100.6), false, 'AUD-04: при пробое BSL 100.3 кэш должен сбрасываться');
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cached, 99.3), false, 'AUD-04: при пробое SSL 99.4 кэш должен сбрасываться');

  const mtfRng = {
    priceUsed: 100,
    byTf: {
      '1w': { tf: '1w', label: '1W', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 80, weakLvl: 120, atr: 5 },
      '1d': { tf: '1d', label: '1D', dir: 'LONG', biasDir: 'LONG', isRange: false, rangeCondMet: true, rangeScore: 4, boxLo: 95, boxHi: 105, atr: 5, lastEvent: 'BOS', barsSinceEvent: 1, isFreshBos: true, strongLvl: 90, weakLvl: 110 },
      '4h': { tf: '4h', label: '4H', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 95, weakLvl: 105, atr: 2 },
      '1h': { tf: '1h', label: '1H', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 98, weakLvl: 102, atr: 1 },
      '15m': { tf: '15m', label: '15m', dir: 'LONG', biasDir: 'LONG', isRange: false, inPoi: false, strongLvl: 99, weakLvl: 101, atr: 0.5 }
    },
    rows: []
  };
  const rec = ctx.recomputeMtfForLivePriceV19_(mtfRng, 100);
  assert.strictEqual(rec.byTf['1d'].isRange, true, '1D должен переключиться в RANGE внутри коробки');
  assert.strictEqual(rec.byTf['1d'].isFreshBos, false, 'AUD-04: isFreshBos обязан сброситься при переходе в RANGE');
  pass('AUD-04: cache invalidation on magnet break & isFreshBos reset on RANGE toggle verified');
}

// Тест 87 (AUD-01 + AUD-06 + AUD-11): порядок миграции истории, O(1) collapse, ScriptLock и emailTo валидация
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  const idxMig = src.indexOf("ss.getSheetByName('🟢 ИСТОРИЯ LONG') || ss.getSheetByName('🔴 ИСТОРИЯ SHORT')");
  const idxDel = src.indexOf('if (KEEP_TABS_V19.indexOf(sh.getName()) < 0 && remaining > 1)');
  assert(idxMig > 0 && idxDel > idxMig, 'AUD-01: миграция временных вкладок истории должна идти ДО их удаления');
  assert(src.includes('ensureHistoryTabV19_(ss);'), 'AUD-01: cleanupAndOrderTabsV19_ должен вызывать ensureHistoryTabV19_(ss)');
  assert(src.includes('ss.insertSheet(TAB_HISTORY_V19, Math.min(3, ss.getSheets().length))'), 'AUD-01: ensureHistoryTabV19_ должен безопасно вставлять вкладку на позицию 3');
  assert(src.includes('sh.collapseAllRowGroups();') && !src.includes('sh.getRowGroup(g.startRow, 3).collapse()'), 'AUD-06: рендер истории обязан использовать O(1) collapseAllRowGroups');
  assert(src.includes('const handledKey = runManualCheckV19_(ss, sh, true)'), 'AUD-05: onEditV195 должен сравнивать afterKey с handledKey');
  assert(src.includes('Math.max(sh.getLastRow(), Math.min(sh.getMaxRows(), 4))'), 'AUD-11: renderPoiTabV19_ должен разъединять строку 4 даже при пустом A4');
  assert(!src.includes('sweptInv'), 'AUD-11: мёртвый код sweptInv должен быть удалён');
  pass('AUD-01/05/06/11 structural & runtime safety invariants verified');
}

// Тест 88 (AUD-08 + AUD-09 + AUD-10): Sidebar micro-price fmtPrice + deploy script R15/R13 gate + docs 7 tabs
{
  const sbHtml = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  const m = sbHtml.match(/function fmtPrice\(p\)\s*\{[\s\S]*?\n\s*\}/);
  assert(m, 'fmtPrice не найден в Sidebar.html');
  const fmtPrice = vm.runInNewContext('(' + m[0] + ')');
  assert.strictEqual(fmtPrice(1.23e-8), '0.00000001230', 'AUD-10: Sidebar fmtPrice должен сохранять значимые цифры для микроцен');
  const depSh = fs.readFileSync(path.join(__dirname, '..', 'deploy_live_v1831.command'), 'utf8');
  assert(depSh.includes('node tests/test_luxalgo_v19.js') && depSh.includes('git status --porcelain -- apps_script tests'), 'AUD-08: deploy_live_v1831.command должен проверять R15 и чистоту git');
  const invMd = fs.readFileSync(path.join(__dirname, '..', 'docs', 'rules', 'INVARIANT_RULES.md'), 'utf8');
  assert(invMd.includes('Строго 7 вкладок') && invMd.includes('📜 ИСТОРИЯ POI'), 'AUD-09: INVARIANT_RULES.md R6 должен описывать 7 вкладок');
  pass('AUD-08/09/10 Sidebar micro-price, deploy R15/R13 gate & 7-tab docs verified');
}


// Тест 89 (diff-audit): computeCounterTrendRoomV19_ игнорирует retracePct: null/устаревший и считает по livePrice
{
  const rowNull = { tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, retracePct: null };
  // livePrice=110 -> реальный откат 90% (> fibMax 85%), не должно превращаться в retracePct=0 / BEFORE_POI
  const r1 = ctx.computeCounterTrendRoomV19_(rowNull, 110);
  assert.strictEqual(r1.state, 'PAST_FIBMAX_BEFORE_STRONG', 'retracePct:null при 90% откате должен давать PAST_FIBMAX_BEFORE_STRONG, а не ' + r1.state);
  const rowStale = Object.assign({}, rowNull, { retracePct: 10 });
  const r2 = ctx.computeCounterTrendRoomV19_(rowStale, 110);
  assert.strictEqual(r2.state, 'PAST_FIBMAX_BEFORE_STRONG', 'Устаревший retracePct=10 при lp=110 должен пересчитываться по livePrice');
  // sweepExt guard в canReuseManualMtfCacheV19_
  const cachedSw = { cachedPrice: 100, h4State: { st: 'ACTIVE' }, mtf: { liq1d: { swept: true, sweep: { side: 'BSL', sweepExt: 100.4 }, nearestBsl: { lvl: 105 }, nearestSsl: { lvl: 95 } }, liq4h: null } };
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cachedSw, 100.5), false, 'Пробой sweepExt (100.4) должен сбрасывать кэш');
  pass('Diff-audit: computeCounterTrendRoomV19_ live retracePct (no null->0) & sweepExt cache guard verified');
}

// Тест 90 (diff-audit): safe insertSheet index при <3 вкладках, !isFreshImpulse beyond-only & onEditV195 return handledKey
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('ss.insertSheet(TAB_HISTORY_V19, Math.min(3, ss.getSheets().length))'), 'ensureHistoryTabV19_ обязан клэмпить индекс вставки по ss.getSheets().length');
  assert(src.includes("return '|' + rawDir;"), 'runManualCheckV19_ при пустом B2 обязан возвращать |rawDir');
  assert(src.includes("typeof handledKey === 'string' && afterKey !== handledKey"), 'onEditV195 обязан сравнивать handledKey даже при пустом B2');
  const mcStart = src.indexOf('function runManualCheckV19_');
  const mcEnd = src.indexOf('function ensureLiveTabV19_');
  const mcBody = src.slice(mcStart, mcEnd);
  assert(!/\breturn;\s*\n/.test(mcBody), 'В runManualCheckV19_ не должно оставаться голых return; без handledKey');
  assert(src.includes('const hasValidCloseExt = bosConfirmed'), '!isFreshImpulse обязан проверять hasValidCloseExt по close-only runExt');
  pass('Diff-audit: safe insertSheet clamp, zero bare return in runManualCheckV19_ & hasValidCloseExt verified');
}

// Тест 91 (cache-parity): recomputeMtfForLivePriceV19_ синхронизирует fvgStr (matchedFvg || bestFvg) и RANGE hitOb/hitFvg=false
{
  const h4Row = {
    tf: '4h', label: '4H', status: 'OK', dir: 'LONG', biasDir: 'LONG', isRange: false,
    strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, atr: 2,
    obLo: 118, obHi: 122,
    fvgs: [{ lo: 130, hi: 134 }, { lo: 162, hi: 166 }],
    fvgStr: '130.0 – 134.0',
    retracePct: 50, inOte: true, hitOb: false, hitFvg: false, inPoi: true
  };
  const baseMtf = { priceUsed: 150, byTf: { '4h': h4Row }, rows: [h4Row] };
  // Цена заходит во второй FVG (162-166): fvgStr должен переключиться на matchedFvg
  const mHit = ctx.recomputeMtfForLivePriceV19_(baseMtf, 164);
  assert.strictEqual(mHit.byTf['4h'].hitFvg, true, 'При lp=164 hitFvg должен быть true');
  assert(mHit.byTf['4h'].fvgStr.includes('162') && mHit.byTf['4h'].fvgStr.includes('166'), 'fvgStr должен обновиться на активный FVG 162–166, получено: ' + mHit.byTf['4h'].fvgStr);
  // Цена уходит из обоих FVG (lp=180): fvgStr должен вернуться на bestFvg (130-134, ближе к центру 50-85%)
  const mMiss = ctx.recomputeMtfForLivePriceV19_(mHit, 180);
  assert.strictEqual(mMiss.byTf['4h'].hitFvg, false, 'При lp=180 hitFvg должен стать false');
  assert(mMiss.byTf['4h'].fvgStr.includes('130') && mMiss.byTf['4h'].fvgStr.includes('134'), 'Вне FVG fvgStr должен вернуться к bestFvg 130–134, получено: ' + mMiss.byTf['4h'].fvgStr);
  // В режиме RANGE hitOb/hitFvg в analyzeSmcTfV19_ также обязаны быть false (исходный инвариант)
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('const hitOb = (!rng.isRange) && ob ?'), 'analyzeSmcTfV19_ обязан сбрасывать hitOb в false при rng.isRange');
  assert(src.includes('if (!rng.isRange) {\n    const fvgTol = 0.10 * atr;'), 'analyzeSmcTfV19_ обязан пропускать FVG-хит при rng.isRange');
  pass('Cache-parity: recomputeMtfForLivePriceV19_ fvgStr sync & RANGE hitOb/hitFvg=false verified');
}

// Тест 92 (perf-audit): TTL fetchExternalVolsV19_ = 3300с, батч setFontSizes в renderHistoryTabV19_ и deferRender-буфер истории
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('const ttl = (okCount >= 5) ? 3300 : 300;') && src.includes('cachePutChunkedV19_(CACHE_KEY, result, ttl)'), 'fetchExternalVolsV19_ должен кэшировать на 3300с при okCount >= 5 (иначе 300с)');
  assert(src.includes('.setFontSizes(fss)'), 'renderHistoryTabV19_ должен применять setFontSizes батчем');
  assert(!src.includes('merge().setFontSize(m.fs)'), 'В mergeRows.forEach не должно быть поштучного setFontSize/setHorizontalAlignment');
  assert(src.includes('deferRender: (Date.now() - t0) > 260000'), 'run4hPoiScanV19_ должен передавать deferRender при t0 > 260с');
  assert(src.includes("const PENDING_KEY = 'PENDING_HISTORY_RECS_V19'"), 'appendAndRenderHistoryV19_ должен буферизовать отложенные записи');
  pass('Perf-audit: 3300s ext-vol TTL, batched setFontSizes & deferRender history buffer verified');
}

// Тест 93 (UI-contract audit — Код.js): NONE(undefined%), w1 RANGE -> htfDir, -0.0% SSL, micro-price 4 sig figs, fail-closed /kline
{
  const mkRow = (tf, label, extra) => Object.assign({
    tf, label, dir: 'NONE', biasDir: 'NONE', isRange: false, inPoi: false, inOte: false,
    hasDisp: false, hasFvg: false, subDir: 'NONE', zone: '—', status: 'NO_DATA'
  }, extra || {});
  const byTf = {
    '1w': mkRow('1w', '1W', { dir: 'RANGE', biasDir: 'LONG', isRange: true, boxLo: 90, boxHi: 110, rangePosPct: 50, rangeScore: 4, boxAge: 5 }),
    '1d': mkRow('1d', '1D', { dir: 'NONE' }), // retracePct намеренно отсутствует (как при NO_DATA/CHOP)
    '4h': mkRow('4h', '4H', { dir: 'LONG', biasDir: 'LONG', retracePct: 40, zone: 'Premium', strongLvl: 95, weakLvl: 105, fibMin: 50, fibMax: 85 }),
    '1h': mkRow('1h', '1H', { dir: 'LONG', biasDir: 'LONG', retracePct: 30 }),
    '15m': mkRow('15m', '15m', { dir: 'LONG', biasDir: 'LONG', retracePct: 20 })
  };
  const pop = ctx.populateMtfRolesAndRoomV19_(byTf, 101, 'TESTUSDT');
  assert(!pop.shortCtx.includes('undefined'), 'shortCtx не должен содержать undefined: ' + pop.shortCtx);
  assert(!byTf['4h'].role.includes('Синхрон с 1D'), 'При 1D=NONE не должно быть ложного Синхрон с 1D: ' + byTf['4h'].role);
  assert(!byTf['4h'].roleHuman.includes('совпадает с днём'), 'При 1D=NONE не должно быть ложного совпадает с днём: ' + byTf['4h'].roleHuman);
  assert.strictEqual(pop.htfDir, 'NONE', 'При 1D=NONE и 1W=RANGE htfDir обязан быть NONE, а не ' + pop.htfDir);
  // -0.0% в ликвидности SSL
  const liqRow = ctx.formatLiquidityCardRowV19_({ ok: true, tf: '1d', swept: false, nearestBsl: { lvl: 105, distPct: 4.0, kind: 'EQH' }, nearestSsl: { lvl: 100.98, distPct: 0.02, kind: 'EQL' } }, '1D');
  assert(!liqRow.exp.includes('-0.0%') && !liqRow.shortTargets.includes('-0.0%') && liqRow.exp.includes('(0.0%, EQL'), 'Ликвидность не должна выводить -0.0%: ' + liqRow.exp);
  // Микро-цена 0.00000604 -> 4 значащие цифры и fmtZoneWithDistV19_ при alreadyInside=false
  assert(ctx.fmtPriceV19_(0.00000604).includes('604'), 'fmtPriceV19_(0.00000604) обязан сохранять 4 значащие цифры: ' + ctx.fmtPriceV19_(0.00000604));
  assert.strictEqual(ctx.fmtZoneWithDistV19_('0.00000590 – 0.00000600', 0.00000598, false), 'на границе (0.0%)', 'При alreadyInside=false не должно возвращаться цена внутри');
  // fail-closed /kline и запрет кэширования пустых 4H баров
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('if (scannedOk === 0 && liveInfo.count > 0)'), 'run4hPoiScanV19_ обязан завершаться fail-closed при scannedOk===0');
  assert(src.includes('if (h4Bars.length >= 20)'), 'runManualCheckV19_ не должен кэшировать пустые/битые /kline на 15 мин');
  pass('UI-contract audit (Код.js): zero undefined/-0.0%, w1 RANGE htfDir, micro-price precision & fail-closed /kline verified');
}

// Тест 94 (UI-contract audit — Sidebar.html): защита от dblclick, гонок loadData/refresh/bucket, fmtChg, $— и #dLink
{
  const sb = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Sidebar.html'), 'utf8');
  assert(sb.includes('inFlightSyncKey:') && sb.includes('syncKey === state.inFlightSyncKey'), 'Sidebar должен блокировать дубль RPC при dblclick/Enter');
  assert(sb.includes('inFlightBucket:') && sb.includes('if (state.inFlightBucket)'), 'applyData обязан учитывать inFlightBucket');
  assert(sb.includes('function fmtChg(v)'), 'Sidebar обязан форматировать % через fmtChg с защитой от -0.00% и NaN');
  assert(sb.includes("volStr === '—' ? '—' : ('$' + volStr)"), 'Sidebar не должен выводить $— при пустом объёме');
  assert(sb.includes("dLink.removeAttribute('href')"), 'При пустом списке #dLink обязан отключаться');
  assert(sb.includes('if (reqSeq !== state.refreshReqSeq || state.refreshInFlight) return;'), 'loadData обязан проверяться по refreshReqSeq');
  assert(sb.includes('if (s.aborted)'), 'refreshAllData обязан показывать предупреждение при aborted-скане');
  pass('UI-contract audit (Sidebar.html): dblclick dedup, race guards, fmtChg, $— & empty #dLink verified');
}

// Тест 95: Подсветка достигнутой ближайшей цели (магнита) в Ликвидность 1D / 4H (только RichText-фрагмент, белый фон, свежесть снятия)
{
  const hitSsl = ctx.formatLiquidityCardRowV19_({
    ok: true, tf: '4h', lookbackBars: 8, swept: false, sweep: null,
    nearestBsl: { lvl: 0.04534, distPct: 23.7, kind: 'Swing H' },
    nearestSsl: { lvl: 0.03650, distPct: 0.3, kind: 'Swing L' }
  }, '4H');
  assert.strictEqual(hitSsl.sslHit, true, 'При distPct=0.3% sslHit обязан быть true');
  assert.strictEqual(hitSsl.bslHit, false, 'При distPct=23.7% bslHit обязан быть false');
  assert.strictEqual(hitSsl.expBg, '#FFFFFF', 'Фон всей строки целей обязан оставаться белым #FFFFFF');
  assert(hitSsl.exp.includes('🎯 ↓ Цель снизу (SSL)') && hitSsl.exp.includes('ДОСТИГНУТА'), 'Текст SSL должен помечаться ДОСТИГНУТА: ' + hitSsl.exp);
  assert.strictEqual(hitSsl.expSpans.length, 1, 'Должен быть 1 RichText-спан только на достигнутую SSL цель');
  assert(hitSsl.exp.slice(hitSsl.expSpans[0].start, hitSsl.expSpans[0].end).includes('↓ Цель снизу (SSL)'), 'Спан обязан покрывать именно SSL сегмент');

  const sweptBslFresh = ctx.formatLiquidityCardRowV19_({
    ok: true, tf: '1d', lookbackBars: 5, swept: true,
    sweep: { side: 'BSL', kind: 'Swing H', lvl: 0.04350, barsAgo: 0 },
    nearestBsl: { lvl: 0.04534, distPct: 23.7, kind: 'PDH' },
    nearestSsl: { lvl: 0.02982, distPct: 18.7, kind: 'Swing L' }
  }, '1D');
  assert.strictEqual(sweptBslFresh.expBg, '#FFFFFF', 'Фон всей строки целей при снятии обязан оставаться белым #FFFFFF');
  assert(sweptBslFresh.exp.includes('✅ Достигнута: BSL 0.04350'), 'Для свежего снятия (barsAgo=0) должна отображаться метка: ' + sweptBslFresh.exp);
  assert.strictEqual(sweptBslFresh.expSpans.length, 1, 'Подсвечивается только фрагмент Достигнута');

  const sweptOld = ctx.formatLiquidityCardRowV19_({
    ok: true, tf: '1d', lookbackBars: 5, swept: true,
    sweep: { side: 'SSL', kind: 'Swing L', lvl: 49077.8, barsAgo: 4 },
    nearestBsl: { lvl: 50120, distPct: 2.0, kind: 'PDH' },
    nearestSsl: { lvl: 48623.6, distPct: 2.3, kind: 'PDL' }
  }, '1D');
  assert(!sweptOld.exp.includes('Достигнута:'), 'Старое снятие (barsAgo=4 на 1D) не должно помечаться Достигнута в целях: ' + sweptOld.exp);
  assert.strictEqual(sweptOld.expSpans.length, 0, 'Для старого снятия RichText-подсветки в целях быть не должно');
  pass('Liquidity target highlight: white cell bg, RichText-only reached target & fresh-sweep filter verified');
}

// Тест 96 (LIQ-01..LIQ-03): 4H sweep invalidation по livePrice/recompute + пробит вместо +4.7% при перелёте магнита
{
  const mk = (arr, stepMs) => arr.map((x, i) => ({ ts: 1700000000000 + i * stepMs, o: x[0], h: x[1], l: x[2], c: x[3], v: 1000 }));
  const b4h = [];
  for (let i = 0; i < 20; i++) b4h.push([100, 102, 98, 100]);
  b4h[10] = [100, 110, 99, 100];
  b4h[18] = [100, 111.5, 99, 109]; // WICK sweep 110, sweepExt = 111.5
  b4h[19] = [109, 110, 108, 109.5];
  const r4hBroken = ctx.analyzeLiquidityTfV19_(mk(b4h, 14400000), 120.0, { tf: '4h', pivotLR: 3, lookbackBars: 6, includePrevBar: false });
  assert.strictEqual(r4hBroken.swept, false, 'LIQ-01: 4H sweep обязан инвалидироваться при livePrice=120 > sweepExt=111.5');
  // recomputeMtfForLivePriceV19_ также обязан сбрасывать liq4h.swept и не инвертировать знак
  const mtf0 = {
    priceUsed: 100, rows: [], byTf: {},
    liq1d: { ok: true, tf: '1d', lookbackBars: 3, swept: false, sweep: null, nearestBsl: { kind: 'PDH', lvl: 102, distPct: 2.0 }, nearestSsl: { kind: 'PDL', lvl: 98, distPct: 2.0 } },
    liq4h: { ok: true, tf: '4h', lookbackBars: 6, swept: true, sweep: { side: 'BSL', kind: 'Swing H', lvl: 101, sweepExt: 101.5, barsAgo: 1 }, nearestBsl: { kind: 'Swing H', lvl: 105, distPct: 5.0 }, nearestSsl: { kind: 'Swing L', lvl: 95, distPct: 5.0 } }
  };
  const mtf1 = ctx.recomputeMtfForLivePriceV19_(mtf0, 107);
  assert.strictEqual(mtf1.liq4h.swept, false, 'LIQ-01: recompute обязан сбрасывать liq4h.swept при lp=107 > sweepExt=101.5');
  assert.strictEqual(mtf1.liq1d.nearestBsl, null, 'LIQ-02: при перелёте единственного BSL магнита без topBsl recompute обязан сбрасывать nearestBsl в null');
  const fmtCrossed = ctx.formatLiquidityCardRowV19_(Object.assign({}, mtf0.liq1d, { nearestBsl: { kind: 'PDH', lvl: 102, distPct: -4.67 } }), '1D');
  assert(fmtCrossed.exp.includes('пробит') && !fmtCrossed.exp.includes('+4.7%'), 'LIQ-02: при перелёте магнита не должно быть инверсии знака +4.7%: ' + fmtCrossed.exp);
  pass('LIQ-01+LIQ-02+LIQ-03: 4H sweep livePrice invalidation, recompute parity & crossed-magnet sign fix verified');
}

// Тест 97 (LIQ-04..LIQ-10): EQH brokenBetween по minPivot, barsAgo=undefined, NaN bar guard & LIQ_CFG_V19
{
  const mk = (arr, stepMs) => arr.map((x, i) => ({ ts: 1700000000000 + i * stepMs, o: x[0], h: x[1], l: x[2], c: x[3], v: 1000 }));
  const bEq = [];
  for (let i = 0; i < 22; i++) bEq.push([95, 97, 94, 95]);
  bEq[4] = [95, 100.0, 94, 95];  // Swing H #1
  bEq[9] = [95, 100.25, 94, 95]; // Не пивот (рядом выше на бар 11), но пробивает a.p=100.0 между свингами
  bEq[11] = [95, 100.3, 94, 95]; // Swing H #2
  const resEq = ctx.analyzeLiquidityTfV19_(mk(bEq, 86400000), 95, { tf: '1d', pivotLR: 2, lookbackBars: 3, includePrevBar: false });
  assert(resEq.nearestBsl && resEq.nearestBsl.kind !== 'EQH', 'LIQ-04: пробой нижнего пивота между свингами обязан отменять EQH: ' + JSON.stringify(resEq.nearestBsl));
  // barsAgo=undefined не даёт undefined св. назад и не помечает Достигнута
  const fmtNoAgo = ctx.formatLiquidityCardRowV19_({ ok: true, tf: '1d', lookbackBars: 3, swept: true, sweep: { side: 'SSL', kind: 'Swing L', lvl: 90 }, nearestBsl: { lvl: 110, distPct: 10, kind: 'PDH' }, nearestSsl: { lvl: 85, distPct: 15, kind: 'PDL' } }, '1D');
  assert(!fmtNoAgo.val.includes('undefined') && !fmtNoAgo.exp.includes('Достигнута:'), 'LIQ-05: barsAgo=undefined не должен выводить undefined или Достигнута: ' + fmtNoAgo.val + ' | ' + fmtNoAgo.exp);
  // LIQ_CFG_V19 единые константы
  assert.strictEqual(vm.runInContext('LIQ_CFG_V19.lookback1d', ctx), 3, 'LIQ-07/10: lookback1d обязан быть 3');
  assert.strictEqual(vm.runInContext('LIQ_CFG_V19.lookback4h', ctx), 6, 'LIQ-07/10: lookback4h обязан быть 6');
  pass('LIQ-04..LIQ-10: EQH minPivot brokenBetween, barsAgo guard, NaN safety & unified LIQ_CFG_V19 verified');
}

// Тест 98 (Antigravity Liquidity Audit П.1–П.3): maxWickIdx, everPierced, EQH shoulders, zombie/close-beyond invalidation, outer tie-breaker, dedupePools & negative distPct
{
  const mk = (arr, stepMs) => arr.map((x, i) => ({ ts: 1700000000000 + i * stepMs, o: x[0], h: x[1], l: x[2], c: x[3], v: 1000 }));
  // 1) n-3 PDH не даёт ложный WICK-свип на n-1
  const bPd = [];
  for (let i = 0; i < 16; i++) bPd.push([95000, 96000, 94000, 95000]);
  bPd[12] = [100000, 103000, 99000, 100000]; // n-4
  bPd[13] = [99000, 100000, 98000, 99000];   // n-3 (не пивот)
  bPd[14] = [98000, 98500, 97500, 98200];    // n-2 (inside day)
  bPd[15] = [98000, 100500, 97500, 99000];   // n-1: пробил реальный PDH 98500 телом, кольнул n-3 (100000)
  const rPd = ctx.analyzeLiquidityTfV19_(mk(bPd, 86400000), 99000, { tf: '1d', pivotLR: 2, lookbackBars: 3, includePrevBar: true });
  assert(!(rPd.swept && rPd.sweep && rPd.sweep.lvl === 100000 && rPd.sweep.sweepType === 'WICK'), 'П.1: n-3 PDH не должен давать 1-барный WICK-свип на n-1: ' + JSON.stringify(rPd.sweep));

  // 2) everPierced (< minPierce) исключает уже проколотый уровень из untouchedBsl
  const bPr = [];
  for (let i = 0; i < 20; i++) bPr.push([95000, 99000, 94000, 96000]);
  bPr[8] = [97000, 100000, 96000, 97000];    // Swing H = 100000
  bPr[18] = [98000, 100050, 97000, 98500];   // прокол +50 (< minPierce ~250)
  const rPr = ctx.analyzeLiquidityTfV19_(mk(bPr, 86400000), 98500, { tf: '1d', pivotLR: 2, lookbackBars: 3, includePrevBar: false });
  assert(!rPr.nearestBsl || rPr.nearestBsl.lvl !== 100000, 'П.1: проколотый (< minPierce) уровень 100000 не должен оставаться в untouchedBsl');

  // 3) EQH плечи: правое плечо a (i+1) выше minPivot не бракует валидный EQH
  const bSh = [];
  for (let i = 0; i < 24; i++) bSh.push([95, 96, 94, 95]);
  bSh[5] = [99, 100.30, 98, 99];  // пик a
  bSh[6] = [99, 100.15, 98, 99];  // правое плечо a (> minPivot 100.00, но < refLvl 100.30)
  bSh[14] = [99, 100.00, 98, 99]; // пик b (разница 0.30% <= 0.40%)
  const rSh = ctx.analyzeLiquidityTfV19_(mk(bSh, 14400000), 95, { tf: '4h', pivotLR: 3, lookbackBars: 6, includePrevBar: false });
  assert(rSh.topBsl && rSh.topBsl.some(p => p.kind === 'EQH'), 'П.1: плечо более высокого пика не должно отбраковывать валидный EQH: ' + JSON.stringify(rSh.topBsl));

  // 4) Зомби-свип (intradayHigh > sweepExt) + закрытие за lvl (bars[k].c > lvl) инвалидируют свип
  const bZ = [];
  for (let i = 0; i < 20; i++) bZ.push([95, 97, 94, 95]);
  bZ[8] = [97, 100.0, 96, 97];    // Swing H = 100.0
  bZ[17] = [99, 100.6, 98, 99.5]; // WICK sweep 100.0, sweepExt = 100.6
  bZ[19] = [99, 100.5, 98, 100.2]; // закрытие выше lvl=100.0
  const rZ1 = ctx.analyzeLiquidityTfV19_(mk(bZ, 14400000), 99.8, { tf: '4h', pivotLR: 3, lookbackBars: 6, includePrevBar: false });
  assert.strictEqual(rZ1.swept, false, 'П.2: закрытие свечи за lvl обязано инвалидировать свип');
  bZ[19] = [99, 99.8, 98, 99.5];
  const rZ2 = ctx.analyzeLiquidityTfV19_(mk(bZ, 14400000), 99.8, { tf: '4h', pivotLR: 3, lookbackBars: 6, includePrevBar: false, intradayHigh: 101.2 });
  assert.strictEqual(rZ2.swept, false, 'П.2: intradayHigh > sweepExt обязан инвалидировать зомби-свип');

  // 5) Tie-breaker при снятии 2 пулов одной свечой выбирает внешний уровень (100000 > 98000)
  const bTb = [];
  for (let i = 0; i < 22; i++) bTb.push([95000, 96000, 94000, 95000]);
  bTb[6] = [97000, 98000, 96000, 97000];    // Swing H #1 = 98000
  bTb[12] = [99000, 100000, 98000, 99000];  // Swing H #2 = 100000
  bTb[21] = [97500, 100600, 97000, 97500];  // одна свеча снимает оба
  const rTb = ctx.analyzeLiquidityTfV19_(mk(bTb, 14400000), 97500, { tf: '4h', pivotLR: 3, lookbackBars: 6, includePrevBar: false });
  assert(rTb.swept && rTb.sweep && rTb.sweep.lvl === 100000, 'П.2: tie-breaker обязан выбирать внешний BSL 100000 вместо 98000: ' + JSON.stringify(rTb.sweep));

  // 6) dedupePools не проглатывает ближний PDH (в зоне hitDistPct) в дальний Swing H
  const bDd = [];
  for (let i = 0; i < 20; i++) bDd.push([98000, 99500, 97000, 98500]);
  bDd[8] = [99000, 100950, 98000, 99000];   // Swing H = 100950
  bDd[19] = [99000, 100200, 98000, 99900];  // PDH = 100200 (+0.20% от lp=100000)
  const rDd = ctx.analyzeLiquidityTfV19_(mk(bDd, 86400000), 100000, { tf: '1d', pivotLR: 2, lookbackBars: 3, includePrevBar: true });
  assert(rDd.nearestBsl && rDd.nearestBsl.lvl === 100200, 'П.3: dedupePools не должен проглатывать ближний PDH 100200 в дальний Swing H: ' + JSON.stringify(rDd.nearestBsl));

  // 7) Отрицательный distPct не даёт bslHit = true
  const fmtNeg = ctx.formatLiquidityCardRowV19_({ ok: true, tf: '1d', lookbackBars: 3, swept: false, sweep: null, nearestBsl: { lvl: 100, distPct: -0.4, kind: 'PDH' }, nearestSsl: { lvl: 90, distPct: 10, kind: 'PDL' } }, '1D');
  assert.strictEqual(fmtNeg.bslHit, false, 'П.3: отрицательный distPct не должен выставлять bslHit=true');
  pass('Antigravity Audit П.1–П.3: maxWickIdx, everPierced, EQH shoulders, zombie/close-beyond, outer tie-breaker & dedupePools verified');
}

// Тест 99 (Antigravity Liquidity Audit П.4–П.5): updateLiq topSweeps/topBsl fallback & 1W/1H/15m BOS/livePrice sweep invalidation
{
  const mk = (arr, stepMs) => arr.map((x, i) => ({ ts: 1700000000000 + i * stepMs, o: x[0], h: x[1], l: x[2], c: x[3], v: 1000 }));
  // 1) updateLiq переключается на следующий валидный свип и следующую цель из topSweeps/topBsl
  const mtfCache = {
    priceUsed: 100, rows: [{ tf: '1h', sweep: { type: 'BSL_SWEEP', lvl: 100.5, idx: 10, ext: 100.7 } }],
    byTf: { '1h': { tf: '1h', sweep: { type: 'BSL_SWEEP', lvl: 100.5, idx: 10, ext: 100.7 } } },
    liq1d: {
      ok: true, tf: '1d', lookbackBars: 3, swept: true,
      sweep: { side: 'BSL', kind: 'Swing H', lvl: 100.5, sweepExt: 100.7, barsAgo: 0 },
      topSweeps: [
        { side: 'BSL', kind: 'Swing H', lvl: 100.5, sweepExt: 100.7, barsAgo: 0 },
        { side: 'SSL', kind: 'Swing L', lvl: 96.0, sweepExt: 95.5, barsAgo: 1 }
      ],
      nearestBsl: { kind: 'PDH', lvl: 100.7, distPct: 0.7 },
      topBsl: [{ kind: 'PDH', lvl: 100.7, distPct: 0.7 }, { kind: 'Swing H', lvl: 103.0, distPct: 3.0 }],
      untouchedBslCount: 2,
      nearestSsl: { kind: 'PDL', lvl: 95.0, distPct: 5.0 },
      topSsl: [{ kind: 'PDL', lvl: 95.0, distPct: 5.0 }],
      untouchedSslCount: 1
    },
    liq4h: { ok: true, tf: '4h', lookbackBars: 6, swept: false, sweep: null, nearestBsl: null, nearestSsl: null }
  };
  const mtfUpd = ctx.recomputeMtfForLivePriceV19_(mtfCache, 100.8);
  assert(mtfUpd.liq1d.swept && mtfUpd.liq1d.sweep.side === 'SSL' && mtfUpd.liq1d.sweep.lvl === 96.0, 'П.4: updateLiq обязан переключаться на следующий валидный свип из topSweeps');
  assert(mtfUpd.liq1d.nearestBsl && mtfUpd.liq1d.nearestBsl.lvl === 103.0 && mtfUpd.liq1d.untouchedBslCount === 1, 'П.4: updateLiq обязан переключаться на следующую цель topBsl[1] и обновлять count');
  assert.strictEqual(mtfUpd.byTf['1h'].sweep, null, 'П.5: updateRow обязан сбрасывать 1H BSL_SWEEP при lp=100.8 > ext=100.7');

  // 2) SMC 1H/1W/15m: BOS вверх сбрасывает прошлый BSL_SWEEP того же уровня
  const bSmc = [];
  for (let i = 0; i < 30; i++) bSmc.push([100, 101, 99, 100]);
  bSmc[12] = [100, 105, 99, 100]; // pivH = 105
  bSmc[24] = [101, 105.6, 100, 104.5]; // BSL_SWEEP на 105 (ext=105.6)
  bSmc[26] = [104, 109, 103.5, 108.5]; // BOS вверх выше 105
  const leg = ctx.runLuxAlgoLegV19_(mk(bSmc, 3600000), 3, 1.0);
  assert.strictEqual(leg.sweep, null, 'П.5: BOS вверх обязан сбрасывать прошлый BSL_SWEEP: ' + JSON.stringify(leg.sweep));
  pass('Antigravity Audit П.4–П.5: updateLiq topSweeps/topBsl fallback & 1W/1H/15m BOS/livePrice sweep invalidation verified');
}

// Тест 100 (Antigravity 4H Core & POI Audit): OB obIdx+1/50% mitigation, FVG impStartIdx+1..impEndIdx+1 & partial narrowing, consecBos reset, NaN atr & string livePrice
{
  const stNan = {
    st: 'ACTIVE', dir: 'LONG', invLvl: 100, impLow: 100, impHigh: 150, atr: undefined, eff: 0.5, chain: 'L→H→L→H→L',
    obLo: 112, obHi: 116, fvgLo: 118, fvgHi: 122, fvgs: [{ lo: 118, hi: 122 }]
  };
  const evOb = ctx.evaluateLivePoiFromStateV19_(stNan, '114', { poiFibMin: 50, poiFibMax: 88 });
  assert.strictEqual(evOb.status, 'IN_POI', '4H-Audit: string livePrice + atr=undefined не должны отключать IN_POI');
  assert.strictEqual(evOb.hitOb, true, '4H-Audit: hitOb обязан работать при atr=undefined (tol=0)');
  const evNewHi = ctx.evaluateLivePoiFromStateV19_(stNan, '160', { poiFibMin: 50, poiFibMax: 88 });
  assert(evNewHi.retracePct < 0 && evNewHi.reason.includes('новый экстремум'), '4H-Audit: reason при retracePct<0 обязан отражать обновление экстремума: ' + evNewHi.reason);

  const fnSrc = vm.runInContext('extract4hStructureStateV19_.toString()', ctx);
  assert(fnSrc.includes('sw[k].i === sw[k - 1].i'), '4H-Audit: должна быть защита от вырожденной outside-свечи');
  assert(fnSrc.includes('runExt = breakLvl;') || fnSrc.includes('runExt = sw[3].p;'), '4H-Audit: consecBos=0 обязан сбрасывать runExt');
  assert(fnSrc.includes('isObBrokenFrom'), '4H-Audit: OB обязан проверяться на пробой с obIdx + 1');
  assert(fnSrc.includes('obMidTouched') && fnSrc.includes('bars[m].l <= obMid'), '4H-Audit: должна быть 50% митигация OB в хвосте (1-bar и 2-bar)');
  assert(fnSrc.includes('impStartIdx + 1') && fnSrc.includes('impEndIdx + 1'), '4H-Audit: цикл FVG обязан покрывать impStartIdx+1..impEndIdx+1');
  assert(fnSrc.includes('if (bars[m].l < fHi) fHi = bars[m].l;'), '4H-Audit: частичная митигация FVG обязана сужать fHi');
  pass('Antigravity 4H Core & POI Audit: OB obIdx+1/50% mit, FVG range/narrowing, consecBos reset & NaN-safe live eval verified');
}

// Тест 101 (Antigravity MTF/Range/Room Audit): trendVeto, rangePosPct clamp, null->0 guard, BEFORE_POI sign, MTF OB/FVG mit & sweep.ext=null
{
  // 1) computeCounterTrendRoomV19_: null strongLvl/weakLvl/boxLo -> NONE (нет фейкового импульса от 0)
  const rNull1 = ctx.computeCounterTrendRoomV19_({ dir: 'LONG', isRange: false, strongLvl: null, weakLvl: 100000 }, 96000);
  assert.strictEqual(rNull1.state, 'NONE', 'MTF-Audit: strongLvl=null обязан возвращать NONE');
  const rNullBox = ctx.computeCounterTrendRoomV19_({ dir: 'RANGE', isRange: true, boxLo: null, boxHi: 100000 }, 96000);
  assert.strictEqual(rNullBox.state, 'NONE', 'MTF-Audit: boxLo=null обязан возвращать NONE');
  const rBadPol = ctx.computeCounterTrendRoomV19_({ dir: 'LONG', isRange: false, strongLvl: 105000, weakLvl: 100000 }, 102000);
  assert.strictEqual(rBadPol.state, 'NONE', 'MTF-Audit: перевёрнутая полярность LONG (weak < strong) обязана возвращать NONE');

  // 2) BEFORE_POI sign bug: если lp уже за 50% (rawRetrace 60%), даже при inPoi=false -> INSIDE_POI (нет обратного знака +1.1%)
  const rSign = ctx.computeCounterTrendRoomV19_({ tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false, strongLvl: 90000, weakLvl: 100000, fibMin: 50, fibMax: 85, obLo: null, obHi: null, fvgs: [] }, 94000);
  assert.strictEqual(rSign.state, 'INSIDE_POI', 'MTF-Audit: при 50%<=rawRetrace<=fibMax обязан возвращать INSIDE_POI вместо BEFORE_POI с обратным знаком');

  // 3) rangePosPct clamp [0..100] и sweep.ext=null не стирает валидный BSL sweep в updateRow
  const mtfRng = {
    priceUsed: 90000,
    rows: [{ tf: '1d', isRange: true, dir: 'RANGE', biasDir: 'LONG', boxLo: 90000, boxHi: 91000, atr: 500, rangeCondMet: true, rangeScore: 3, sweep: { type: 'BSL_SWEEP', lvl: 98000, ext: null } }],
    byTf: { '1d': { tf: '1d', isRange: true, dir: 'RANGE', biasDir: 'LONG', boxLo: 90000, boxHi: 91000, atr: 500, rangeCondMet: true, rangeScore: 3, sweep: { type: 'BSL_SWEEP', lvl: 98000, ext: null } } },
    liq1d: null, liq4h: null
  };
  const mtfOut = ctx.recomputeMtfForLivePriceV19_(mtfRng, 89880);
  assert.strictEqual(mtfOut.byTf['1d'].rangePosPct, 0, 'MTF-Audit: rangePosPct обязан быть зажат в [0..100]');
  assert(mtfOut.byTf['1d'].sweep && mtfOut.byTf['1d'].sweep.lvl === 98000, 'MTF-Audit: sweep.ext=null не должен сбрасывать валидный BSL_SWEEP при lp < lvl');

  // 4) Статическая проверка ключевых фиксов MTF OB/FVG и detectRangeRegimeV19_
  const rngSrc = vm.runInContext('detectRangeRegimeV19_.toString()', ctx);
  assert(rngSrc.includes('trendVeto') && rngSrc.includes('weakInBoxWin'), 'MTF-Audit: detectRangeRegimeV19_ обязан содержать trendVeto и weakInBoxWin');
  const smcSrc = vm.runInContext('analyzeSmcTfV19_.toString()', ctx);
  assert(smcSrc.includes('isMtfObBroken') && smcSrc.includes('const liveFvgs = activeFvgs.filter'), 'MTF-Audit: analyzeSmcTfV19_ обязан проверять OB с cIdx+1/lp и фильтровать liveFvgs без усечения границ по lp');
  pass('Antigravity MTF/Range/Room Audit: trendVeto, rangePosPct clamp, null->0 guard, BEFORE_POI sign & MTF OB/FVG verified');
}

// Тест 102 (Antigravity run4hPoiScanV19_ Audit): empty /tickers fail-closed, nowMs epoch in parse4hClosedBarsV19_, stateDelisted, partialH4/partialD1 & 290s render guard
{
  // 1) parse4hClosedBarsV19_ фиксирует эпоху по переданному nowMs (не смешивает две 4H свечи при переходе границы UTC)
  const fixedNow = Date.UTC(2026, 11, 27, 4, 0, 15); // 04:00:15 UTC -> curOpen = 04:00 UTC
  const bar00 = Date.UTC(2026, 11, 27, 0, 0, 0);
  const bar04 = Date.UTC(2026, 11, 27, 4, 0, 0);
  const klineJson = JSON.stringify({ code: 0, data: [
    { time: bar00, open: 100, high: 105, low: 99, close: 103, baseVol: 10 },
    { time: bar04, open: 103, high: 106, low: 102, close: 104, baseVol: 5 }
  ] });
  const bAt04 = ctx.parse4hClosedBarsV19_(klineJson, fixedNow);
  assert.strictEqual(bAt04.length, 1, 'Scan-Audit: при nowMs=04:00:15 UTC свеча 04:00 обязана отбрасываться');
  const bAt0359 = ctx.parse4hClosedBarsV19_(klineJson, fixedNow - 45000); // 03:59:30 UTC -> curOpen = 00:00 UTC
  assert.strictEqual(bAt0359.length, 0, 'Scan-Audit: при nowMs=03:59:30 UTC обе свечи >= 00:00 обязаны отбрасываться');

  // 2) Проверка всех fail-closed и safety-инвариантов в run4hPoiScanV19_
  const scanSrc = vm.runInContext('run4hPoiScanV19_.toString()', ctx);
  assert(scanSrc.includes('if (!tickers.length)'), 'Scan-Audit: обязан быть fail-closed при пустом /tickers');
  assert(scanSrc.includes('seenSyms[t.sym]') && scanSrc.includes('bx.openSet && !bx.openSet[t.sym]'), 'Scan-Audit: обязан быть дедуп и фильтр openSet в tickers.forEach');
  assert(scanSrc.includes('let stateDelisted = false') && scanSrc.includes('if (fetchedOk > 0 || stateDelisted)'), 'Scan-Audit: сохранение кэша обязано опираться на stateDelisted');
  assert(scanSrc.includes('partialH4') && scanSrc.includes('partialD1'), 'Scan-Audit: обязан быть fail-closed при частичном 4H/1D скане');
  assert(scanSrc.includes('Date.now() - t0 > 290000'), 'Scan-Audit: обязан быть timeout guard 290s перед записью листов');
  assert(scanSrc.includes('flushListingEmailOnce') && !scanSrc.includes('if (longPoi.length || shortPoi.length)'), 'Scan-Audit: flushListingEmailOnce и безусловный вызов notifyNewPoiEmailV19_ обязательны');
  pass('Antigravity run4hPoiScanV19_ Audit: empty /tickers, nowMs epoch, stateDelisted, partial fail-closed & 290s guard verified');
}

// Тест 103 (Deep 10-Track Audit): MTF FVG без усечения по lp + 100% cache parity updateRow по notInvalidated / OB / FVG
{
  const bars = [];
  for (let i = 0; i < 60; i++) {
    const base = 100 + Math.sin(i / 4) * 2;
    bars.push({ ts: 1700000000000 + i * 14400000, o: base, h: base + 1, l: base - 1, c: base, v: 1000 });
  }
  for (let i = 35; i <= 40; i++) {
    const p = 100 - (i - 35) * 2;
    bars[i] = { ts: 1700000000000 + i * 14400000, o: p + 1, h: p + 2, l: p, c: p, v: 1000 };
  }
  const seq = [
    [90, 93, 89.5, 92], [92, 95, 91, 94], [94, 97, 93, 96], [96, 99, 95, 98],
    [98, 101, 97, 100], [100, 102, 99, 101], [101, 102, 100, 101.5], [101.5, 110, 101.5, 109],
    [109, 113, 108, 112], [112, 116, 111, 115], [115, 119, 114, 118], [118, 121, 117, 120],
    [120, 122, 119, 121], [121, 122, 118, 119], [119, 120, 116, 117], [117, 118, 114, 115],
    [115, 116, 112, 113], [113, 114, 110, 111], [111, 112, 109, 110], [110, 111, 108.5, 109]
  ];
  for (let j = 0; j < seq.length; j++) {
    const idx = 40 + j;
    bars[idx] = { ts: 1700000000000 + idx * 14400000, o: seq[j][0], h: seq[j][1], l: seq[j][2], c: seq[j][3], v: 1000 };
  }
  const opts = { tf: '4h', swingLen: 5, internalLen: 3, fibMin: 50, fibMax: 88, enableRangeDetect: false };
  const m105 = ctx.analyzeSmcTfV19_(bars, 105.0, opts);
  const m109 = ctx.analyzeSmcTfV19_(bars, 109.0, opts);
  assert.strictEqual(m105.fvgs[0].lo, 102, 'MTF FVG lo не должен искажаться');
  assert.strictEqual(m105.fvgs[0].hi, 108, 'MTF FVG hi не должен усекаться по livePrice=105');
  const cached105 = { priceUsed: 105.0, rows: [m105], byTf: { '4h': m105 } };
  const f1075 = ctx.analyzeSmcTfV19_(bars, 107.5, opts);
  const r1075 = ctx.recomputeMtfForLivePriceV19_(cached105, 107.5).byTf['4h'];
  assert.strictEqual(r1075.hitFvg, f1075.hitFvg, 'Cache parity hitFvg @107.5 (cached@105)');
  assert.strictEqual(r1075.fvgStr, f1075.fvgStr, 'Cache parity fvgStr @107.5 (cached@105)');

  const cached109 = { priceUsed: 109.0, rows: [m109], byTf: { '4h': m109 } };
  const breakLp = m109.strongLvl - 0.05 * m109.atr;
  const fBrk = ctx.analyzeSmcTfV19_(bars, breakLp, opts);
  const rBrk = ctx.recomputeMtfForLivePriceV19_(cached109, breakLp).byTf['4h'];
  assert.strictEqual(rBrk.hitOb, fBrk.hitOb, 'Cache parity hitOb при пробое strongLvl');
  assert.strictEqual(rBrk.inPoi, fBrk.inPoi, 'Cache parity inPoi при пробое strongLvl');
  assert.strictEqual(rBrk.obStr, fBrk.obStr, 'Cache parity obStr при пробое strongLvl');

  const fvgBreakLp = 102 - 0.05 * m109.atr;
  const fFvg = ctx.analyzeSmcTfV19_(bars, fvgBreakLp, opts);
  const rFvg = ctx.recomputeMtfForLivePriceV19_(cached109, fvgBreakLp).byTf['4h'];
  assert.strictEqual(rFvg.hitFvg, fFvg.hitFvg, 'Cache parity hitFvg при пробое дна FVG');
  assert.strictEqual(rFvg.fvgStr, fFvg.fvgStr, 'Cache parity fvgStr при пробое дна FVG');
  pass('Deep 10-Track Audit: MTF FVG non-truncation & 100% updateRow cache parity (strongLvl/OB/FVG) verified');
}

// Тест 104 (QA-Control — parseClosedBarsV19_ nowMs, NaN ATR guards в LuxAlgo/StrictBos/Liquidity, maxWickIdx==null)
{
  const oldTs = 1700000000000;
  const payload = {
    code: 0,
    data: [
      { time: oldTs, open: 100, high: 105, low: 99, close: 103 },
      { time: oldTs + 14400000, open: 103, high: 107, low: 102, close: 106 }
    ]
  };
  // Некорректные nowMs (-1, true, ' ') обязаны откатываться на Date.now(), а не выбрасывать все закрытые бары
  assert.strictEqual(ctx.parseClosedBarsV19_(payload, 240, -1).length, 2, 'nowMs=-1 не должен обнулять бары');
  assert.strictEqual(ctx.parseClosedBarsV19_(payload, 240, true).length, 2, 'nowMs=true не должен обнулять бары');
  assert.strictEqual(ctx.parseClosedBarsV19_(payload, 240, '   ').length, 2, 'nowMs="   " не должен обнулять бары');

  // NaN ATR в runLuxAlgoLegV19_ / runStrictBosCheckV19_ не должен ломать детекцию BOS/Sweep
  const flatBars = [];
  for (let i = 0; i < 30; i++) {
    const p = 100 + (i < 10 ? 0 : (i < 15 ? 5 : (i < 20 ? 1 : 8)));
    flatBars.push({ ts: oldTs + i * 14400000, o: p, h: p + 0.5, l: p - 0.5, c: p });
  }
  const legRes = ctx.runLuxAlgoLegV19_(flatBars, 3, NaN);
  assert(legRes && legRes.dir === 'LONG', 'runLuxAlgoLegV19_ обязан находить BOS при atr=NaN, получено: ' + (legRes && legRes.dir));
  const strictNan = ctx.runStrictBosCheckV19_(flatBars, [{ i: 5, t: 'L', p: 99.5 }, { i: 12, t: 'H', p: 105.5 }, { i: 17, t: 'L', p: 100.5 }], NaN, { strictR: 2 });
  assert.strictEqual(strictNan.dir, 'NONE', 'runStrictBosCheckV19_ при atr=NaN безопасно возвращает empty');
  const strictInf = ctx.runStrictBosCheckV19_(flatBars, [{ i: 5, t: 'L', p: 99.5 }, { i: 12, t: 'H', p: 105.5 }, { i: 17, t: 'L', p: 100.5 }], Infinity, { strictR: 2 });
  assert.strictEqual(strictInf.dir, 'NONE', 'runStrictBosCheckV19_ при atr=Infinity обязан безопасно возвращать empty, получено: ' + (strictInf && strictInf.dir));

  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('pool.maxWickIdx == null || j <= pool.maxWickIdx'), 'analyzeLiquidityTfV19_ обязан использовать == null для maxWickIdx');
  assert(src.includes('const safeAtr = (isFinite(atr) && atr > 0) ? atr : 0;'), 'dedupePools обязан защищать atr от NaN');
  pass('QA-Control (10-Agent Audit): nowMs validation, NaN ATR guards & maxWickIdx==null verified');
}

// Тест 105 (QA-Control — 100% cache parity для rawObLo/rawObHi recovery и обновления rangeStr при toggle isRange)
{
  const bars = [];
  for (let i = 0; i < 40; i++) {
    const base = 100 + (i % 2) * 0.5;
    bars.push({ ts: 1700000000000 + i * 14400000, o: base, h: base + 1, l: base - 1, c: base, v: 1000 });
  }
  const seq = [
    [100, 102, 99, 101], [101, 104, 100, 103], [103, 106, 102, 105], [105, 107, 104, 106],
    [106, 106.5, 103, 104], [104, 104.5, 101, 102], [102, 102.5, 98.5, 99], [99, 99.5, 97, 98],
    [98, 101, 97.5, 100], [100, 102, 99.5, 101.5], [101.5, 110, 102, 109], [109, 118, 108, 117],
    [117, 120, 115, 118], [118, 119, 114, 115],
    [115, 116, 112, 113], [113, 114, 110, 111], [111, 112, 109, 110], [110, 111, 108.5, 109]
  ];
  for (let j = 0; j < seq.length; j++) {
    const idx = 40 + j;
    bars[idx] = { ts: 1700000000000 + idx * 14400000, o: seq[j][0], h: seq[j][1], l: seq[j][2], c: seq[j][3], v: 1000 };
  }
  const opts = { tf: '4h', swingLen: 5, internalLen: 3, fibMin: 50, fibMax: 88, enableRangeDetect: false };
  const mFresh = ctx.analyzeSmcTfV19_(bars, 109.0, opts);
  assert(mFresh.rawObLo != null && mFresh.rawObHi != null, 'analyzeSmcTfV19_ обязан сохранять rawObLo/rawObHi');
  // Кэшируем в момент временного прокола ниже rawObLo (obLo=null), затем цена возвращается выше rawObLo
  const dipLp = mFresh.rawObLo - 0.5;
  const mDip = ctx.analyzeSmcTfV19_(bars, dipLp, opts);
  assert.strictEqual(mDip.obLo, null, 'При live-проколе ниже OB текущий obLo должен быть null');
  assert.strictEqual(mDip.rawObLo, mFresh.rawObLo, 'При live-проколе rawObLo обязан сохраняться для кэша');
  const cachedDip = { priceUsed: dipLp, rows: [mDip], byTf: { '4h': mDip } };
  const recBack = ctx.recomputeMtfForLivePriceV19_(cachedDip, 109.0).byTf['4h'];
  assert.strictEqual(recBack.obLo, mFresh.obLo, 'После возврата цены выше OB obLo обязан восстановиться из rawObLo');
  assert.strictEqual(recBack.obStr, mFresh.obStr, 'После возврата цены выше OB obStr обязан совпасть со свежим расчётом');

  // Toggle isRange true <-> false обязан синхронно обновлять rangeStr
  const rngRow = {
    tf: '4h', label: '4H', status: 'RANGE', dir: 'RANGE', biasDir: 'LONG', isRange: true, rangeCondMet: true, rangeScore: 4,
    boxLo: 100, boxHi: 120, boxEq: 110, strongLvl: 90, weakLvl: 130, atr: 2, fibMin: 50, fibMax: 85,
    rangeStr: '[100.000 – 120.000] · EQ 110.000', fvgs: []
  };
  const mOut = ctx.recomputeMtfForLivePriceV19_({ priceUsed: 110, rows: [rngRow], byTf: { '4h': rngRow } }, 125).byTf['4h'];
  assert.strictEqual(mOut.isRange, false, 'При выходе за boxHi+0.3*atr isRange должен стать false');
  assert(mOut.rangeStr.includes('→') && !mOut.rangeStr.includes('EQ'), 'При выходе из RANGE rangeStr обязан переключиться на strong → weak: ' + mOut.rangeStr);
  const mIn = ctx.recomputeMtfForLivePriceV19_({ priceUsed: 125, rows: [mOut], byTf: { '4h': mOut } }, 110).byTf['4h'];
  assert.strictEqual(mIn.isRange, true, 'При возврате внутрь коробки isRange должен стать true');
  assert(mIn.rangeStr.includes('EQ'), 'При возврате в RANGE rangeStr обязан переключиться на [boxLo – boxHi] · EQ: ' + mIn.rangeStr);
  pass('QA-Control (10-Agent Audit): rawOb recovery parity & rangeStr update on isRange toggle verified');
}

// Тест 106 (QA-Control — computeCounterTrendRoomV19_ rounding gap/degenerate OB, 1D=NONE roles, lookbackBars, chg24 & finally flush)
{
  // 1) rawRetrace = 85.3% (округляется до 85 == fibMax) обязан давать PAST_FIBMAX_BEFORE_STRONG, а не BEFORE_POI
  const roomGap = ctx.computeCounterTrendRoomV19_({
    tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false,
    strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85
  }, 114.7);
  assert.strictEqual(roomGap.state, 'PAST_FIBMAX_BEFORE_STRONG', 'rawRetrace=85.3% обязан давать PAST_FIBMAX_BEFORE_STRONG, получено: ' + roomGap.state);

  // 2) Вырожденный OB { obLo: 0, obHi: 140 } не должен попадать в кандидаты BEFORE_POI
  const roomDegOb = ctx.computeCounterTrendRoomV19_({
    tf: '1d', label: '1D', dir: 'LONG', isRange: false, inPoi: false,
    strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, obLo: 0, obHi: 140, fvgs: [{ lo: 0, hi: 145 }]
  }, 180);
  assert.strictEqual(roomDegOb.state, 'BEFORE_POI');
  assert(!roomDegOb.text.includes('OB') && !roomDegOb.text.includes('FVG'), 'Вырожденные OB/FVG с lo=0 не должны попадать в room: ' + roomDegOb.text);

  // 3) 1D = NONE + 1W = LONG + 4H = LONG (subDir=SHORT, retrace=20%): нет ложного "Синхрон с 1D" / "СИНХРОН 1D+4H" / "NONE(0%)"
  const mkRow = (tf, label, dir, extra) => Object.assign({
    tf, label, dir, biasDir: dir, isRange: false, inPoi: false, inOte: false,
    retracePct: 20, zone: 'Premium', subDir: dir, minorDir: dir,
    strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, hasDisp: true, hasFvg: true
  }, extra || {});
  const byTf = {
    '1w': mkRow('1w', '1W', 'LONG'),
    '1d': mkRow('1d', '1D', 'NONE', { retracePct: 0, strongLvl: null, weakLvl: null }),
    '4h': mkRow('4h', '4H', 'LONG', { subDir: 'SHORT', retracePct: 20 }),
    '1h': mkRow('1h', '1H', 'LONG'),
    '15m': mkRow('15m', '15m', 'LONG')
  };
  const sum = ctx.populateMtfRolesAndRoomV19_(byTf, 180, 'BTC');
  assert(!byTf['4h'].role.includes('синхрон с 1D') && !byTf['4h'].role.includes('Синхрон с 1D'), 'При 1D=NONE h4.role не должен писать синхрон с 1D: ' + byTf['4h'].role);
  assert(!byTf['4h'].roleHuman.includes('4H по дню'), 'При 1D=NONE h4.roleHuman не должен писать 4H по дню: ' + byTf['4h'].roleHuman);
  assert(!sum.masterBadge.includes('СИНХРОН 1D+4H'), 'При 1D=NONE masterBadge не должен писать СИНХРОН 1D+4H: ' + sum.masterBadge);
  assert(!sum.masterHuman.includes('1D и 4H'), 'При 1D=NONE masterHuman не должен писать 1D и 4H: ' + sum.masterHuman);
  assert(!sum.shortCtx.includes('NONE(0%)'), 'shortCtx не должен писать NONE(0%): ' + sum.shortCtx);

  // 4) 1D = NONE + 4H isRange=true не должен писать "1D NONE"
  byTf['4h'] = mkRow('4h', '4H', 'RANGE', { isRange: true, boxLo: 150, boxHi: 190, boxAge: 10, rangePosPct: 75 });
  ctx.populateMtfRolesAndRoomV19_(byTf, 180, 'BTC');
  assert(!byTf['4h'].role.includes('1D NONE'), 'При 1D=NONE и 4H RANGE не должно быть 1D NONE: ' + byTf['4h'].role);

  // 5) formatLiquidityCardRowV19_ при lookbackBars=undefined не должен печатать "undefined"
  const liqUndef = ctx.formatLiquidityCardRowV19_({ ok: true, tf: '4h', swept: false, sweep: null, nearestBsl: null, nearestSsl: null }, '4H');
  assert(!liqUndef.val.includes('undefined'), 'formatLiquidityCardRowV19_ не должен печатать undefined: ' + liqUndef.val);

  // 6) Статические проверки run4hPoiScanV19_ (last>0 guard + finally flushListingEmailOnce) и chg24Clean finite guard
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('if (!(isFinite(last) && last > 0)) return;'), 'run4hPoiScanV19_ обязан отсеивать невалидный t.last');
  assert(src.includes('} finally {\n    flushListingEmailOnce();\n  }'), 'run4hPoiScanV19_ обязан гарантировать flushListingEmailOnce в finally');
  assert(src.includes('const chg24Clean = (isFinite(chg24Num) && Math.abs(chg24Num) >= 0.005) ? chg24Num : 0;'), 'renderBtcTabV19_ обязан защищать chg24Clean от Infinity/NaN');
  pass('QA-Control (10-Agent Audit): room gap/OB, 1D=NONE roles, lookbackBars, chg24Clean & finally email flush verified');
}

// Тест 107 (Wave-2 QA — cachePutChunkedV19_ atomicity, cacheGetChunkedV19_ int check, fetchBitunixTickersV19_ guards, extractUtcDayRefFromBarsV19_)
{
  // 1) cachePutChunkedV19_: putAll ДО removeAll; при ошибке putAll старые чанки не удаляются
  const store = { 'T_N': '3:90000', 'T_0': 'a', 'T_1': 'b', 'T_2': 'c' };
  const ops = [];
  let throwPut = true;
  const origCS = ctx.CacheService;
  ctx.CacheService = {
    getScriptCache: () => ({
      get: (k) => (k in store ? store[k] : null),
      getAll: (keys) => { const r = {}; keys.forEach(k => { if (k in store) r[k] = store[k]; }); return r; },
      putAll: (map) => { ops.push('putAll'); if (throwPut) throw new Error('quota'); Object.assign(store, map); },
      removeAll: (keys) => { ops.push('removeAll'); keys.forEach(k => delete store[k]); }
    })
  };
  try {
    ctx.cachePutChunkedV19_('T_', { ok: 1 }, 60);
    assert.strictEqual(store['T_2'], 'c', 'При ошибке putAll старые чанки НЕ должны удаляться');
    assert.deepStrictEqual(ops, ['putAll'], 'removeAll не должен вызываться до успешного putAll');
    throwPut = false;
    ops.length = 0;
    ctx.cachePutChunkedV19_('T_', { ok: 2 }, 60);
    assert.deepStrictEqual(ops, ['putAll', 'removeAll'], 'removeAll обязан вызываться строго ПОСЛЕ putAll');
    assert.strictEqual(store['T_2'], undefined, 'После успешного putAll устаревший чанк T_2 обязан быть удалён');
    // undefined obj -> no-op
    ops.length = 0;
    ctx.cachePutChunkedV19_('T_', undefined, 60);
    assert.strictEqual(ops.length, 0, 'cachePutChunkedV19_(undefined) обязан безопасно выходить');
    // Нецелое n в метаданных -> null
    store['BAD_N'] = '1.5:10';
    store['BAD_0'] = '1234567890';
    assert.strictEqual(ctx.cacheGetChunkedV19_('BAD_'), null, 'cacheGetChunkedV19_ обязан отклонять нецелое n');
  } finally {
    ctx.CacheService = origCS;
  }

  // 2) fetchBitunixTickersV19_: отрицательный quoteVol -> fallback на baseVol*last, NaN/null-элементы, badCode
  const origUfa = ctx.UrlFetchApp;
  const origCS2 = ctx.CacheService;
  ctx.CacheService = { getScriptCache: () => ({ get: () => null, getAll: () => ({}), putAll: () => {}, removeAll: () => {} }) };
  try {
    const mkResp = (obj) => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(obj) });
    const mockPairs = [{ symbol: 'BTCUSDT', symbolStatus: 'OPEN' }];
    for (let pi = 1; pi < 100; pi++) mockPairs.push({ symbol: 'MOCK' + pi + 'USDT', symbolStatus: 'OPEN' });
    ctx.UrlFetchApp = {
      fetchAll: () => [
        mkResp({ code: 0, data: mockPairs }),
        mkResp({ code: null, data: [] })
      ]
    };
    assert.throws(() => ctx.fetchBitunixTickersV19_(), /Bitunix tickers API error/, 'code: null обязан бросать ошибку');
    ctx.UrlFetchApp = {
      fetchAll: () => [
        mkResp({ code: 0, data: mockPairs }),
        mkResp({ code: 0, data: [null, { symbol: 'BTCUSDT', lastPrice: '100', open: 'NaN', high: 'Infinity', low: '-5', quoteVol: '-100', baseVol: '25' }] })
      ]
    };
    const tk = ctx.fetchBitunixTickersV19_().tickers;
    assert.strictEqual(tk.length, 1, 'Валидный тикер должен сохраниться после пропуска null');
    assert.strictEqual(tk[0].qv, 2500, 'Отрицательный quoteVol обязан откатываться на baseVol * last');
    assert.strictEqual(tk[0].chgPct, 0, 'NaN open обязан давать chgPct=0');
    assert.strictEqual(tk[0].high, 0, 'Infinity high обязан санитизироваться в 0');
  } finally {
    ctx.UrlFetchApp = origUfa;
    ctx.CacheService = origCS2;
  }

  // 3) extractUtcDayRefFromBarsV19_: nowMs=true/Infinity -> Date.now(), невалидный close пропускается
  const day0 = Math.floor(Date.now() / 86400000) * 86400000;
  const utcBars = [
    { ts: day0 - 14400000, o: 99, h: 102, l: 98, c: 101 },
    { ts: day0, o: 101, h: 105, l: 100, c: 104 }
  ];
  assert.strictEqual(ctx.extractUtcDayRefFromBarsV19_(utcBars, true), 101, 'nowMs=true не должен трактоваться как 1970-01-01');
  assert.strictEqual(ctx.extractUtcDayRefFromBarsV19_(utcBars, Infinity), 101, 'nowMs=Infinity не должен ломать расчёт');
  pass('Wave-2 QA: cachePutChunked atomicity, ticker NaN/neg-qv/code:null guards & UTC day ref nowMs verified');
}

// Тест 108 (Wave-2 QA — 2-bar 50% OB mitigation, checkDisplacementAndFvg atr=0, runLuxAlgoLeg n<=effSize, 1W+4H sync label)
{
  // 1) checkDisplacementAndFvgV19_ при atr=0 или NaN обязан возвращать { hasDisp: false, hasFvg: false }
  const dBars = [
    { ts: 1, o: 100, h: 101, l: 99, c: 100.5 },
    { ts: 2, o: 100.5, h: 102, l: 100, c: 101.5 },
    { ts: 3, o: 101.5, h: 105, l: 101.2, c: 104.5 }
  ];
  const dispZero = ctx.checkDisplacementAndFvgV19_(dBars, 2, 'LONG', 0);
  assert.strictEqual(dispZero.hasDisp, false, 'atr=0 не должен давать ложный hasDisp: true');
  assert.strictEqual(dispZero.hasFvg, false, 'atr=0 обязан возвращать hasFvg: false');
  const dispNan = ctx.checkDisplacementAndFvgV19_(dBars, 2, 'LONG', NaN);
  assert.strictEqual(dispNan.hasDisp, false, 'atr=NaN обязан возвращать hasDisp: false');
  assert.strictEqual(dispNan.hasFvg, false, 'atr=NaN обязан возвращать hasFvg: false');

  // 2) runLuxAlgoLegV19_ при n <= effSize обязан возвращать trailTop: null, trailBot: null (без ±Infinity)
  const shortBars = [{ ts: 1, o: 10, h: 11, l: 9, c: 10 }, { ts: 2, o: 10, h: 12, l: 9.5, c: 11 }];
  const shortLeg = ctx.runLuxAlgoLegV19_(shortBars, 5, 1);
  assert.strictEqual(shortLeg.trailTop, null, 'trailTop при n<=effSize обязан быть null, а не -Infinity');
  assert.strictEqual(shortLeg.trailBot, null, 'trailBot при n<=effSize обязан быть null, а не Infinity');

  // 3) 2-bar 50% OB mitigation в extract4hStructureStateV19_: свеча m касается obMid, свеча m+1 закрывается выше obBar.h -> OB митигирован
  const obBase = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 168], 10, 0.8);
  const st0 = ctx.extract4hStructureStateV19_(obBase, cfg);
  assert.strictEqual(st0.st, 'ACTIVE', 'Базовая 4H структура обязана быть ACTIVE');
  assert(st0.obLo != null && st0.obHi != null && st0.obHi > st0.obLo, 'Базовая 4H структура обязана иметь активный OB');
  const obMid = (st0.obLo + st0.obHi) * 0.5;
  const lastTs = obBase[obBase.length - 1].ts;
  // Бар 1: касается obMid (l = obMid - 0.05 >= obLo), но закрывается ВНУТРИ OB (c = obMid + 0.05 <= obHi) -> ещё НЕ митигирован
  const ob1Bar = obBase.concat([{ ts: lastTs + 14400000, o: st0.obHi + 1, h: st0.obHi + 1.5, l: Math.max(st0.obLo + 0.01, obMid - 0.05), c: Math.min(st0.obHi - 0.01, obMid + 0.05), v: 1000 }]);
  const st1Bar = ctx.extract4hStructureStateV19_(ob1Bar, cfg);
  assert(st1Bar.obLo != null, 'После одного касания obMid без отскока выше obBar.h OB обязан оставаться активным');
  // Бар 2: закрывается ВЫШЕ obBar.h -> 2-bar 50% митигация!
  const ob2Bar = ob1Bar.concat([{ ts: lastTs + 28800000, o: obMid, h: st0.obHi + 3, l: obMid, c: st0.obHi + 2, v: 1000 }]);
  const st2Bar = ctx.extract4hStructureStateV19_(ob2Bar, cfg);
  assert.strictEqual(st2Bar.obLo, null, 'После 2-bar касания obMid + закрытия выше obBar.h OB обязан быть митигирован (obLo=null)');

  // 4) populateMtfRolesAndRoomV19_: при 1D=NONE и 1W=SHORT != 4H=LONG не должно быть ложного "1W+4H"
  const mkR = (tf, label, dir) => ({
    tf, label, dir, biasDir: dir, isRange: false, inPoi: false, inOte: false,
    retracePct: 20, zone: 'Premium', subDir: dir, minorDir: dir,
    strongLvl: 100, weakLvl: 200, fibMin: 50, fibMax: 85, hasDisp: true, hasFvg: true
  });
  const byTfDiff = {
    '1w': mkR('1w', '1W', 'SHORT'),
    '1d': mkR('1d', '1D', 'NONE'),
    '4h': mkR('4h', '4H', 'LONG'),
    '1h': mkR('1h', '1H', 'LONG'),
    '15m': mkR('15m', '15m', 'LONG')
  };
  // Делаем htfDir=LONG (4H fallback при 1D=NONE и 1W=RANGE)
  byTfDiff['1w'].isRange = true;
  byTfDiff['1w'].dir = 'RANGE';
  const sumW1Rng = ctx.populateMtfRolesAndRoomV19_(byTfDiff, 180, 'BTC');
  assert(!sumW1Rng.masterBadge.includes('1W+4H'), 'При 1W=RANGE masterBadge не должен писать 1W+4H: ' + sumW1Rng.masterBadge);
  assert(!sumW1Rng.masterHuman.includes('1W и 4H'), 'При 1W=RANGE masterHuman не должен писать 1W и 4H: ' + sumW1Rng.masterHuman);
  pass('Wave-2 QA: 2-bar 50% OB mitigation, disp atr=0 guard, null trailTop/Bot & 1W+4H sync label verified');
}

// Тест 109 (Wave-2 QA — Live-Price Cache Parity: rawSweep recovery, subStatus on isRange toggle, sweepExt:null in canReuseManualMtfCacheV19_)
{
  // 1) canReuseManualMtfCacheV19_: sweepExt=null не должен вызывать вечный cache miss, а livePrice=Infinity обязан возвращать false
  const cachedNullExt = {
    cachedPrice: 100,
    h4State: { st: 'ACTIVE' },
    mtf: { liq1d: { swept: true, sweep: { side: 'BSL', sweepExt: null } }, liq4h: null }
  };
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cachedNullExt, 100.2), true, 'sweepExt=null не должен ломать переиспользование кэша');
  assert.strictEqual(ctx.canReuseManualMtfCacheV19_(cachedNullExt, Infinity), false, 'livePrice=Infinity обязан возвращать false');

  // 2) recomputeMtfForLivePriceV19_: rawSweep recovery + subStatus sync при toggle isRange
  const rowWithSweep = {
    tf: '1h', label: '1H', status: 'RANGE', dir: 'RANGE', biasDir: 'LONG', isRange: true, rangeCondMet: true, rangeScore: 4,
    boxLo: 100, boxHi: 120, boxEq: 110, strongLvl: 90, weakLvl: 130, atr: 2, fibMin: 50, fibMax: 85,
    subDir: 'LONG', subStatus: 'Int LONG ↑ (BOS 115.00, внутри боковика)',
    rawSweep: { type: 'BSL_SWEEP', lvl: 121, ext: 123, idx: 50 },
    sweep: null,
    fvgs: []
  };
  // Цена 125 > ext 123 -> sweep=null, выход из боковика -> subStatus переключается на 'по тренду'
  const rOut = ctx.recomputeMtfForLivePriceV19_({ priceUsed: 125, rows: [rowWithSweep], byTf: { '1h': rowWithSweep } }, 125).byTf['1h'];
  assert.strictEqual(rOut.isRange, false, 'Выход за boxHi+0.3*atr обязан снять isRange');
  assert.strictEqual(rOut.sweep, null, 'При lp=125 > ext=123 sweep обязан быть null');
  assert(rOut.subStatus.includes('по тренду'), 'При выходе из RANGE subStatus обязан переключиться на по тренду: ' + rOut.subStatus);
  // Возврат цены на 115 (внутрь коробки и ниже ext=123) -> sweep восстанавливается из rawSweep, subStatus -> 'внутри боковика'
  const rBack = ctx.recomputeMtfForLivePriceV19_({ priceUsed: 125, rows: [rOut], byTf: { '1h': rOut } }, 115).byTf['1h'];
  assert.strictEqual(rBack.isRange, true, 'Возврат в коробку обязан вернуть isRange=true');
  assert(rBack.sweep && rBack.sweep.type === 'BSL_SWEEP', 'При возврате ниже ext=123 sweep обязан восстановиться из rawSweep');
  assert(rBack.subStatus.includes('внутри боковика'), 'При возврате в RANGE subStatus обязан переключиться на внутри боковика: ' + rBack.subStatus);
  pass('Wave-2 QA: rawSweep recovery, subStatus isRange sync & canReuseManualMtfCacheV19_ sweepExt:null verified');
}

// Тест 110 (Wave-2 QA — History 8KB overflow fallback, setupAndRunV195 abort toast & onEditV195 afterKey normalization)
{
  // 1) appendAndRenderHistoryV19_: при deferRender=true и payload > 8000 байт не теряем записи, а вызываем немедленный рендер
  const origPS = ctx.PropertiesService;
  const origRender = ctx.renderHistoryTabV19_;
  const origRead = ctx.readHistoryRecordsV19_;
  const props = {};
  let renderCalled = 0;
  let renderedCount = 0;
  ctx.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { if (Buffer.byteLength(String(v), 'utf8') > 9000) throw new Error('limit'); props[k] = v; },
      deleteProperty: (k) => { delete props[k]; }
    })
  };
  ctx.readHistoryRecordsV19_ = () => [];
  ctx.renderHistoryTabV19_ = (ss, merged) => { renderCalled++; renderedCount = merged.length; return { ok: true }; };
  try {
    const fakeHistSh = { getMaxRows: () => 100, getLastRow: () => 5 };
    const fakeSs = { getSheetByName: (n) => (n === ctx.TAB_HISTORY_V19 ? fakeHistSh : null) };
    const hugeRecs = [];
    for (let i = 0; i < 60; i++) {
      hugeRecs.push({ sym: 'COIN' + i + 'USDT', dir: 'LONG', tsStr: '2026-12-27 10:00', invPrefix: String(100 + i), poiLabel: 'Fib 50-88% + OB + FVG ' + 'x'.repeat(120) });
    }
    const res = ctx.appendAndRenderHistoryV19_(fakeSs, hugeRecs, '27.12.2026 10:00', { deferRender: true });
    assert.strictEqual(renderCalled, 1, 'При переполнении >8KB буфера deferRender обязан откатиться на немедленный renderHistoryTabV19_');
    assert.strictEqual(renderedCount, 60, 'Все 60 записей обязаны сохраниться без потерь');
    assert(res && res.ok === true, 'Результат должен отражать выполненный рендер, а не deferred: true');
  } finally {
    ctx.PropertiesService = origPS;
    ctx.renderHistoryTabV19_ = origRender;
    ctx.readHistoryRecordsV19_ = origRead;
  }

  // 2) Статические проверки setupAndRunV195 abort toast и onEditV195 normAfterDir
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps_script', 'Код.js'), 'utf8');
  assert(src.includes('if (res && res.aborted) {'), 'setupAndRunV195 обязан проверять res.aborted перед показом toast');
  assert(src.includes("const normAfterDir = (rawAfterDir === 'LONG' || rawAfterDir === 'SHORT') ? rawAfterDir : 'LONG';"), 'onEditV195 обязан нормализовать afterKey так же, как runManualCheckV19_');
  pass('Wave-2 QA: History >8KB fallback, setupAndRunV195 abort toast & onEditV195 afterKey normalization verified');
}

// ---------- TEST 111 (v19.8): 1-кратный ретрай упавших 4H-запросов (HTTP != 200, fetchAll throw, без ретрая parse-err, лимит времени) ----------
{
  const nowMs = Date.UTC(2026, 11, 27, 12, 5, 0);
  const makeOkPayload = () => {
    const rows = [];
    const start = nowMs - 40 * 4 * 3600 * 1000;
    for (let i = 0; i < 38; i++) {
      const t = start + i * 4 * 3600 * 1000;
      rows.push({ time: t, open: '100', high: '105', low: '95', close: '102', quoteVol: '1000' });
    }
    return JSON.stringify({ code: 0, data: rows });
  };
  const okBody = makeOkPayload();
  const mkResp = (status, body) => ({ getResponseCode: () => status, getContentText: () => body });
  const symFromUrl = (u) => decodeURIComponent((u.match(/symbol=([^&]+)/) || [])[1] || '');

  const origFetch = ctx.UrlFetchApp;
  const origUtil = ctx.Utilities;
  const origLog = ctx.Logger;
  ctx.Utilities = { sleep: () => {} };
  ctx.Logger = { log: () => {} };
  try {
    // 1) HTTP 429 и HTTP 503 восстанавливаются на 1-кратном ретрае
    let calls1 = 0;
    ctx.UrlFetchApp = {
      fetchAll: (reqs) => {
        calls1++;
        return reqs.map((req) => {
          const sym = symFromUrl(req.url);
          if (calls1 === 1 && sym === 'RETRY429USDT') return mkResp(429, '');
          if (calls1 === 1 && sym === 'RETRY503USDT') return mkResp(503, '');
          return mkResp(200, okBody);
        });
      }
    };
    const cache1 = {};
    const utc1 = {};
    const r1 = ctx.fetch4hKlinesWithRetryV19_(
      [{ sym: 'OKUSDT' }, { sym: 'RETRY429USDT' }, { sym: 'RETRY503USDT' }],
      nowMs, Date.now(), cfg, cache1, utc1
    );
    assert.strictEqual(calls1, 2, 'Ожидалось ровно 2 вызова fetchAll (основной + 1 ретрай)');
    assert.strictEqual(r1.fetchedOk, 3, 'Все 3 пары должны восстановиться после ретрая');
    assert.strictEqual(r1.retriedOk, 2, 'Ожидалось retriedOk === 2');
    assert.strictEqual(r1.retryAttempted, 2, 'Ожидалось retryAttempted === 2');
    assert(cache1['OKUSDT'] && cache1['RETRY429USDT'] && cache1['RETRY503USDT'], 'Кэш обязан содержать все 3 пары');

    // 2) Исключение UrlFetchApp.fetchAll на всём батче восстанавливается на ретрае
    let calls2 = 0;
    ctx.UrlFetchApp = {
      fetchAll: (reqs) => {
        calls2++;
        if (calls2 === 1) throw new Error('Transient network timeout');
        return reqs.map(() => mkResp(200, okBody));
      }
    };
    const cache2 = {};
    const utc2 = {};
    const r2 = ctx.fetch4hKlinesWithRetryV19_(
      [{ sym: 'BATCH1USDT' }, { sym: 'BATCH2USDT' }],
      nowMs, Date.now(), cfg, cache2, utc2
    );
    assert.strictEqual(calls2, 2, 'Исключение fetchAll обязано запускать 1 ретрай');
    assert.strictEqual(r2.fetchedOk, 2, 'Обе пары батча должны восстановиться');
    assert.strictEqual(r2.retriedOk, 2, 'Ожидалось retriedOk === 2 после сбоя батча');

    // 3) Ошибка парсинга (битый JSON) НЕ ретраится
    let calls3 = 0;
    ctx.UrlFetchApp = {
      fetchAll: (reqs) => {
        calls3++;
        return reqs.map(() => mkResp(200, '{invalid-json'));
      }
    };
    const cache3 = {};
    const r3 = ctx.fetch4hKlinesWithRetryV19_([{ sym: 'BADJSONUSDT' }], nowMs, Date.now(), cfg, cache3, {});
    assert.strictEqual(calls3, 1, 'Ошибка парсинга JSON не должна вызывать ретрай');
    assert.strictEqual(r3.retryAttempted, 0, 'retryAttempted обязан быть 0 для parse-err');
    assert.strictEqual(r3.fetchedOk, 0);

    // 4) При исчерпанном бюджете времени (>= 210с) ретрай пропускается без зависания
    let calls4 = 0;
    ctx.UrlFetchApp = {
      fetchAll: (reqs) => {
        calls4++;
        return reqs.map(() => mkResp(503, ''));
      }
    };
    const r4 = ctx.fetch4hKlinesWithRetryV19_([{ sym: 'LATEUSDT' }], nowMs, Date.now() - 215000, cfg, {}, {});
    assert.strictEqual(calls4, 1, 'При t0 >= 210с ретрай обязан пропускаться');
    assert.strictEqual(r4.retriedOk, 0);
    assert.strictEqual(r4.retryAttempted, 1);
  } finally {
    ctx.UrlFetchApp = origFetch;
    ctx.Utilities = origUtil;
    ctx.Logger = origLog;
  }
  // 5) Регрессия: цикл d1ToFetch в run4hPoiScanV19_ использует локально объявленный d1BatchSize (без ReferenceError: batchSize)
  const scanOnlyBody = code.slice(code.indexOf('function run4hPoiScanV19_'), code.indexOf('function fetch4hKlinesWithRetryV19_'));
  assert(scanOnlyBody.includes('const d1BatchSize = 25;') && !/\bbatchSize\b/.test(scanOnlyBody), 'run4hPoiScanV19_ не должен ссылаться на необъявленный batchSize');
  pass('v19.8: 1-shot 4H retry (HTTP != 200, fetchAll throw, no parse-err retry, 210s time guard & d1BatchSize) verified');
}

// ---------- TEST 112 (v19.9): ZL2C 2-bar closed BOS triggers PATH_A on 4-swing H0->L1->H2->L3; 1-bar close / wick-only SFP does NOT ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000;
  const stepMs = 4 * 3600 * 1000;
  const makeLinearBars = (anchors) => {
    const bars = [];
    const lastIdx = anchors[anchors.length - 1][0];
    const map = new Map(anchors);
    const keys = anchors.map(a => a[0]);
    for (let i = 0; i <= lastIdx; i++) {
      let p;
      if (map.has(i)) p = map.get(i);
      else {
        let prevK = keys[0], nextK = keys[keys.length - 1];
        for (let k = 0; k < keys.length - 1; k++) {
          if (i > keys[k] && i < keys[k + 1]) { prevK = keys[k]; nextK = keys[k + 1]; break; }
        }
        const t = (i - prevK) / (nextK - prevK);
        p = map.get(prevK) + t * (map.get(nextK) - map.get(prevK));
      }
      bars.push({ ts: baseTs + i * stepMs, o: p, h: p + 0.5, l: p - 0.5, c: p, v: 1000 });
    }
    return bars;
  };
  // 4-swing LONG: H0(12)=110, L1(24)=102, H2(36)=122, L3(48)=114 + 5 bars right of L3 so L3 is confirmed
  const base4 = makeLinearBars([[0, 104], [12, 110], [24, 102], [36, 122], [48, 114], [53, 121]]);
  // Case 1: 2 consecutive closed bars above H2 (122.5) with strong trend efficiency (>= 0.35)
  const bars2Close = base4.concat([
    { ts: baseTs + 54 * stepMs, o: 122, h: 132, l: 121.5, c: 130, v: 1200 },
    { ts: baseTs + 55 * stepMs, o: 130, h: 142, l: 129, c: 140, v: 1200 }
  ]);
  const st2 = ctx.extract4hStructureStateV19_(bars2Close, cfg);
  assert.strictEqual(st2.st, 'ACTIVE', 'v19.9 ZL2C: 2 закрытия выше H2 должны активировать PATH_A: ' + JSON.stringify(st2));
  assert.strictEqual(st2.pathMode, 'PATH_A');
  assert.strictEqual(st2.swingSource, 'ZL2C');
  assert(st2.chain.startsWith('⚡ [BOS→Пик] '), 'v19.9 ZL2C: chain должен начинаться с ⚡ [BOS→Пик]');

  // Case 2: only 1 closed bar above H2 -> NOT ACTIVE
  const bars1Close = base4.concat([
    { ts: baseTs + 54 * stepMs, o: 122, h: 132, l: 121.5, c: 130, v: 1200 }
  ]);
  const st1 = ctx.extract4hStructureStateV19_(bars1Close, cfg);
  assert.notStrictEqual(st1.st, 'ACTIVE', 'v19.9 ZL2C: одиночное закрытие не должно активировать PATH_A: ' + JSON.stringify(st1));

  // Case 3: wick-only SFP above H2 closing back inside -> CHOP (SFP)
  const barsSfp = base4.concat([
    { ts: baseTs + 54 * stepMs, o: 122, h: 132, l: 120, c: 121.0, v: 1200 }
  ]);
  const stSfp = ctx.extract4hStructureStateV19_(barsSfp, cfg);
  assert.strictEqual(stSfp.st, 'CHOP', 'v19.9 ZL2C: прокол тенью (SFP) без закрепления должен давать CHOP: ' + JSON.stringify(stSfp));
  pass('v19.9: ZL2C 2-bar closed BOS triggers PATH_A on 4-swing H0->L1->H2->L3 (1-close & SFP rejected)');
}

// ---------- TEST 113 (v19.9): COWUSDT wick-spike regression (0.10830 -> 0.09940 -> 0.11370 -> 0.10790 + wick 0.13060) ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000;
  const stepMs = 4 * 3600 * 1000;
  const anchors = [[0, 0.1030], [12, 0.10830], [24, 0.09940], [36, 0.11370], [48, 0.10790], [53, 0.11250]];
  const map = new Map(anchors);
  const keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 53; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let prevK = keys[0], nextK = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) {
        if (i > keys[k] && i < keys[k + 1]) { prevK = keys[k]; nextK = keys[k + 1]; break; }
      }
      p = map.get(prevK) + ((i - prevK) / (nextK - prevK)) * (map.get(nextK) - map.get(prevK));
    }
    const spread = 0.0002;
    const h = (i === 12 || i === 36) ? p : p + spread;
    const l = (i === 24 || i === 48) ? p : p - spread;
    bars.push({ ts: baseTs + i * stepMs, o: p, h: h, l: l, c: p, v: 5000 });
  }
  // 2 closed BOS bars > 0.11370, then 3rd closed bar spikes wick to 0.13060 and closes at 0.12100 (> 0.11370, < prior high 0.12400)
  bars.push({ ts: baseTs + 54 * stepMs, o: 0.1130, h: 0.12000, l: 0.1125, c: 0.11850, v: 9000 });
  bars.push({ ts: baseTs + 55 * stepMs, o: 0.1185, h: 0.12400, l: 0.1180, c: 0.12250, v: 9000 });
  bars.push({ ts: baseTs + 56 * stepMs, o: 0.1225, h: 0.13060, l: 0.1200, c: 0.12100, v: 15000 });

  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'ACTIVE', 'COWUSDT: должен быть ACTIVE в PATH_A: ' + JSON.stringify(st));
  assert.strictEqual(st.pathMode, 'PATH_A');
  assert.strictEqual(st.swingSource, 'ZL2C');
  assert(Math.abs(st.impHigh - 0.13060) < 1e-6, 'COWUSDT: impHigh обязан захватить wick-пик 0.13060, получено ' + st.impHigh);
  assert(Math.abs(st.impLow - 0.10790) < 1e-6, 'COWUSDT: impLow обязан быть 0.10790, получено ' + st.impLow);
  assert(st.chain.startsWith('⚡ [BOS→Пик] '), 'COWUSDT: chain должен иметь маркер ⚡ [BOS→Пик]');

  // Live price at 0.1136 (~75% retrace of 0.10790 -> 0.13060) enters IN_POI immediately without waiting for R=5
  const res = ctx.evaluateLivePoiFromStateV19_(st, 0.1136, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'COWUSDT: цена 0.1136 (~75% Fib) обязана сразу попадать в IN_POI: ' + JSON.stringify(res));
  assert.strictEqual(res.pathMode, 'PATH_A');
  assert(res.retracePct >= 74 && res.retracePct <= 76, 'COWUSDT: откат должен быть ~75%, получено ' + res.retracePct);
  pass('v19.9: COWUSDT wick-spike regression (impHigh=0.13060, immediate IN_POI at 75% Fib without R=5 delay)');
}

// ---------- TEST 114 (v19.9): Closed-bar HL invalidation aborts ZL2C (BROKEN) & parse4hClosedBarsV19_ drops unclosed bar ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000;
  const stepMs = 4 * 3600 * 1000;
  const anchors = [[0, 102], [12, 110], [24, 100], [36, 120], [48, 108], [53, 118]];
  const map = new Map(anchors);
  const keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 53; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let prevK = keys[0], nextK = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) {
        if (i > keys[k] && i < keys[k + 1]) { prevK = keys[k]; nextK = keys[k + 1]; break; }
      }
      p = map.get(prevK) + ((i - prevK) / (nextK - prevK)) * (map.get(nextK) - map.get(prevK));
    }
    bars.push({ ts: baseTs + i * stepMs, o: p, h: p + 0.5, l: p - 0.5, c: p, v: 1000 });
  }
  bars.push({ ts: baseTs + 54 * stepMs, o: 119, h: 125, l: 118.5, c: 124, v: 1200 });
  bars.push({ ts: baseTs + 55 * stepMs, o: 124, h: 128, l: 123, c: 127, v: 1200 });
  // Bar 56 breaks HL (107.5) -> BROKEN
  bars.push({ ts: baseTs + 56 * stepMs, o: 125, h: 125, l: 106.0, c: 107.0, v: 3000 });
  const stBroken = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(stBroken.st, 'BROKEN', 'v19.9: пробой HL на закрытом 4H баре обязан давать BROKEN: ' + JSON.stringify(stBroken));

  // Unclosed current 4H bar dropped by parse4hClosedBarsV19_ (0% repainting)
  const curOpen = Math.floor(Date.now() / stepMs) * stepMs;
  const rawJson = JSON.stringify({
    data: [
      { time: curOpen - 2 * stepMs, open: 100, high: 105, low: 99, close: 104, baseVol: 10 },
      { time: curOpen - stepMs, open: 104, high: 108, low: 103, close: 107, baseVol: 10 },
      { time: curOpen, open: 107, high: 150, low: 107, close: 149, baseVol: 10 }
    ]
  });
  const parsed = ctx.parse4hClosedBarsV19_(rawJson, curOpen + 60000);
  assert.strictEqual(parsed.length, 2, 'v19.9: незакрытый 4H бар обязан отбрасываться');
  assert(parsed.every(b => b.ts < curOpen), 'v19.9: в массиве баров не должно быть незакрытых свечей');
  pass('v19.9: closed-bar HL invalidation aborts ZL2C (BROKEN) & unclosed 4H bar strictly dropped');
}

// ---------- TEST 115 (v19.9): PATH_B (C5) precedence, 100% live-cache parity (no impHigh mutation), & isEarlyApproach38 ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000;
  const stepMs = 4 * 3600 * 1000;
  // 5-swing LONG ending on confirmed H5 (H1->L2->H3->L4->H5)
  const anchors = [[0, 100], [10, 115], [20, 106], [32, 126], [42, 116], [54, 140], [60, 132]];
  const map = new Map(anchors);
  const keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 60; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let prevK = keys[0], nextK = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) {
        if (i > keys[k] && i < keys[k + 1]) { prevK = keys[k]; nextK = keys[k + 1]; break; }
      }
      p = map.get(prevK) + ((i - prevK) / (nextK - prevK)) * (map.get(nextK) - map.get(prevK));
    }
    bars.push({ ts: baseTs + i * stepMs, o: p, h: p + 0.5, l: p - 0.5, c: p, v: 1000 });
  }
  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'ACTIVE', 'PATH_B: подтверждённая 5-свинговая структура должна быть ACTIVE: ' + JSON.stringify(st));
  assert.strictEqual(st.pathMode, 'PATH_B', 'PATH_B: при подтверждённом 5-м свинге приоритет у PATH_B');
  assert.strictEqual(st.swingSource, 'C5');
  assert(st.chain.startsWith('✓ [5 свингов] '), 'PATH_B: chain должен начинаться с ✓ [5 свингов]');

  // 100% live-cache parity: livePrice > impHigh must NEVER mutate state.impHigh
  const origImpHigh = st.impHigh;
  const origImpLow = st.impLow;
  const resAbove = ctx.evaluateLivePoiFromStateV19_(st, origImpHigh + 10, cfg);
  assert.strictEqual(st.impHigh, origImpHigh, 'live-cache parity: evaluateLivePoiFromStateV19_ не должен мутировать impHigh');
  assert.strictEqual(st.impLow, origImpLow, 'live-cache parity: evaluateLivePoiFromStateV19_ не должен мутировать impLow');
  assert.strictEqual(resAbove.status, 'STRUCT_WAIT_POI');
  assert.strictEqual(resAbove.isEarlyApproach38, false);

  // Early approach 38-50%: ~42% retrace
  const price42 = origImpHigh - (origImpHigh - origImpLow) * 0.42;
  const res42 = ctx.evaluateLivePoiFromStateV19_(st, price42, cfg);
  assert.strictEqual(res42.status, 'STRUCT_WAIT_POI');
  assert.strictEqual(res42.isEarlyApproach38, true, 'isEarlyApproach38 обязан быть true при откате 42%');
  pass('v19.9: PATH_B (C5) precedence, 100% live-cache parity (no impHigh mutation), & isEarlyApproach38 verified');
}

// ---------- TEST 116 (v19.9): History POI path-invariant deduplication (PATH_A -> PATH_B promotion preserves firstSeenStr) ----------
{
  const activeMap = { 'LONG|COWUSDT': { firstSeenStr: '2026-04-14 08:30', invPrefix: '0.1079' } };
  const promotedLong = [{
    sym: 'COWUSDT', mkt: 'Крипто', price: 0.1136, poiLabel: 'Fib 75% (Discount)',
    retracePct: 75, impBoundsStr: '0.1079 → 0.1306', invLvl: 0.1079, distInvPct: 5.02,
    eff: 0.43, totalVol24: 15000000, pathMode: 'PATH_B', swingSource: 'C5'
  }];
  const freshRecs = ctx.assignFirstSeenAndCollectHistoryV19_(activeMap, promotedLong, [], '2026-04-14 12:30');
  assert.strictEqual(promotedLong[0].firstSeenStr, '2026-04-14 08:30', 'Переход PATH_A → PATH_B должен сохранять firstSeenStr');
  assert.strictEqual(freshRecs.length, 0, 'Переход PATH_A → PATH_B по тому же invLvl не должен создавать дубль в ИСТОРИЯ POI');
  pass('v19.9: History POI path-invariant deduplication (PATH_A -> PATH_B preserves firstSeenStr, 0 duplicates)');
}

// ---------- TEST 117 (v19.9): Static invariants (VERSION_V19, ZL_CONFIG_V199, 7 tabs, STR4H_V199U_, approach38 meta, PATH_A tint) ----------
{
  const ver = vm.runInContext('VERSION_V19', ctx);
  const zlCfg = vm.runInContext('ZL_CONFIG_V199', ctx);
  const keepTabs = vm.runInContext('KEEP_TABS_V19', ctx);
  assert.strictEqual(ver, 'v19.9', 'VERSION_V19 должна быть v19.9');
  assert(zlCfg && zlCfg.enabled === true && zlCfg.bosMode === '2CLOSE' && zlCfg.bosConfirmBars === 2, 'ZL_CONFIG_V199 должен задавать 2CLOSE / 2 бара');
  assert.strictEqual(keepTabs.length, 7, 'KEEP_TABS_V19 обязан содержать ровно 7 вкладок');
  assert(code.includes('STR4H_V199U_'), 'Кэш-ключ 4H обязан быть обновлён до STR4H_V199U_');
  assert(code.includes('подход 38–50%: '), 'Мета-строка POI должна показывать счётчик подход 38–50%');
  assert(code.includes("if (it.pathMode === 'PATH_A') rb[8] = '#F1F5F9';"), 'renderPoiTabV19_ должен мягко подсвечивать колонку I для PATH_A');
  pass('v19.9: static invariants (VERSION_V19, ZL_CONFIG_V199, 7 tabs, STR4H_V199U_, approach38 meta, PATH_A tint) verified');
}

// ---------- TEST 118 (v19.9.1 ОТК): S2_OUTSIDE_BAR_BOUNCEINV — outside-свеча после отбоя от POI в PATH_A обязана давать BROKEN ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000, stepMs = 4 * 3600 * 1000;
  const anchors = [[0, 104], [12, 110], [24, 102], [36, 122], [48, 114], [53, 121]];
  const map = new Map(anchors), keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 53; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let pk = keys[0], nk = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) { if (i > keys[k] && i < keys[k + 1]) { pk = keys[k]; nk = keys[k + 1]; break; } }
      p = map.get(pk) + ((i - pk) / (nk - pk)) * (map.get(nk) - map.get(pk));
    }
    bars.push({ ts: baseTs + i * stepMs, o: p, h: p + 0.5, l: p - 0.5, c: p, v: 1000 });
  }
  bars.push({ ts: baseTs + 54 * stepMs, o: 122, h: 132, l: 121.5, c: 130, v: 1200 });
  bars.push({ ts: baseTs + 55 * stepMs, o: 130, h: 142, l: 129, c: 140, v: 1200 }); // 2-close BOS confirmed, runExt=142
  bars.push({ ts: baseTs + 56 * stepMs, o: 140, h: 140, l: 124, c: 126, v: 1200 }); // pullback >50% into POI
  bars.push({ ts: baseTs + 57 * stepMs, o: 126, h: 137, l: 126, c: 136, v: 1200 }); // bounce >= 1.5*ATR -> sets bounceInv=124
  bars.push({ ts: baseTs + 58 * stepMs, o: 136, h: 145, l: 120, c: 125, v: 3000 }); // OUTSIDE BAR breaking bounceInv (120 < 124) while c > breakLvl
  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'BROKEN', 'v19.9.1: outside-свеча после отбоя от POI не должна маскировать слом bounceInv: ' + JSON.stringify(st));
  pass('v19.9.1 OTK: S2_OUTSIDE_BAR_BOUNCEINV outside-bar after POI bounce returns BROKEN');
}

// ---------- TEST 119 (v19.9.1 ОТК): Зеркальный SHORT wick-спайк (COWUSDT SHORT mirror) в PATH_A ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000, stepMs = 4 * 3600 * 1000;
  const anchors = [[0, 0.125], [12, 0.118], [24, 0.127], [36, 0.112], [48, 0.118], [53, 0.113]];
  const map = new Map(anchors), keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 53; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let pk = keys[0], nk = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) { if (i > keys[k] && i < keys[k + 1]) { pk = keys[k]; nk = keys[k + 1]; break; } }
      p = map.get(pk) + ((i - pk) / (nk - pk)) * (map.get(nk) - map.get(pk));
    }
    const spread = 0.0002;
    bars.push({ ts: baseTs + i * stepMs, o: p, h: (i === 24 || i === 48) ? p : p + spread, l: (i === 12 || i === 36) ? p : p - spread, c: p, v: 5000 });
  }
  bars.push({ ts: baseTs + 54 * stepMs, o: 0.113, h: 0.1135, l: 0.106, c: 0.107, v: 5000 });
  bars.push({ ts: baseTs + 55 * stepMs, o: 0.107, h: 0.108, l: 0.103, c: 0.104, v: 5000 });
  bars.push({ ts: baseTs + 56 * stepMs, o: 0.104, h: 0.106, l: 0.095, c: 0.105, v: 9000 }); // wick 0.095, close 0.105 < 0.112
  const st = ctx.extract4hStructureStateV19_(bars, cfg);
  assert.strictEqual(st.st, 'ACTIVE', 'SHORT COWUSDT: обязан быть ACTIVE: ' + JSON.stringify(st));
  assert.strictEqual(st.dir, 'SHORT');
  assert.strictEqual(st.pathMode, 'PATH_A');
  assert(Math.abs(st.impLow - 0.095) < 1e-6, 'SHORT COWUSDT: impLow обязан захватить wick-дно 0.095, получено ' + st.impLow);
  assert(st.chain.startsWith('⚡ [BOS→Пик] ') && st.chain.includes('Дно:'), 'SHORT PATH_A chain обязан содержать Дно:');
  const res = ctx.evaluateLivePoiFromStateV19_(st, 0.111, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'SHORT COWUSDT: откат 70% обязан сразу попадать в IN_POI');
  pass('v19.9.1 OTK: SHORT COWUSDT wick-spike mirror in PATH_A (impLow=0.095, immediate IN_POI)');
}

// ---------- TEST 120 (v19.9.1 ОТК): Бесшовный переход PATH_A (4 свинга) -> PATH_B (5 свингов) на одной серии баров ----------
{
  const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };
  const baseTs = 1700000000000, stepMs = 4 * 3600 * 1000;
  const anchors = [[0, 104], [12, 110], [24, 102], [36, 122], [48, 114], [53, 121]];
  const map = new Map(anchors), keys = anchors.map(a => a[0]);
  const bars = [];
  for (let i = 0; i <= 53; i++) {
    let p;
    if (map.has(i)) p = map.get(i);
    else {
      let pk = keys[0], nk = keys[keys.length - 1];
      for (let k = 0; k < keys.length - 1; k++) { if (i > keys[k] && i < keys[k + 1]) { pk = keys[k]; nk = keys[k + 1]; break; } }
      p = map.get(pk) + ((i - pk) / (nk - pk)) * (map.get(nk) - map.get(pk));
    }
    bars.push({ ts: baseTs + i * stepMs, o: p, h: p + 0.5, l: p - 0.5, c: p, v: 1000 });
  }
  bars.push({ ts: baseTs + 54 * stepMs, o: 122, h: 132, l: 121.5, c: 130, v: 1200 });
  bars.push({ ts: baseTs + 55 * stepMs, o: 130, h: 142, l: 129, c: 140, v: 1200 });
  const stA = ctx.extract4hStructureStateV19_(bars, cfg);
  const barsB = bars.concat([
    { ts: baseTs + 56 * stepMs, o: 140, h: 140, l: 135, c: 136, v: 1000 },
    { ts: baseTs + 57 * stepMs, o: 136, h: 137, l: 133, c: 134, v: 1000 },
    { ts: baseTs + 58 * stepMs, o: 134, h: 135, l: 131, c: 132, v: 1000 },
    { ts: baseTs + 59 * stepMs, o: 132, h: 133, l: 129, c: 130, v: 1000 },
    { ts: baseTs + 60 * stepMs, o: 130, h: 131, l: 127, c: 128, v: 1000 }
  ]);
  const stB = ctx.extract4hStructureStateV19_(barsB, cfg);
  assert.strictEqual(stA.pathMode, 'PATH_A');
  assert.strictEqual(stB.pathMode, 'PATH_B');
  assert.strictEqual(stA.impLow, stB.impLow, 'Переход PATH_A -> PATH_B обязан сохранять impLow');
  assert.strictEqual(stA.impHigh, stB.impHigh, 'Переход PATH_A -> PATH_B обязан сохранять impHigh');
  assert.strictEqual(stA.invLvl, stB.invLvl, 'Переход PATH_A -> PATH_B обязан сохранять invLvl');
  pass('v19.9.1 OTK: seamless PATH_A -> PATH_B promotion preserves exact impLow/impHigh/invLvl');
}

// ---------- TEST 121 (v19.9.1 ОТК): 1H контртренд (h1.dir !== htfDir, h1.subDir === htfDir) не пишет «Все таймфреймы смотрят вверх» ----------
{
  const mkTf = (label, dir, extra) => Object.assign({
    label: label, dir: dir, subDir: dir, minorDir: dir, isRange: false, inPoi: false,
    retracePct: 40, impLow: 100, impHigh: 120, invLvl: 100, poiLabel: '', isFreshBos: false
  }, extra || {});
  const byTf = {
    '1w': mkTf('1W', 'LONG'),
    '1d': mkTf('1D', 'LONG', { inPoi: true, retracePct: 60 }),
    '4h': mkTf('4H', 'LONG', { inPoi: true, retracePct: 75 }),
    '1h': mkTf('1H', 'SHORT', { subDir: 'LONG', retracePct: 20 }),
    '15m': mkTf('15m', 'LONG', { minorDir: 'LONG' })
  };
  const mtfRes = ctx.populateMtfRolesAndRoomV19_(byTf, 108, 'COWUSDT');
  assert.strictEqual(mtfRes.ltfStatus, 'ACTIVE_CONFIRMED', 'ltfStatus остаётся ACTIVE_CONFIRMED для parity');
  assert(!mtfRes.masterHuman.includes('Все таймфреймы смотрят'), 'При 1H=SHORT баннер не должен писать «Все таймфреймы смотрят вверх»: ' + mtfRes.masterHuman);
  assert(mtfRes.masterHuman.includes('1H-суб') && byTf['1h'].roleHuman.includes('суб-структура'), '1H roleHuman и masterHuman обязаны честно указывать разворот по суб-структуре');
  pass('v19.9.1 OTK: 1H counter-trend with aligned subDir shows honest sub-structure banner (no false all-TF alignment)');
}

// ---------- TEST 122 (v19.9.1 ОТК): deploy_live_v1831.command EXIT trap, node check, clasp check & clean ZL_CONFIG_V199 ----------
{
  const dep = fs.readFileSync(path.join(__dirname, '..', 'deploy_live_v1831.command'), 'utf8');
  assert(dep.includes('trap pause_on_exit EXIT'), 'deploy_live_v1831.command обязан иметь EXIT trap для паузы при ошибке');
  assert(dep.includes('command -v node'), 'deploy_live_v1831.command обязан проверять наличие node');
  assert(dep.includes('clasp show-authorized-user'), 'deploy_live_v1831.command обязан проверять авторизацию clasp');
  const zlCfg = vm.runInContext('ZL_CONFIG_V199', ctx);
  assert.deepStrictEqual(Object.keys(zlCfg).sort(), ['bosAtrMult', 'bosConfirmBars', 'bosMode', 'enabled'], 'ZL_CONFIG_V199 не должен содержать мёртвых полей');
  assert(code.includes('(5 свингов / BOS→Пик без запила)'), 'Пустая заглушка renderPoiTabV19_ должна упоминать оба пути (5 свингов / BOS→Пик)');
  pass('v19.9.1 OTK: deploy EXIT trap + node/clasp checks, zero dead ZL_CONFIG_V199 fields & updated empty-state text verified');
}

// ---------- TEST 123 (OTK-01): Flicker re-entry on same dir|sym|invPrefix preserves firstSeenStr & zero duplicates ----------
{
  const histRecs = [
    { tsStr: '2026-12-27 04:06', dir: 'LONG', sym: 'SFPUSDT', invStr: '0.14560 (8.66%)', invPrefix: '0.14560' }
  ];
  const fakeSs = { getSpreadsheetTimeZone: () => 'UTC', getSheetByName: () => null };
  const activeMap = ctx.readActivePoiSeenMapV19_(fakeSs, histRecs);
  // Мерцание: SFPUSDT временно выпал с активной вкладки и вернулся в 11:30 на том же импульсе 0.14560
  const reEntry = [{ sym: 'SFPUSDT', invLvl: 0.1456, price: 0.1576, poiLabel: 'Fib 55% (Discount)', retracePct: 55, distInvPct: 7.61, eff: 0.38, totalVol24: 321000 }];
  const freshDup = ctx.assignFirstSeenAndCollectHistoryV19_(activeMap, reEntry, [], '2026-12-27 11:30', 'UTC');
  assert.strictEqual(freshDup.length, 0, 'OTK-01: повторный вход на том же invPrefix не должен создавать дубль в истории');
  assert.strictEqual(reEntry[0].firstSeenStr, '2026-12-27 04:06', 'OTK-01: firstSeenStr обязан сохраниться с первого входа 04:06');
  // Новый импульс (другой invLvl = 0.15100) обязан создать новую запись
  const newImpulse = [{ sym: 'SFPUSDT', invLvl: 0.1510, price: 0.1620, poiLabel: 'Fib 62%', retracePct: 62, distInvPct: 6.79, eff: 0.44, totalVol24: 500000 }];
  const freshNew = ctx.assignFirstSeenAndCollectHistoryV19_(activeMap, newImpulse, [], '2026-12-27 15:00', 'UTC');
  assert.strictEqual(freshNew.length, 1, 'OTK-01: новый импульс с другим invPrefix обязан создать запись в истории');
  assert.strictEqual(newImpulse[0].firstSeenStr, '2026-12-27 15:00');
  pass('OTK-01: Flicker re-entry preserves firstSeenStr with 0 duplicates; new impulse invPrefix logs new row');
}

// ---------- TEST 124 (OTK-02): sameInvPrefixV19_ fail-closed on blanks/placeholders & scale-invariant micro-prices ----------
{
  assert.strictEqual(ctx.sameInvPrefixV19_('', '0.14560'), false, 'OTK-02: пустая строка не должна совпадать с ценой');
  assert.strictEqual(ctx.sameInvPrefixV19_('', ''), false, 'OTK-02: две пустые строки не должны совпадать');
  assert.strictEqual(ctx.sameInvPrefixV19_('—', '—'), false, 'OTK-02: плейсхолдеры «—» не должны совпадать');
  assert.strictEqual(ctx.sameInvPrefixV19_(null, 'N/A'), false, 'OTK-02: null/N/A должны fail-closed');
  assert.strictEqual(ctx.sameInvPrefixV19_('5e-9', '6e-9'), false, 'OTK-02: микроцены 5e-9 и 6e-9 (20% разница) не должны считаться равными');
  assert.strictEqual(ctx.sameInvPrefixV19_('1.2e-8', '0.000000012'), true, 'OTK-02: эквивалентные микроцены должны совпадать');
  assert.strictEqual(ctx.sameInvPrefixV19_('0,14560 (8.66%)', '0.14560 (7.61%)'), true, 'OTK-02: запятая и суффикс % должны нормализоваться');
  pass('OTK-02: sameInvPrefixV19_ fail-closed on empty/placeholders & scale-invariant on micro-prices');
}

// ---------- TEST 125 (OTK-03): Strict calendar dates (no rollover) & totalCount === longCount + shortCount ----------
{
  assert.strictEqual(ctx.formatHistoryTsV19_('2026-02-30 12:00', 'UTC'), '', 'OTK-03: 2026-02-30 обязан отклоняться');
  assert.strictEqual(ctx.formatHistoryTsV19_('2026-13-01 12:00', 'UTC'), '', 'OTK-03: месяц 13 обязан отклоняться');
  assert.strictEqual(ctx.formatHistoryTsV19_('2026-04-31 09:00', 'UTC'), '', 'OTK-03: 31 апреля обязан отклоняться');
  assert.strictEqual(ctx.formatHistoryTsV19_('27.12.2026 10:05', 'UTC'), '2026-12-27 10:05', 'OTK-03: RU-формат DD.MM.YYYY HH:mm должен нормализоваться');
  const recs = [
    { tsStr: '2026-02-30 12:00', dir: 'LONG', sym: 'BTCUSDT', invPrefix: '80000' },
    { tsStr: '2026-12-27 10:00', dir: 'LONG', sym: 'BTCUSDT', invPrefix: '80000' },
    { tsStr: '2026-12-27 11:00', dir: 'SHORT', sym: 'ETHUSDT', invPrefix: '3200' }
  ];
  const model = ctx.buildHistoryGroupedModelV19_(recs);
  const eventRows = model.rows.filter(r => r.kind === 'EVENT').length;
  assert.strictEqual(model.totalCount, 2, 'OTK-03: невалидная дата должна отбрасываться');
  assert.strictEqual(model.totalCount, model.longCount + model.shortCount, 'OTK-03: totalCount === longCount + shortCount');
  assert.strictEqual(model.totalCount, eventRows, 'OTK-03: totalCount === число EVENT строк');
  pass('OTK-03: Invalid calendar dates rejected & totalCount === longCount + shortCount === EVENT rows');
}

// ---------- TEST 126 (OTK-04): Locale comma numbers, percent strings & whitespace/boolean safety ----------
{
  assert.strictEqual(ctx.parseHistoryNumV19_('0,43', false), 0.43);
  assert.strictEqual(ctx.parseHistoryNumV19_('0,002467', false), 0.002467);
  assert.strictEqual(ctx.parseHistoryNumV19_('78%', true), 78);
  assert.strictEqual(ctx.parseHistoryNumV19_('   ', false), '', 'OTK-04: пробелы не должны превращаться в 0');
  assert.strictEqual(ctx.parseHistoryNumV19_(false, false), '', 'OTK-04: boolean false не должен превращаться в 0');
  const merged = ctx.mergeHistoryRecordsV19_([
    { tsStr: '2026-12-27 10:00', dir: 'LONG', sym: 'COWUSDT', price: '0,1131', retracePct: '77%', eff: '0,41', invStr: '0,10790 (4,85%)' },
    { tsStr: '2026-12-27 10:00', dir: 'LONG', sym: 'COWUSDT', price: 0.1131, retracePct: 77, eff: 0.41, invStr: '0.1079 (4.85%)' }
  ], []);
  assert.strictEqual(merged.length, 1, 'OTK-04: 0,10790 и 0.1079 обязаны дедуплицироваться в 1 запись');
  assert.strictEqual(merged[0].price, 0.1131);
  assert.strictEqual(merged[0].retracePct, 77);
  assert.strictEqual(merged[0].eff, 0.41);
  pass('OTK-04: Locale decimal commas, percent strings & whitespace/boolean coercion verified');
}

// ---------- TEST 127 (OTK-05): Durable PENDING_KEY save on render throw + chunking >8KB + A2 refresh ----------
{
  const origPS = ctx.PropertiesService;
  const origRender = ctx.renderHistoryTabV19_;
  const origRead = ctx.readHistoryRecordsV19_;
  const origReadSafe = ctx.readHistoryRecordsSafeV19_;
  const props = {};
  let a2Val = 'Всего в истории: 1 (🟢 LONG: 1 · 🔴 SHORT: 0 · Месяцев: 1 · Дней: 1) | Обновлено: 2026-12-27 10:00';
  ctx.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { if (Buffer.byteLength(String(v), 'utf8') > 9000) throw new Error('prop limit'); props[k] = v; },
      deleteProperty: (k) => { delete props[k]; }
    })
  };
  ctx.readHistoryRecordsV19_ = () => [{ tsStr: '2026-12-27 09:00', dir: 'LONG', sym: 'BTCUSDT', invPrefix: '80000' }];
  ctx.readHistoryRecordsSafeV19_ = () => ({ ok: true, records: ctx.readHistoryRecordsV19_() });
  const fakeHistSh = {
    getMaxRows: () => 100,
    getLastRow: () => 10,
    getRange: (a1) => ({ getValue: () => a2Val, setValue: (v) => { a2Val = v; } })
  };
  const fakeSs = { getSpreadsheetTimeZone: () => 'UTC', getSheetByName: (n) => (n === '📜 ИСТОРИЯ POI' ? fakeHistSh : null) };
  try {
    // 1) Сбой renderHistoryTabV19_ обязан сохранить >8KB записей в чанки PENDING_HISTORY_RECS_V19*
    ctx.renderHistoryTabV19_ = () => { throw new Error('render boom'); };
    const bigBatch = [];
    for (let i = 0; i < 65; i++) bigBatch.push({ tsStr: '2026-12-27 12:00', dir: 'LONG', sym: 'TKN' + i + 'USDT', invPrefix: String(10 + i), poiLabel: 'Fib 62% ' + 'x'.repeat(110) });
    const failRes = ctx.appendAndRenderHistoryV19_(fakeSs, bigBatch, '2026-12-27 12:00', {});
    assert.strictEqual(failRes, null, 'OTK-05: при исключении рендера возвращается null');
    assert(props.PENDING_HISTORY_RECS_V19 && props.PENDING_HISTORY_RECS_V19__1, 'OTK-05: >8KB записей должны разложиться по чанкам PENDING_KEY');

    // 2) Следующий успешный рендер обязан подхватить все 65 отложенных записей и очистить все чанки
    let recoveredCount = 0;
    ctx.renderHistoryTabV19_ = (ss, merged) => { recoveredCount = merged.length; return { ok: true }; };
    const okRes = ctx.appendAndRenderHistoryV19_(fakeSs, [], '2026-12-27 12:30', {});
    assert(okRes && okRes.ok === true, 'OTK-05: повторный рендер должен завершиться успешно');
    assert.strictEqual(recoveredCount, 66, 'OTK-05: 1 существующая + 65 отложенных = 66 записей без потерь');
    assert.strictEqual(props.PENDING_HISTORY_RECS_V19, undefined, 'OTK-05: основной PENDING_KEY очищен после успеха');
    assert.strictEqual(props.PENDING_HISTORY_RECS_V19__1, undefined, 'OTK-05: чанк PENDING_KEY__1 очищен после успеха');

    // 3) Когда новых записей нет — A2 «Обновлено:» всё равно актуализируется без полной перерисовки
    ctx.appendAndRenderHistoryV19_(fakeSs, [], '2026-12-27 13:00', {});
    assert(a2Val.endsWith('Обновлено: 2026-12-27 13:00'), 'OTK-05: A2 Обновлено обязано обновляться на пустом скане: ' + a2Val);
  } finally {
    ctx.PropertiesService = origPS;
    ctx.renderHistoryTabV19_ = origRender;
    ctx.readHistoryRecordsV19_ = origRead;
    ctx.readHistoryRecordsSafeV19_ = origReadSafe;
  }
  pass('OTK-05: Durable chunked PENDING_KEY recovery on render throw & A2 timestamp refresh verified');
}

// ---------- TEST 128 (OTK-06): Date timezone fidelity & malformed nowStr fallback ----------
{
  const origUtil = ctx.Utilities;
  ctx.Utilities = {
    formatDate: (d, tz) => (tz === 'Europe/Moscow' ? '2026-12-28 02:30' : '2026-12-27 23:30')
  };
  try {
    const utcDt = new Date('2026-12-27T23:30:00Z');
    assert.strictEqual(ctx.formatHistoryTsV19_(utcDt, 'Europe/Moscow'), '2026-12-28 02:30', 'OTK-06: Date должен форматироваться в переданной TZ');
    const items = [{ sym: 'btcusdt', invLvl: 80000, price: 82000, poiLabel: 'Fib 62%', retracePct: 62, distInvPct: 2.5, eff: 0.45, totalVol24: 1000000 }];
    const recs = ctx.assignFirstSeenAndCollectHistoryV19_({}, items, [], 'BAD_TS_STRING', 'Europe/Moscow');
    assert.strictEqual(recs.length, 1);
    assert.strictEqual(recs[0].sym, 'BTCUSDT', 'OTK-06: тикер должен нормализоваться к UPPERCASE');
    assert(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(recs[0].tsStr), 'OTK-06: malformed nowStr должен откатываться на валидный timestamp: ' + recs[0].tsStr);
  } finally {
    ctx.Utilities = origUtil;
  }
  pass('OTK-06: Date timezone fidelity, uppercase sym normalization & malformed nowStr fallback verified');
}

// ---------- TEST 129 (OTK-07): ISO week-year boundary (2025-12-29, 2026-12-31, 2027-01-01, 2027-01-04) ----------
{
  const p1 = ctx.parseHistoryTsV19_('2025-12-29 10:00');
  const p2 = ctx.parseHistoryTsV19_('2026-12-31 10:00');
  const p3 = ctx.parseHistoryTsV19_('2027-01-01 10:00');
  const p4 = ctx.parseHistoryTsV19_('2027-01-04 10:00');
  assert.strictEqual(p1.isoYear + '-W' + String(p1.weekNum).padStart(2, '0'), '2026-W01', 'OTK-07: 2025-12-29 -> 2026-W01');
  assert.strictEqual(p2.isoYear + '-W' + String(p2.weekNum).padStart(2, '0'), '2026-W53', 'OTK-07: 2026-12-31 -> 2026-W53');
  assert.strictEqual(p3.isoYear + '-W' + String(p3.weekNum).padStart(2, '0'), '2026-W53', 'OTK-07: 2027-01-01 -> 2026-W53');
  assert.strictEqual(p4.isoYear + '-W' + String(p4.weekNum).padStart(2, '0'), '2027-W01', 'OTK-07: 2027-01-04 -> 2027-W01');
  pass('OTK-07: ISO week-year boundary transitions (W01/W53) verified');
}

// ---------- TEST 130 (OTK-08): v19.9 pathMode badge, distInvPct .toFixed(2) & deterministic invPrefix sort ----------
{
  const itemsA = [{ sym: 'COWUSDT', invLvl: 0.1079, price: 0.1131, poiLabel: 'Fib 77%', pathMode: 'PATH_A', retracePct: 77, distInvPct: 4.6, eff: 0.41, totalVol24: 2000000 }];
  const itemsB = [{ sym: 'SOLUSDT', invLvl: 140.5, price: 148.2, poiLabel: '4H FVG', pathMode: 'PATH_B', retracePct: 60, distInvPct: 5.2, eff: 0.50, totalVol24: 50000000 }];
  const fresh = ctx.assignFirstSeenAndCollectHistoryV19_({}, itemsA, itemsB, '2026-12-27 14:00', 'UTC');
  assert(fresh[0].poiLabel.includes('⚡ BOS→Пик'), 'OTK-08: PATH_A обязан добавлять бейдж ⚡ BOS→Пик: ' + fresh[0].poiLabel);
  assert(fresh[0].invStr.includes('(4.60%)'), 'OTK-08: distInvPct обязан форматироваться до 2 знаков: ' + fresh[0].invStr);
  assert(fresh[1].poiLabel.includes('✓ C5'), 'OTK-08: PATH_B обязан добавлять бейдж ✓ C5: ' + fresh[1].poiLabel);
  assert(fresh[1].invStr.includes('(5.20%)'), 'OTK-08: distInvPct обязан форматироваться до 2 знаков: ' + fresh[1].invStr);
  const sorted = ctx.mergeHistoryRecordsV19_([
    { tsStr: '2026-12-27 14:00', dir: 'LONG', sym: 'BTCUSDT', invPrefix: '81000' },
    { tsStr: '2026-12-27 14:00', dir: 'LONG', sym: 'BTCUSDT', invPrefix: '80000' }
  ], []);
  assert.strictEqual(sorted[0].invPrefix, '80000', 'OTK-08: детерминированный tie-breaker по invPrefix');
  pass('OTK-08: PATH_A/PATH_B badges, .toFixed(2) invPct & deterministic invPrefix tie-breaker verified');
}

// ---------- TEST 131 (OTK-09): Zero-signal invariant on History POI & append-before-renderPoi order ----------
{
  const histSlice = code.slice(code.indexOf('function formatHistoryTsV19_'), code.indexOf('function expandHistoryAllV195'));
  const forbidden = /(?:\bсигнал|ТВХ|\bTVX\b|stop[- ]?loss|take[- ]?profit|\bSL\b|\bTP\b)/i;
  assert(!forbidden.test(histSlice), 'OTK-09: в подсистеме истории POI запрещены торговые сигналы / ТВХ / SL / TP');
  const scanSlice = code.slice(code.indexOf('const activePoiMap = readActivePoiSeenMapV19_(ss);'), code.indexOf('if (cfg.emailEnabled)'));
  const idxAppend = scanSlice.indexOf('appendAndRenderHistoryV19_');
  const idxRenderPoi = scanSlice.indexOf('renderPoiTabV19_');
  assert(idxAppend > 0 && idxRenderPoi > 0 && idxAppend < idxRenderPoi, 'OTK-09: appendAndRenderHistoryV19_ обязан выполняться ДО renderPoiTabV19_');
  pass('OTK-09: Zero-signal invariant & durable append-before-renderPoi execution order verified');
}

// ---------- TEST 132 (OTK-10): 7-tab contract, 12 cols A:L, pre-write memory build & @ format before setValues ----------
{
  const keepTabs = vm.runInContext('KEEP_TABS_V19', ctx);
  const histCols = vm.runInContext('HISTORY_COLS_V19', ctx);
  assert.strictEqual(keepTabs.length, 7, 'OTK-10: ровно 7 вкладок в KEEP_TABS_V19');
  assert.strictEqual(keepTabs[3], '📜 ИСТОРИЯ POI', 'OTK-10: единая вкладка 📜 ИСТОРИЯ POI на позиции 4');
  assert.strictEqual(histCols, 12, 'OTK-10: ровно 12 колонок A:L в истории');
  const renderSrc = code.slice(code.indexOf('function renderHistoryTabV19_'), code.indexOf('function appendAndRenderHistoryV19_'));
  assert(renderSrc.indexOf('buildHistoryGroupedModelV19_') < renderSrc.indexOf('deleteRows(5,'), 'OTK-10: модель обязана собираться в памяти ДО deleteRows');
  assert(renderSrc.indexOf("setNumberFormat('@')") < renderSrc.indexOf('rng.setValues(values)'), 'OTK-10: текстовый формат @ для колонки A обязан задаваться ДО setValues');
  assert(renderSrc.includes('sh.getRange(4, 1, 1, sh.getMaxColumns()).breakApart().clear()'), 'OTK-10: breakApart() обязан выполняться на полную ширину sh.getMaxColumns()');
  pass('OTK-10: 7-tab contract, 12 cols A:L, pre-write memory build, @ before setValues & safe breakApart verified');
}

// ---------- TEST 133 (SIG-OTK-01): formatMtfRowHumanV19_ zWord honors r.inPoi & [r.fibMin, r.fibMax] (COWUSDT 55% vs 62%) ----------
{
  const rowOut = { tf: '4h', label: '4H', dir: 'LONG', isRange: false, strongLvl: 0.09940, weakLvl: 0.13060, retracePct: 55, fibMin: 62, fibMax: 82, inPoi: false, lastEvent: 'BOS', biasDir: 'LONG' };
  const fmtOut = ctx.formatMtfRowHumanV19_(rowOut, 2);
  assert(fmtOut.vals[2].includes('до зоны 62%'), 'SIG-OTK-01: при 55% и fibMin=62 обязано писать (до зоны 62%), получено: ' + fmtOut.vals[2]);
  assert(!fmtOut.vals[2].includes('зона отката'), 'SIG-OTK-01: запрещено писать (зона отката) при inPoi=false и retP < fibMin');
  const rowIn = Object.assign({}, rowOut, { retracePct: 68, inPoi: true });
  const fmtIn = ctx.formatMtfRowHumanV19_(rowIn, 2);
  assert(fmtIn.vals[2].includes('в зоне POI'), 'SIG-OTK-01: при inPoi=true обязано писать (в зоне POI), получено: ' + fmtIn.vals[2]);
  pass('SIG-OTK-01: formatMtfRowHumanV19_ zWord honors inPoi & fibMin/fibMax (zero R14 vs R18 contradiction)');
}

// ---------- TEST 134 (SIG-OTK-02): computeCounterTrendRoomV19_ binds До 4H FVG strictly to displayed fvgLo/fvgHi ----------
{
  const h4Cow = {
    tf: '4h', label: '4H', dir: 'LONG', isRange: false, inPoi: false,
    strongLvl: 0.09940, weakLvl: 0.13060, fibMin: 62, fibMax: 82, atr: 0.004,
    fvgLo: 0.10760, fvgHi: 0.10790,
    fvgs: [{ lo: 0.10760, hi: 0.10790 }, { lo: 0.11180, hi: 0.11240 }]
  };
  const roomAtLive = ctx.computeCounterTrendRoomV19_(h4Cow, 0.11350);
  assert(roomAtLive && roomAtLive.state === 'BEFORE_POI', 'SIG-OTK-02: ожидался BEFORE_POI при lp=0.11350');
  assert(!roomAtLive.shortText.includes('0.11240'), 'SIG-OTK-02: скрытый FVG 0.11240 НЕ должен попадать в До 4H FVG: ' + roomAtLive.shortText);
  assert.strictEqual(roomAtLive.nearestLabel, '62%', 'SIG-OTK-02: ближайшим ориентиром при 0.11350 должен быть 62% (0.11126), а не скрытый FVG');
  // Если отображаемый FVG ближе fibMin (например fibMin=80% = 0.10564, а fvgHi=0.10790)
  const h4FvgNear = Object.assign({}, h4Cow, { fibMin: 80, fibMax: 88 });
  const roomNear = ctx.computeCounterTrendRoomV19_(h4FvgNear, 0.11350);
  assert.strictEqual(roomNear.nearestLabel, 'FVG', 'SIG-OTK-02: когда отображаемый FVG ближе fibMin, выбирается именно он');
  assert.strictEqual(roomNear.nearestLvl, 0.10790, 'SIG-OTK-02: уровень FVG обязан совпадать с отображаемым fvgHi=0.10790');
  // Зеркальный SHORT-кейс
  const h4Short = {
    tf: '4h', label: '4H', dir: 'SHORT', isRange: false, inPoi: false,
    strongLvl: 0.13060, weakLvl: 0.09940, fibMin: 80, fibMax: 88, atr: 0.004,
    fvgLo: 0.12210, fvgHi: 0.12240,
    fvgs: [{ lo: 0.12210, hi: 0.12240 }, { lo: 0.11760, hi: 0.11820 }]
  };
  const roomShort = ctx.computeCounterTrendRoomV19_(h4Short, 0.11650);
  assert.strictEqual(roomShort.nearestLvl, 0.12210, 'SIG-OTK-02: SHORT обязан брать fvgLo=0.12210 отображаемого FVG, а не скрытый 0.11760');
  pass('SIG-OTK-02: computeCounterTrendRoomV19_ FVG label strictly matches displayed fvgLo/fvgHi (LONG & SHORT)');
}

// ---------- TEST 135 (SIG-OTK-03): Live-cache parity for fvgLo/fvgHi in recomputeMtfForLivePriceV19_ ----------
{
  const fakeMtf = {
    symLabel: 'COWUSDT',
    byTf: {
      '1w': { tf: '1w', label: '1W', dir: 'SHORT', biasDir: 'SHORT', isRange: false, strongLvl: 0.17680, weakLvl: 0.07480, fibMin: 50, fibMax: 79, atr: 0.01, fvgs: [] },
      '1d': { tf: '1d', label: '1D', dir: 'LONG', biasDir: 'LONG', isRange: false, strongLvl: 0.07480, weakLvl: 0.13060, fibMin: 50, fibMax: 85, atr: 0.008, fvgs: [] },
      '4h': {
        tf: '4h', label: '4H', dir: 'LONG', biasDir: 'LONG', isRange: false, strongLvl: 0.09940, weakLvl: 0.13060, fibMin: 62, fibMax: 82, atr: 0.004,
        fvgs: [{ lo: 0.10760, hi: 0.10790 }, { lo: 0.11180, hi: 0.11240 }]
      },
      '1h': { tf: '1h', label: '1H', dir: 'SHORT', biasDir: 'SHORT', isRange: false, strongLvl: 0.12000, weakLvl: 0.11000, fibMin: 50, fibMax: 65, atr: 0.002, fvgs: [] },
      '15m': { tf: '15m', label: '15m', dir: 'SHORT', biasDir: 'SHORT', isRange: false, strongLvl: 0.11600, weakLvl: 0.11200, fibMin: 50, fibMax: 65, atr: 0.001, fvgs: [] }
    }
  };
  const rec = ctx.recomputeMtfForLivePriceV19_(fakeMtf, 0.11350);
  const h4Rec = rec.byTf['4h'];
  assert.strictEqual(h4Rec.fvgLo, 0.10760, 'SIG-OTK-03: кэш recomputeMtfForLivePriceV19_ обязан синхронизировать fvgLo=0.10760');
  assert.strictEqual(h4Rec.fvgHi, 0.10790, 'SIG-OTK-03: кэш recomputeMtfForLivePriceV19_ обязан синхронизировать fvgHi=0.10790');
  assert(!String(rec.masterHuman || '').includes('0.11240'), 'SIG-OTK-03: masterHuman после кэш-пересчёта не должен содержать скрытый 0.11240: ' + rec.masterHuman);
  pass('SIG-OTK-03: Live-cache parity for fvgLo/fvgHi & masterHuman verified');
}

// ---------- TEST 136 (SIG-OTK-04): Manual card R05 vs R14 bridge when 4H Funnel IN_POI & MTF outside ----------
{
  const cardSrc = code.slice(code.indexOf('function renderManualCardV19_'), code.indexOf('function runManualCheckV19_'));
  assert(cardSrc.includes('card.funnelInPoi && !mtf.inHtfPoi'), 'SIG-OTK-04: renderManualCardV19_ обязан добавлять пояснение при расхождении R05 IN_POI и MTF вне отката');
  assert(cardSrc.includes('Воронка 4H (5 свингов) уже в POI'), 'SIG-OTK-04: текст пояснения должен явно указывать на 5 свингов vs MTF-макроволну');
  pass('SIG-OTK-04: R05 vs R14 funnel-to-MTF bridge banner verified');
}

// ---------- TEST 137 (SIG-OTK-05): mergeHistoryRecordsV19_ collapses SFPUSDT impulse duplicates keeping earliest ----------
{
  const sfpDup = ctx.mergeHistoryRecordsV19_([
    { tsStr: '2026-12-27 11:30', dir: 'LONG', sym: 'SFPUSDT', price: 0.1576, poiLabel: 'Fib 55% (Discount)', retracePct: 55, impBoundsStr: '0.14560 → 0.17200', invStr: '0.14560 (7.61%)', eff: 0.38, volStr: '$321K' },
    { tsStr: '2026-12-27 04:06', dir: 'LONG', sym: 'SFPUSDT', price: 0.1594, poiLabel: '4H FVG', retracePct: 48, impBoundsStr: '0.14560 → 0.17200', invStr: '0.14560 (8.66%)', eff: 0.38, volStr: '$317K' }
  ], []);
  assert.strictEqual(sfpDup.length, 1, 'SIG-OTK-05: дубликат SFPUSDT на одном импульсе обязан схлопнуться в 1 запись');
  assert.strictEqual(sfpDup[0].tsStr, '2026-12-27 04:06', 'SIG-OTK-05: обязана сохраниться самая ранняя запись (04:06)');
  assert.strictEqual(sfpDup[0].price, 0.1594, 'SIG-OTK-05: цена самой ранней записи (0.1594) должна сохраниться');
  const sfpDistinct = ctx.mergeHistoryRecordsV19_(sfpDup, [
    { tsStr: '2026-12-28 08:00', dir: 'LONG', sym: 'SFPUSDT', price: 0.1610, poiLabel: 'Fib 52%', retracePct: 52, impBoundsStr: '0.14800 → 0.17500', invStr: '0.14800 (8.07%)', eff: 0.41, volStr: '$450K' }
  ]);
  assert.strictEqual(sfpDistinct.length, 2, 'SIG-OTK-05: новый импульс 0.14800 → 0.17500 обязан добавиться отдельной 2-й строкой');
  pass('SIG-OTK-05: SFPUSDT same-impulse historical dedup (keeps earliest) & distinct-impulse preservation verified');
}

// ---------- TEST 138 (SIG-OTK-06): Fixed 2-decimal distInvPct formatting (no 4.6% / 12.4% / 10.2% drift) ----------
{
  const poiTabSrc = code.slice(code.indexOf('function renderPoiTabV19_'), code.indexOf('function renderPoiTabV19_') + 1600);
  assert(poiTabSrc.includes('Number(x.distInvPct || 0).toFixed(2)'), 'SIG-OTK-06: renderPoiTabV19_ обязан форматировать distInvPct через .toFixed(2)');
  const manualSrc = code.slice(code.indexOf('function buildManualCardDataV19_'), code.indexOf('function renderManualCardV19_'));
  assert(manualSrc.includes('Number(a.distInvPct).toFixed(2)'), 'SIG-OTK-06: buildManualCardDataV19_ обязан форматировать distInvPct через .toFixed(2)');
  [4.6, 12.4, 10.2, 7.61].forEach(v => {
    const s = Number(v).toFixed(2) + '%';
    assert(/^\d+\.\d{2}%$/.test(s), 'SIG-OTK-06: формат должен быть XX.XX%, получено: ' + s);
  });
  pass('SIG-OTK-06: Fixed 2-decimal distInvPct formatting across funnel & manual card verified');
}

// ---------- TEST 139 (SIG-OTK-07): Non-bug guard — FOGOUSDT deep retrace 98.75%/99.75% vs HL 0.0012080 invalidation ----------
{
  const fogoState = {
    st: 'ACTIVE', dir: 'LONG', impLow: 0.0012080, impHigh: 0.0016090, invLvl: 0.0012080,
    eff: 0.40, chain: 'H→L→H→L:0.0012080→H:0.0016090', atr: 0.00008, ob: null, fvgs: [], structurePath: 'PATH_B'
  };
  const at9875 = ctx.evaluateLivePoiFromStateV19_(fogoState, 0.001213, cfg);
  assert(at9875.status !== 'BROKEN', 'SIG-OTK-07: при 0.001213 (98.75% > HL) структура не должна быть BROKEN, получено: ' + at9875.status);
  assert(at9875.status !== 'IN_POI', 'SIG-OTK-07: при 98.75% > 92% пара обязана выйти из зоны POI');
  const at9975 = ctx.evaluateLivePoiFromStateV19_(fogoState, 0.001209, cfg);
  assert(at9975.status !== 'BROKEN', 'SIG-OTK-07: при 0.001209 (99.75% > HL) структура ещё не сломана');
  const atBroken = ctx.evaluateLivePoiFromStateV19_(fogoState, 0.0012079, cfg);
  assert.strictEqual(atBroken.status, 'BROKEN', 'SIG-OTK-07: пробой ниже HL 0.0012080 обязан мгновенно давать BROKEN');
  pass('SIG-OTK-07: FOGOUSDT 98.75%/99.75% POI exit without false invalidation & instant <HL BROKEN verified');
}

// ---------- TEST 140 (SIG-OTK-08): Static invariant & live-cache fvgLo/fvgHi parity gate ----------
{
  const smcSrc = code.slice(code.indexOf('function analyzeSmcTfV19_'), code.indexOf('function computeCounterTrendRoomV19_'));
  const recSrc = code.slice(code.indexOf('function recomputeMtfForLivePriceV19_'), code.indexOf('function buildManualCardDataV19_'));
  assert(smcSrc.includes('fvgLo:') && smcSrc.includes('fvgHi:'), 'SIG-OTK-08: analyzeSmcTfV19_ обязан возвращать fvgLo/fvgHi');
  assert(recSrc.includes('rc.fvgLo') && recSrc.includes('rc.fvgHi'), 'SIG-OTK-08: recomputeMtfForLivePriceV19_ обязан обновлять rc.fvgLo/rc.fvgHi');
  assert.strictEqual(vm.runInContext('KEEP_TABS_V19.length', ctx), 7, 'SIG-OTK-08: ровно 7 вкладок KEEP_TABS_V19');
  assert.strictEqual(vm.runInContext('HISTORY_COLS_V19', ctx), 12, 'SIG-OTK-08: ровно 12 колонок A:L');
  pass('SIG-OTK-08: Static invariant & analyzeSmcTfV19_ === recomputeMtfForLivePriceV19_ fvgLo/fvgHi parity verified');
}

// ---------- TEST 141 (AUDIT-P1-1): Extended impulse dedup by base before → ----------
{
  const rec1 = {
    tsStr: '2026-04-20 08:00', dir: 'LONG', sym: 'SFPUSDT', mkt: 'Крипто',
    price: 0.158, poiLabel: 'Fib 53%', retracePct: 53,
    impBoundsStr: '0.14560 → 0.17200', invStr: '0.14560 (-7.85%)', invPrefix: '0.14560', eff: 0.45, volStr: '$12M'
  };
  const recExt = Object.assign({}, rec1, {
    tsStr: '2026-04-20 12:30', impBoundsStr: '0.1456 → 0.17900'
  });
  const recOtherWave = Object.assign({}, rec1, {
    tsStr: '2026-04-21 04:00', impBoundsStr: '0.14800 → 0.17500', invStr: '0.14800 (-6.10%)', invPrefix: '0.14800'
  });
  const merged = ctx.mergeHistoryRecordsV19_([rec1], [recExt, recOtherWave], 'UTC');
  assert.strictEqual(merged.length, 2, 'Продление импульса с тем же основанием 0.14560/0.1456 должно схлопываться в 1 запись, а новая волна 0.14800 сохраняться');
  const wave1 = merged.find(r => r.invPrefix === '0.14560');
  assert.strictEqual(wave1.tsStr, '2026-04-20 08:00', 'При дедупликации продлённого импульса должно сохраняться самое раннее время');
  pass('AUDIT-P1-1: Extended impulse dedup by base before → & earliest timestamp preservation verified');
}

// ---------- TEST 142 (AUDIT-P1-2): Pending history buffer merged into readActivePoiSeenMapV19_ ----------
{
  const pending = [{
    tsStr: '2026-04-20 09:15', dir: 'LONG', sym: 'ARBUSDT',
    invPrefix: '0.41200', invStr: '0.41200 (-4.20%)'
  }];
  const seen = ctx.readActivePoiSeenMapV19_(null, [], pending);
  assert(seen['LONG|ARBUSDT'], 'readActivePoiSeenMapV19_ обязан учитывать отложенные записи из pendingHistoryRecs');
  assert.strictEqual(seen['LONG|ARBUSDT'].firstSeenStr, '2026-04-20 09:15', 'firstSeenStr обязан подтягиваться из pendingHistoryRecs');
  const fnSrc = code.slice(code.indexOf('function readActivePoiSeenMapV19_'), code.indexOf('function assignFirstSeenAndCollectHistoryV19_'));
  assert(fnSrc.includes('PENDING_HISTORY_RECS_V19'), 'readActivePoiSeenMapV19_ обязан подгружать PENDING_HISTORY_RECS_V19 в GAS');
  const appSrc = code.slice(code.indexOf('function appendAndRenderHistoryV19_'), code.indexOf('function appendAndRenderHistoryV19_') + 1400);
  assert(appSrc.includes('savePendingHistoryV19_(props, PENDING_KEY, combinedNew)'), 'appendAndRenderHistoryV19_ при deferRender обязан использовать чанковый savePendingHistoryV19_');
  pass('AUDIT-P1-2: Pending history buffer merged into readActivePoiSeenMapV19_ & chunked deferRender verified');
}

// ---------- TEST 143 (AUDIT-P1-3): setupAndRunV195 installs triggers before scan & guards manual check ----------
{
  const setupSrc = code.slice(code.indexOf('function setupAndRunV195()'), code.indexOf('function scan4hPoiMenuV195()'));
  const idxTrig = setupSrc.indexOf("newTrigger('tickScan4hPoi30mV195')");
  const idxScan = setupSrc.indexOf('run4hPoiScanV19_(ss, true, true, true)');
  assert(idxTrig > 0 && idxScan > 0 && idxTrig < idxScan, 'setupAndRunV195 обязан создавать триггеры ДО run4hPoiScanV19_');
  assert(setupSrc.includes('300000') && setupSrc.includes('checkManualEntriesMenuV195'), 'setupAndRunV195 обязан проверять бюджет 300000 мс перед checkManualEntriesMenuV195');
  pass('AUDIT-P1-3: setupAndRunV195 pre-scan trigger setup & 300s manual check guard verified');
}

// ---------- TEST 144 (AUDIT-P1-4 & P1-5): fetchExternalVolsV19_ fallback 40s budget & conditional TTL ----------
{
  const volSrc = code.slice(code.indexOf('function fetchExternalVolsV19_'), code.indexOf('function computeListingDiffV19_'));
  assert(volSrc.includes('fbStart') && volSrc.includes('40000'), 'fetchExternalVolsV19_ обязан ограничивать fallback-цикл бюджетом 40000 мс');
  assert(volSrc.includes('okCount >= 5') && volSrc.includes('3300') && volSrc.includes('300'), 'fetchExternalVolsV19_ обязан кэшировать на 3300с только при okCount >= 5, иначе 300с');
  pass('AUDIT-P1-4/P1-5: fetchExternalVolsV19_ 40s fallback budget & conditional TTL verified');
}

// ---------- TEST 145 (AUDIT-P2-1): parseClosedBarsV19_ normalizes epoch seconds to ms & drops unclosed bar ----------
{
  const tfMs = 240 * 60000;
  const nowMs = Math.floor(Date.now() / tfMs) * tfMs + 600000; // +10 мин внутри текущей 4H свечи
  const curOpenSec = Math.floor((Math.floor(nowMs / tfMs) * tfMs) / 1000);
  const prevOpenSec = curOpenSec - 14400;
  const payload = JSON.stringify({
    code: 0,
    data: [
      { time: prevOpenSec, open: 100, high: 110, low: 95, close: 105 },
      { time: curOpenSec, open: 105, high: 112, low: 104, close: 111 }
    ]
  });
  const bars = ctx.parseClosedBarsV19_(payload, 240, nowMs);
  assert.strictEqual(bars.length, 1, 'Незакрытая свеча в секундах обязана отбрасываться после нормализации в мс');
  assert.strictEqual(bars[0].ts, prevOpenSec * 1000, 'ts закрытой свечи обязан нормализоваться в миллисекунды');
  pass('AUDIT-P2-1: parseClosedBarsV19_ epoch-seconds normalization & unclosed bar drop verified');
}

// ---------- TEST 146 (AUDIT-P2-2): 4H structure cache key includes VERSION_V19 ----------
{
  const scanSrc = code.slice(code.indexOf('function run4hPoiScanV19_'), code.indexOf('function buildPoiEmailPayloadV19_'));
  assert(scanSrc.includes("'STR4H_V199U_' + VERSION_V19 + '_'"), 'Ключ кэша STR4H_V199U_ обязан включать VERSION_V19');
  pass('AUDIT-P2-2: 4H structure cache key version binding verified');
}

// ---------- TEST 147 (AUDIT-P2-3): MTF retP > 100 label & flag-based R05/R14 bridge ----------
{
  const brokenRow = ctx.formatMtfRowHumanV19_({
    tf: '4h', label: '4H', dir: 'LONG', isRange: false,
    strongLvl: 100, weakLvl: 120, retracePct: 105, fibMin: 50, fibMax: 88, inPoi: false
  }, 2);
  assert(brokenRow.vals[2].includes('слом пробит'), 'При retP > 100 должно выводиться «слом пробит», получено: ' + brokenRow.vals[2]);
  const deepRow = ctx.formatMtfRowHumanV19_({
    tf: '4h', label: '4H', dir: 'LONG', isRange: false,
    strongLvl: 100, weakLvl: 120, retracePct: 95, fibMin: 50, fibMax: 88, inPoi: false
  }, 2);
  assert(deepRow.vals[2].includes('глубокий откат'), 'При 88 < retP <= 100 должно сохраняться «глубокий откат»');
  const manStart = code.indexOf('function renderManualCardV19_');
  const manSrc = code.slice(manStart, manStart + 8000);
  assert(manSrc.includes("mtf.masterCode !== 'RANGE_1D'") && !manSrc.includes("indexOf('вне зоны отката')"), 'renderManualCardV19_ обязан проверять флаг mtf.masterCode !== RANGE_1D вместо подстроки');
  pass('AUDIT-P2-3: MTF retP > 100 «слом пробит» label & flag-based R05/R14 bridge verified');
}

// ---------- TEST 148 (AUDIT-P2-4): Safe breakApart fallback in renderPoiTabV19_ & renderHistoryTabV19_ ----------
{
  const poiStart = code.indexOf('function renderPoiTabV19_');
  const poiSrc = code.slice(poiStart, poiStart + 4000);
  assert(poiSrc.includes('getMergedRanges()'), 'renderPoiTabV19_ обязан иметь безопасный catch с getMergedRanges()');
  const histSrc = code.slice(code.indexOf('function renderHistoryTabV19_'), code.indexOf('function appendAndRenderHistoryV19_'));
  assert(histSrc.includes('sh.getRange(5, 1, lastR - 4, sh.getMaxColumns()).breakApart().clear()'), 'renderHistoryTabV19_ обязан очищать строки 5..lastR в catch при ошибке deleteRows');
  pass('AUDIT-P2-4: Safe breakApart fallbacks in renderPoiTabV19_ & renderHistoryTabV19_ verified');
}

// ---------- TEST 149 (AUDIT-P2-5): buildPoiEmailPayloadV19_ formats distInvPct to 2 decimals ----------
{
  const mail = ctx.buildPoiEmailPayloadV19_([{
    dir: 'LONG', sym: 'BTCUSDT', price: 95000, poiLabel: 'Fib 62%',
    invLvl: 93575, distInvPct: 1.5, eff: 0.52, totalVol24: 500000000
  }], '2026-04-20 10:00', 'BTC: LONG', 'https://docs.google.com');
  assert(mail && mail.body.includes('(1.50%)'), 'Email обязан форматировать distInvPct с 2 знаками (1.50%), получено: ' + (mail && mail.body));
  pass('AUDIT-P2-5: buildPoiEmailPayloadV19_ 2-decimal distInvPct formatting verified');
}

// ---------- TEST 150 (AUDIT-P2-6): Sidebar.html syncToSheet 60s safety unlock timer ----------
{
  const sbPath = path.join(__dirname, '..', 'apps_script', 'Sidebar.html');
  const sbCode = fs.readFileSync(sbPath, 'utf8');
  const syncSrc = sbCode.slice(sbCode.indexOf('function syncToSheet('), sbCode.indexOf('function flushBucketQueue('));
  assert(syncSrc.includes('const syncTimer = setTimeout(') && syncSrc.includes('60000'), 'Sidebar.html syncToSheet обязан иметь 60с защитный таймер разблокировки');
  assert((syncSrc.match(/clearTimeout\(syncTimer\)/g) || []).length >= 2, 'syncTimer обязан очищаться и в withSuccessHandler, и в withFailureHandler');
  assert((syncSrc.match(/if \(reqSeq !== state\.syncReqSeq\) return;/g) || []).length >= 2, 'syncToSheet обязан игнорировать запоздалые ответы после таймаута (reqSeq !== state.syncReqSeq)');
  pass('AUDIT-P2-6: Sidebar.html syncToSheet 60s safety unlock timer & stale-callback guard verified');
}

// ---------- TEST 151 (CE-P1-1): cachePutChunkedV19_ preserves UTF-16 surrogate pairs (emojis) across 30000 boundary ----------
{
  const store151 = {};
  const origCS = ctx.CacheService;
  ctx.CacheService = {
    getScriptCache: () => ({
      get: (k) => (k in store151 ? store151[k] : null),
      getAll: (keys) => { const r = {}; keys.forEach(k => { if (k in store151) r[k] = store151[k]; }); return r; },
      putAll: (map) => { Object.assign(store151, map); },
      removeAll: (keys) => { keys.forEach(k => delete store151[k]); }
    })
  };
  try {
    // JSON.stringify({s: ...}) has 6 prefix chars {"s":" -> index 29999 is position 29993 in s
    const payload = { s: 'a'.repeat(29993) + '🟢🔴🔥' + 'b'.repeat(20) };
    ctx.cachePutChunkedV19_('EMO_', payload, 300);
    const c0 = store151['EMO_0'];
    const lastUnit = c0.charCodeAt(c0.length - 1);
    assert(!(lastUnit >= 0xD800 && lastUnit <= 0xDBFF), 'CE-P1-1: чанк не должен заканчиваться непарным high surrogate');
    const restored = ctx.cacheGetChunkedV19_('EMO_');
    assert.strictEqual(restored.s, payload.s, 'CE-P1-1: эмодзи на границе 30000 обязаны восстанавливаться без порчи');
  } finally {
    ctx.CacheService = origCS;
  }
  pass('CE-P1-1: cachePutChunkedV19_ UTF-16 surrogate pair boundary safety verified');
}

// ---------- TEST 152 (CE-P1-2): evaluateLivePoiFromStateV19_ validates invLvl > 0 before BROKEN / distInvPct ----------
{
  for (const badInv of [0, null, undefined, NaN, -5]) {
    const stShort = { st: 'ACTIVE', dir: 'SHORT', invLvl: badInv, impLow: 100, impHigh: 120, eff: 0.45, atr: 2, chain: 'H->L' };
    const ev = ctx.evaluateLivePoiFromStateV19_(stShort, 110, cfg);
    assert.strictEqual(ev.status, 'NO_DATA', 'CE-P1-2: невалидный invLvl=' + badInv + ' обязан давать NO_DATA, получено: ' + JSON.stringify(ev));
    const stWait = { st: 'WAIT_BOS', dir: 'SHORT', invLvl: badInv, eff: 0.45, chain: 'H->L', sw4t: 'H' };
    const evW = ctx.evaluateLivePoiFromStateV19_(stWait, 110, cfg);
    assert.strictEqual(evW.status, 'NO_DATA', 'CE-P1-2: WAIT_BOS с невалидным invLvl=' + badInv + ' обязан давать NO_DATA');
  }
  pass('CE-P1-2: evaluateLivePoiFromStateV19_ invalid invLvl guard verified');
}

// ---------- TEST 153 (CE-P1-3): resolveD1BiasForPriceV19_ breakout/NONE consistency & isCounterTrend1dV19_ dir4h guard ----------
{
  const boxNone = { rangeCondMet: true, boxLo: 100, boxHi: 120, atr: 5, biasDir: 'NONE', dir: 'RANGE', isRange: true };
  const outNone = ctx.resolveD1BiasForPriceV19_(boxNone, 130);
  assert.strictEqual(outNone.isRange, false);
  assert.strictEqual(outNone.dir, 'NONE', 'CE-P1-3: выход из бокса при biasDir=NONE не должен оставлять dir=RANGE');
  const boxShort = { rangeCondMet: true, boxLo: 100, boxHi: 120, atr: 5, biasDir: 'SHORT', dir: 'RANGE', isRange: true };
  const breakUp = ctx.resolveD1BiasForPriceV19_(boxShort, 130);
  assert.strictEqual(breakUp.dir, 'NONE', 'CE-P1-3: пробой 1D бокса ВВЕРХ при старом biasDir=SHORT не должен блокировать 4H LONG');
  assert.strictEqual(ctx.isCounterTrend1dV19_('LONG', breakUp), false);
  const breakDown = ctx.resolveD1BiasForPriceV19_(boxShort, 90);
  assert.strictEqual(breakDown.dir, 'SHORT', 'CE-P1-3: пробой 1D бокса ВНИЗ по тренду SHORT сохраняет SHORT');
  assert.strictEqual(ctx.isCounterTrend1dV19_('INVALID', breakDown), false, 'CE-P1-3: невалидный dir4h обязан возвращать false');
  pass('CE-P1-3: resolveD1BiasForPriceV19_ breakout/NONE consistency & isCounterTrend1dV19_ guard verified');
}

// ---------- TEST 154 (CE-P1-4 + CE-P2-3): Email in-batch dedup, lazy quota, null owner & sorted listing rawSig ----------
{
  const origMail = ctx.MailApp, origSess = ctx.Session, origPS = ctx.PropertiesService, origUtil = ctx.Utilities;
  const props154 = {};
  let quotaCalls = 0;
  const sentEmails = [];
  ctx.Session = { getEffectiveUser: () => ({ getEmail: () => '' }) };
  ctx.MailApp = {
    getRemainingDailyQuota: () => { quotaCalls++; return 50; },
    sendEmail: (obj) => { sentEmails.push(obj); }
  };
  ctx.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (k in props154 ? props154[k] : null),
      setProperty: (k, v) => { props154[k] = String(v); },
      getProperties: () => Object.assign({}, props154),
      deleteProperty: (k) => { delete props154[k]; }
    })
  };
  ctx.Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest: (alg, str) => Array.from(Buffer.from(String(str), 'utf8')).slice(0, 16)
  };
  try {
    const fakeSsNoOwner = { getOwner: () => null, getUrl: () => 'https://docs.google.com/test' };
    const item = { dir: 'LONG', sym: 'ETHUSDT', price: 3000, poiLabel: 'Fib 62%', invLvl: 2800, distInvPct: 6.67, eff: 0.5, totalVol24: 1e8 };
    // Shared Drive (getOwner=null) без custom email не падает и не дёргает quota
    ctx.notifyNewPoiEmailV19_(fakeSsNoOwner, { emailTo: '' }, [item], [], '2026-12-28 10:00', 'BTC: LONG');
    assert.strictEqual(quotaCalls, 0, 'CE-P2-3: при отсутствии recipient не должен вызываться getRemainingDailyQuota');
    // В одном батче 2 дубля одного ключа -> в письме только 1 упоминание ETHUSDT
    ctx.notifyNewPoiEmailV19_(fakeSsNoOwner, { emailTo: 'a@b.com' }, [item, item], [], '2026-12-28 10:00', 'BTC: LONG');
    assert.strictEqual(sentEmails.length, 1);
    assert.strictEqual((sentEmails[0].body.match(/Fib 62%/g) || []).length, 1, 'CE-P1-4: дубликат внутри одного батча обязан отсекаться');
    // Повторный вызов без новых пар не дёргает getRemainingDailyQuota
    const qBefore = quotaCalls;
    ctx.notifyNewPoiEmailV19_(fakeSsNoOwner, { emailTo: 'a@b.com' }, [item], [], '2026-12-28 10:30', 'BTC: LONG');
    assert.strictEqual(quotaCalls, qBefore, 'CE-P2-3: при пустом fresh getRemainingDailyQuota не вызывается');
    // Listing email: разный порядок listed/delisted даёт один и тот же sig -> 1 письмо, не 2
    ctx.notifyListingDelistingEmailV19_(fakeSsNoOwner, { emailTo: 'a@b.com' }, { changed: true, listed: ['B_USDT', 'A_USDT'], delisted: ['D_USDT', 'C_USDT'] }, '2026-12-28 10:00');
    ctx.notifyListingDelistingEmailV19_(fakeSsNoOwner, { emailTo: 'a@b.com' }, { changed: true, listed: ['A_USDT', 'B_USDT'], delisted: ['C_USDT', 'D_USDT'] }, '2026-12-28 10:30');
    assert.strictEqual(sentEmails.length, 2, 'CE-P2-3: перестановка порядка тикеров не должна отправлять дубль письма листинга');
  } finally {
    ctx.MailApp = origMail; ctx.Session = origSess; ctx.PropertiesService = origPS; ctx.Utilities = origUtil;
  }
  pass('CE-P1-4+CE-P2-3: Email in-batch dedup, lazy quota, Shared Drive owner guard & sorted listing sig verified');
}

// ---------- TEST 155 (CE-P2-1): Mass-delisting circuit breaker, error badge & post-filter loadFallbackOpenSetV19_ ----------
{
  const origPS = ctx.PropertiesService, origCS = ctx.CacheService;
  const prev250 = Array.from({ length: 250 }, (_, i) => 'SYM' + i + 'USDT');
  const props155 = { OPEN_USDT_V19_N: '1', OPEN_USDT_V19_0: prev250.join(',') };
  ctx.CacheService = { getScriptCache: () => ({ get: () => null, getAll: () => ({}) }) };
  ctx.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (k in props155 ? props155[k] : null),
      setProperty: (k, v) => { props155[k] = String(v); },
      setProperties: (m) => { Object.assign(props155, m); },
      deleteProperty: (k) => { delete props155[k]; }
    })
  };
  try {
    // Неполный ответ API (120 из 250 = 52% делистинг) -> circuit breaker сохраняет снимок
    const partial120 = prev250.slice(0, 120);
    const resCb = ctx.syncListingDelistingV19_(partial120, '2026-12-28 10:00');
    assert.strictEqual(resCb.changed, false, 'CE-P2-1: массовый делистинг >=40% обязан блокироваться');
    assert(resCb.badge.includes('аномальный ответ API'), 'CE-P2-1: ожидался бейдж аномального ответа API: ' + resCb.badge);
    assert.strictEqual(props155.OPEN_USDT_V19_0.split(',').length, 250, 'CE-P2-1: старый снимок обязан сохраниться');
    // loadFallbackOpenSetV19_ считает после фильтра isUsdtFuturesSymV19_
    props155.OPEN_USDT_V19_0 = Array.from({ length: 120 }, (_, i) => 'BAD' + i + 'USDC').join(',');
    assert.strictEqual(ctx.loadFallbackOpenSetV19_(), null, 'CE-P2-1: 120 не-USDT пар не должны проходить порог >= 100');
    // Ошибка PropertiesService -> бейдж ошибки, а не OK
    ctx.PropertiesService = { getScriptProperties: () => { throw new Error('prop err'); } };
    const resErr = ctx.syncListingDelistingV19_(prev250, '2026-12-28 10:00');
    assert(resErr.badge.includes('ошибка'), 'CE-P2-1: catch в syncListingDelistingV19_ не должен возвращать OK: ' + resErr.badge);
  } finally {
    ctx.PropertiesService = origPS; ctx.CacheService = origCS;
  }
  pass('CE-P2-1: Mass-delisting circuit breaker, honest error badge & post-filter fallback openSet verified');
}

// ---------- TEST 156 (CE-P2-4 + CE-P2-5): readSettingsV19_ locale comma/spaces/whitespace email & stripMultBaseV19_ trim ----------
{
  assert.strictEqual(ctx.stripMultBaseV19_(' 1000pepe '), 'PEPE', 'CE-P2-5: stripMultBaseV19_ обязан делать trim');
  const locSheet = {
    getRange: (r) => {
      if (r === 'A1') return { getValue: () => '⚙️ НАСТРОЙКИ (v19.9)' };
      if (r === 'B4:B12') return { getValues: () => [['6'], ['1 000 000'], ['0,42'], ['52,5'], ['86,5'], ['0'], ['   '], [''], ['500 000']] };
      return { getValue: () => '' };
    }
  };
  const origCS = ctx.CacheService;
  ctx.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  try {
    const c = ctx.readSettingsV19_({ getSheetByName: () => locSheet });
    assert.strictEqual(c.swingLen, 6);
    assert.strictEqual(c.minVol24, 1000000, 'CE-P2-4: пробелы-разделители тысяч обязаны парситься');
    assert.strictEqual(c.minEff, 0.42, 'CE-P2-4: запятая в 0,42 обязана парситься');
    assert.strictEqual(c.poiFibMin, 52.5);
    assert.strictEqual(c.poiFibMax, 86.5);
    assert.strictEqual(c.emailEnabled, true, 'CE-P2-4: пробелы в emailEnabled должны трактоваться как дефолт true');
    assert.strictEqual(c.minBitunixVol24, 500000);
  } finally {
    ctx.CacheService = origCS;
  }
  pass('CE-P2-4+CE-P2-5: readSettingsV19_ locale numbers/whitespace & stripMultBaseV19_ trim verified');
}

// ---------- TEST 157 (CE-P2-2): savePendingHistoryV19_ atomic write-before-delete preserves old chunks on write failure ----------
{
  const store157 = {
    PENDING_HISTORY_RECS_V19: JSON.stringify([{ sym: 'OLD1USDT' }]),
    PENDING_HISTORY_RECS_V19__1: JSON.stringify([{ sym: 'OLD2USDT' }])
  };
  let failWrite = true;
  const fakeProps = {
    getProperty: (k) => (k in store157 ? store157[k] : null),
    setProperty: (k, v) => { if (failWrite) throw new Error('quota'); store157[k] = String(v); },
    deleteProperty: (k) => { delete store157[k]; }
  };
  const okFail = ctx.savePendingHistoryV19_(fakeProps, 'PENDING_HISTORY_RECS_V19', [{ sym: 'NEWUSDT' }]);
  assert.strictEqual(okFail, false);
  assert(store157.PENDING_HISTORY_RECS_V19 && store157.PENDING_HISTORY_RECS_V19__1, 'CE-P2-2: при сбое записи старые pending-чанки не должны удаляться');
  failWrite = false;
  const okSucc = ctx.savePendingHistoryV19_(fakeProps, 'PENDING_HISTORY_RECS_V19', [{ sym: 'NEWUSDT' }]);
  assert.strictEqual(okSucc, true);
  assert.strictEqual(store157.PENDING_HISTORY_RECS_V19__1, undefined, 'CE-P2-2: после успешной записи меньшего числа чанков хвостовой ключ должен удаляться');
  pass('CE-P2-2: savePendingHistoryV19_ atomic write-before-delete & stale tail cleanup verified');
}

// ---------- TEST 158 (CE-P1-5 + CE-P2-5/6): refreshLiveMarketMenuV195 fail-closed, onEditV195 toast, null-bar guards & ARCHITECTURE.md v19.9 ----------
{
  // refreshLiveMarketMenuV195 fail-closed on empty tickers
  const liveMenuSrc = code.slice(code.indexOf('function refreshLiveMarketMenuV195'), code.indexOf('function resetSettingsMenuV195'));
  assert(liveMenuSrc.includes('!bx.tickers.length'), 'CE-P1-5: refreshLiveMarketMenuV195 обязан защищаться от пустого /tickers');
  // onEditV195 lock-busy toast
  const onEditSrc = code.slice(code.indexOf('function onEditV195'), code.indexOf('function toggleWatchlistListV19_'));
  assert(onEditSrc.includes('Сканер сейчас занят'), 'CE-P2-4: onEditV195 обязан уведомлять пользователя при занятом lock');
  // extractUtcDayRefFromBarsV19_ ignores null/string ts & analyzeLiquidityTfV19_ handles null last bar
  const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
  const refNullTs = ctx.extractUtcDayRefFromBarsV19_([{ ts: nowMs - 86400000, o: 100, c: 105 }, { ts: null, o: 1, c: 1 }], nowMs);
  assert.strictEqual(refNullTs, 105, 'CE-P2-5: b.ts=null не должен прерывать цикл в extractUtcDayRefFromBarsV19_');
  const badLiq = Array.from({ length: 12 }, (_, i) => (i === 11 ? null : { ts: nowMs + i * 14400000, o: 100, h: 102, l: 98, c: 101 }));
  assert.strictEqual(ctx.analyzeLiquidityTfV19_(badLiq, NaN, { tf: '4h' }).ok, false, 'CE-P2-5: null в bars[n-1] не должен бросать TypeError');
  // ARCHITECTURE.md v19.9 sync
  const archMd = fs.readFileSync(path.join(__dirname, '..', 'docs', 'architecture', 'ARCHITECTURE.md'), 'utf8');
  assert(archMd.includes('(v19.9)') && archMd.includes('ZL_CONFIG_V199') && archMd.includes('backtest_*.js'), 'CE-P2-6: ARCHITECTURE.md обязан быть синхронизирован с v19.9');
  pass('CE-P1-5+CE-P2-5/6: refreshLiveMarket fail-closed, onEdit toast, null-bar guards & ARCHITECTURE.md v19.9 verified');
}

assert.strictEqual(passed, TOTAL, 'Не все тесты выполнены!');
console.log(`ALL ${TOTAL} TESTS PASSED!`);
