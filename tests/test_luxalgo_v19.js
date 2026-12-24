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

// 1. Статические инварианты (защита от регрессий)
assert(!code.includes('V191') && !code.includes('V192') && !code.includes('V193') && !code.includes('V194'), 'Обнаружены устаревшие ссылки на V191–V194!');
const baLines = code.split('\n').filter(l => l.includes('breakApart'));
for (const line of baLines) {
  assert(line.includes('getMaxColumns()'), 'Запрещён частичный breakApart без getMaxColumns(): ' + line);
}
assert(code.includes('safeClearSheetV19_'), 'Отсутствует безопасная очистка листа safeClearSheetV19_!');

const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);

const cfg = { swingLen: 5, minEff: 0.35, poiFibMin: 50, poiFibMax: 88 };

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
  console.log('PASS [1/7] Clean LONG in Discount POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 2: Чистая 4H SHORT структура (5 свингов, последний = L) + свежий откат в Premium (50–88%)
{
  const bars = buildBarsFromPivots([200, 175, 188, 150, 168, 115, 138], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 145, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Ожидался IN_POI для чистого SHORT, получено: ' + JSON.stringify(res));
  assert.strictEqual(res.dir, 'SHORT');
  assert(res.eff >= 0.35 && res.retracePct >= 50);
  console.log('PASS [2/7] Clean SHORT in Premium POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 3: Слом защищённого HL -> BROKEN
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 162], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 125, cfg);
  assert.strictEqual(res.status, 'BROKEN', 'Ожидался BROKEN при пробое HL, получено: ' + JSON.stringify(res));
  console.log('PASS [3/7] Broken HL rejected:', res.reason);
}

// Тест 4: Запил / боковик -> CHOP (отсеивается)
{
  const bars = buildBarsFromPivots([100, 110, 101, 109, 102, 108, 101], 8, 0.6);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 105, cfg);
  assert(res.status === 'CHOP' || res.status === 'NO_STRUCT', 'Запил должен отсеиваться, получено: ' + JSON.stringify(res));
  console.log('PASS [4/7] Chop/Sideways rejected:', res.status, res.reason);
}

// Тест 5: Двойная вершина (как LINKUSDT 8.084 -> 8.113, +0.36%) -> CHOP
{
  const bars = buildBarsFromPivots([6.7, 7.2, 6.8, 8.08, 7.47, 8.11, 7.75], 10, 0.03);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 7.77, cfg);
  assert.strictEqual(res.status, 'CHOP', 'Двойная вершина должна отсеиваться как CHOP, получено: ' + JSON.stringify(res));
  console.log('PASS [5/7] Double-top fake HH rejected:', res.reason);
}

// Тест 6: Мелкий откат 40% (ниже 50% Premium/Discount) НЕ попадает в IN_POI
{
  const bars = buildBarsFromPivots([100, 125, 112, 150, 132, 185, 168], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 164, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_POI', 'На откате < 50% должен быть STRUCT_WAIT_POI, получено: ' + JSON.stringify(res));
  console.log('PASS [6/7] Shallow <50% pullback stays WAIT_POI:', res.poiLabel);
}

// Тест 7: Регрессия CLOUSDT (SHORT с высоким Eff, но 5-й свинг уже H — отбой от POI уже прошёл) -> STRUCT_WAIT_BOS + свежий invLvl
{
  const bars = buildBarsFromPivots([0.060, 0.080, 0.045, 0.055, 0.032, 0.044, 0.039], 10, 0.0005);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 0.040, cfg);
  assert.strictEqual(res.status, 'STRUCT_WAIT_BOS', 'Отработанный отбой (sw[4]=H в SHORT) должен давать STRUCT_WAIT_BOS, получено: ' + JSON.stringify(res));
  assert(res.invLvl < 0.046, 'Инвалидация должна быть свежим LH (~0.0445), а не старым 0.055! Получено: ' + res.invLvl);
  console.log('PASS [7/9] CLOUSDT post-bounce rejected from IN_POI:', res.status, 'freshInv=' + res.invLvl.toFixed(5));
}

// Тест 8: Кэш закрытых 4H свечей + мгновенная перепроверка livePrice (сначала вне POI -> потом в POI -> потом слом)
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
  console.log('PASS [8/9] 4H cached state live re-eval:', r1.status, '->', r2.status, '->', r3.status);
}

// Тест 9: Трекер листинга и делистинга OPEN пар Bitunix
{
  const prev = ['BTCUSDT', 'ETHUSDT', 'OLD1USDT', 'SOLUSDT'];
  const curr = ['BTCUSDT', 'ETHUSDT', 'NEW1USDT', 'NEW2USDT', 'SOLUSDT'];
  const diff = ctx.computeListingDiffV19_(prev, curr);
  assert.strictEqual(diff.listed.join(','), 'NEW1USDT,NEW2USDT');
  assert.strictEqual(diff.delisted.join(','), 'OLD1USDT');
  console.log('PASS [9/10] Listing/Delisting diff:', '+' + diff.listed.join(','), '-' + diff.delisted.join(','));
}

// Тест 10: Строго USDT-фьючерсы Bitunix (USDC и Coin-M полностью исключены, DIAUSDT = Крипто)
{
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('BTCUSDT'), true);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('NVDAUSDT'), true);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('BTCUSDC'), false);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('SOXLUSDC'), false);
  assert.strictEqual(ctx.isUsdtFuturesSymV19_('ETHUSD'), false);
  assert.strictEqual(ctx.isTradfiV19_('DIAUSDT'), false, 'DIAUSDT ($0.19) — это крипто-токен, не TradFi!');
  console.log('PASS [10/10] Strict USDT-only futures filter + DIAUSDT crypto check');
}

console.log('ALL 10 TESTS PASSED!');
