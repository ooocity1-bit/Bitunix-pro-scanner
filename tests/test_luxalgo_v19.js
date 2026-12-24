/**
 * Автоматические юнит-тесты ядра Bitunix 4H LuxAlgo Structure + POI (v19.2+)
 * Запуск: node tests/test_luxalgo_v19.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const codePath = path.join(__dirname, '..', 'apps_script', 'Код.js');
const code = fs.readFileSync(codePath, 'utf8');

// 1. Статические инварианты (защита от регрессий)
assert(!code.includes('V191'), 'Обнаружены устаревшие ссылки на V191!');
const baLines = code.split('\n').filter(l => l.includes('breakApart'));
for (const line of baLines) {
  assert(line.includes('getMaxColumns()'), 'Запрещён частичный breakApart без getMaxColumns(): ' + line);
}
assert(code.includes('safeClearSheetV19_'), 'Отсутствует безопасная очистка листа safeClearSheetV19_!');

const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);

const cfg = { swingLen: 5, minEff: 0.25, poiFibMin: 38, poiFibMax: 88 };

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

// Тест 1: Чистая 4H LONG структура (5 свингов) + цена в зоне POI
{
  const bars = buildBarsFromPivots([100, 120, 110, 140, 125, 170, 152], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 145, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Ожидался IN_POI для чистого LONG, получено: ' + JSON.stringify(res));
  assert.strictEqual(res.dir, 'LONG');
  assert(res.eff >= 0.25, 'Eff должен быть >= 0.25');
  console.log('PASS [1/4] Clean LONG in POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 2: Чистая 4H SHORT структура (5 свингов) + цена в зоне POI
{
  const bars = buildBarsFromPivots([200, 180, 190, 160, 175, 130, 148], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 155, cfg);
  assert.strictEqual(res.status, 'IN_POI', 'Ожидался IN_POI для чистого SHORT, получено: ' + JSON.stringify(res));
  assert.strictEqual(res.dir, 'SHORT');
  assert(res.eff >= 0.25, 'Eff должен быть >= 0.25');
  console.log('PASS [2/4] Clean SHORT in POI:', res.poiLabel, 'Eff=' + res.eff);
}

// Тест 3: Слом защищённого HL -> BROKEN
{
  const bars = buildBarsFromPivots([100, 120, 110, 140, 125, 170, 152], 10, 0.8);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 120, cfg);
  assert.strictEqual(res.status, 'BROKEN', 'Ожидался BROKEN при пробое HL, получено: ' + JSON.stringify(res));
  console.log('PASS [3/4] Broken HL rejected:', res.reason);
}

// Тест 4: Запил / боковик -> CHOP (отсеивается)
{
  const bars = buildBarsFromPivots([100, 110, 101, 109, 102, 108, 101], 8, 0.6);
  const res = ctx.analyze4hLuxAlgoV19_(bars, 105, cfg);
  assert(res.status === 'CHOP' || res.status === 'NO_STRUCT', 'Запил должен отсеиваться, получено: ' + JSON.stringify(res));
  console.log('PASS [4/4] Chop/Sideways rejected:', res.status, res.reason);
}

console.log('ALL TESTS PASSED!');
