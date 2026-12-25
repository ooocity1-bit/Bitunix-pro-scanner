# Этап 3A. Результаты аудита: Ядро StructPro MTF (`1W → 15m`), боковик (`RANGE`), Fake BOS, LTF Gating и `formatMtfRowHumanV19_`

**Область проверки:** `apps_script/Код.js` (строки `1181–2225`, `2498–2601`).  
**Вне области этого этапа:** `analyzeLiquidityTfV19_` и `formatLiquidityCardRowV19_` (`2227–2492`) — вынесены пользователем в отдельный **Этап 3B**.  
**Инварианты:** проверено по `docs/rules/INVARIANT_RULES.md` (R1–R16). Код проекта не изменялся.  
**Верификация:** краевые случаи проверены в Node VM (`/usr/local/bin/node`) на реальном исходнике `apps_script/Код.js`.

---

## Сводка по уровням критичности

- **`P0-Critical`:** `0` (`CLEAN` — крашей, утечки будущего в подтверждённых пивотах, торговых сигналов, нарушений R1–R16 или `NaN`/`undefined` в штатном выходе `formatMtfRowHumanV19_` нет).
- **`P1-High`:** `2` (`runStrictBosCheckV19_` не сбрасывает `lastBosIdx`/`barsSinceBos` при свежем `CHOCH` и делает `staleBosEffective` мёртвым кодом в `detectRangeRegimeV19_`; пропуск обработки `nb`/`pivL` через `i++; continue;` в `runLuxAlgoLegV19_`).
- **`P2-Medium`:** `5` (`FAKE_BOS_4H` конфликтует с `ltfStatus === 'ACTIVE_*'`, расхождение `masterBadge` vs `masterHuman` при `1D NONE && 1W LONG`, тривиальное выполнение `ageForCheck >= staleExtBars` и расхождение `boxAge`, перезапись глубокого `FVG` верхним в `analyzeSmcTfV19_`, применение текущего `ATR14` ко всей истории в `extractStrictSwingsV19_`).
- **`P3-Low`:** `5` (подпись `CHOP=` при срабатывании `ov14`, жёсткий текст `OTE 62–82%` при срабатывании OB/FVG вне OTE, fallback `rangePosPct`/`retracePct` и `biasDir` в `formatMtfRowHumanV19_`, проверка truthiness в `subRangeStr`, приоритет цвета при совпадении `✅` и `⚠️` в `r.role`).

---

## Что проверено и признано `CLEAN`

- **Отсутствие lookahead на подтверждении свингов:** `extractStrictSwingsV19_:1438` ограничен `i < bars.length - right`, `findAlternatingPivotsV19_:1184` — `i < bars.length - size`, `runStrictBosCheckV19_:1519` активирует пивот строго на `piv.i + right`.
- **Защита от деления на 0 и коротких серий:**
  - `calcChopIndexV19_:1387,1397` — проверка `bars.length < p + 2`, `!(rng > 0) || !(sumTr > 0)`.
  - `calcEfficiencyRatioV19_:1404,1411` — проверка `bars.length < p + 2`, `!(path > 0)`.
  - `calcOverlapRatioV19_:1417,1424,1426` — проверка `bars.length < p + 2`, `union > 0`, `cnt ? ... : 0.5`.
  - `analyzeSmcTfV19_:1760,1764,1787` — проверка `bars.length < 20`, `!(atr > 0)`, `impRange > 0`.
  - `detectRangeRegimeV19_:1681,1722` — проверка `boxSpan > 0` (при `boxSpan === 0` возвращается `isRange: false`, `rangePosPct: 50`).
- **Корректность `isCounterTrend1dV19_` (`2222–2225`):** при `d1Info.isRange` или `NONE` возвращает `false`, иначе строго проверяет `d1Info.dir !== dir4h`.
- **Отсутствие `NaN` / `undefined` в `formatMtfRowHumanV19_` на пустых и коротких сериях (подтверждено в VM):**
  - `formatMtfRowHumanV19_(null, 0)` → `CHECK4_FMT_NULL_OK: true`.
  - `formatMtfRowHumanV19_(analyzeSmcTfV19_([], 100, { tf: '4h' }), 2)` → `CHECK4_FMT_NODATA_OK: true`, `["4H · 4 часа","⚪ Нет тренда","—","Мало закрытых свечей","Спокойно (нет слома)","Нет активных зон","—"]`.
- **Фильтрация свежего BOS (`isFreshBos`, `1854–1859`):** корректно исключает ТФ в режиме боковика (`!rng.isRange`) и требует `sw.lastTag === 'BOS'`.
- **Консистентность `role` / `roleHuman` на `1W`, `1D`, `1H`, `15m`:** в штатном режиме `d1IsRange`, `!inHtfPoi` и `inHtfPoi` дают согласованные сообщения на обеих версиях подписей.
- **Соблюдение инвариантов `R1–R16`:** торговых сигналов, ТВХ, SL/TP и скоринга сделок в проверенном блоке нет; только структурная диагностика.

---

## Найденные проблемы (`P1 → P3`)

### [S3A-01] `P1-High` — Свежий `CHOCH` не сбрасывает `lastBosIdx` / `barsSinceBos`, из-за чего `detectRangeRegimeV19_` может ложно пометить свежий разворот как `RANGE` (и мёртвый код `barsSinceBos`)
- **Локация:** `apps_script/Код.js:1565, 1595, 1642` (`runStrictBosCheckV19_`), `apps_script/Код.js:1682–1686, 1704` (`detectRangeRegimeV19_`)
- **Причина и сценарий воспроизведения (подтверждено в VM):**
  1. В `runStrictBosCheckV19_` строки `1565` и `1595` обновляют `lastBosIdx`, `lastBosDir`, `lastBosLvl` **только** при `evType === 'BOS'`. При подтверждённом развороте `evType === 'CHOCH'` поле `lastBosIdx` остаётся указывать на старый BOS (или `-1`, тогда строка `1642` возвращает `barsSinceBos: n`).
  2. В `detectRangeRegimeV19_` строка `1686` вычисляет:
     `const staleBosEffective = (strictBos && strictBos.barsSinceBos != null) ? strictBos.barsSinceBos : barsSinceBos;`
     Так как `strictBos.barsSinceBos` — всегда число (даже `n`), вся ветка вычисления `barsSinceBos` (`1682–1685`) становится мёртвым кодом, а свежий `CHOCH` (и даже свежий `BOS` из fallback `luxSw`) полностью игнорируется при проверке `staleBosEffective >= staleBosBars` (`1704`).
  3. **VM-вывод (`CHECK1_STRICT_BOS`):** на серии из 39 баров после 16 плоских баров и резкого пробоя вниз (`CHOCH` 2 бара назад):
     `{"dir":"SHORT","lastTag":"CHOCH","barsSinceEvent":2,"lastBosDir":"SHORT","barsSinceBos":26,"n":39}`.
     При `staleBosBars = 14` (на 1D) детектор ошибочно добавляет `+2` балла («нет BOS 26б») сразу после свежего разворота.
- **Минимальный безопасный фикс:**
  1. В `runStrictBosCheckV19_` сбрасывать `lastBosIdx = i` (либо отдавать отдельное поле `barsSinceEvent`) при `evType === 'CHOCH'` — если по смыслу детектора боковика свежий разворот обнуляет застой структуры; если `lastBosIdx` нужен строго для `BOS`, то в `detectRangeRegimeV19_:1686` учитывать `Math.min(strictBos.barsSinceBos, strictBos.barsSinceEvent ?? n, barsSinceBos)`.
  2. Убрать мёртвый тернарник на `1686`, явно учитывая `sw.barsSinceEvent`.

---

### [S3A-02] `P1-High` — `i++; continue;` в ветках SFP внутри `runLuxAlgoLegV19_` пропускает обработку бара `i+1` и проверку `pivL` на баре `i`
- **Локация:** `apps_script/Код.js:1306–1311, 1332–1337` (`runLuxAlgoLegV19_`)
- **Причина и сценарий воспроизведения:**
  - В ветке `pivH` SFP (`1306–1311`), если `b.c > pivH.level` и `nb.h > b.h && nb.c <= pivH.level`, код вручную обновляет только `trailTop` (`1308`), после чего делает `i++; continue;`.
  - В результате полностью пропускаются:
    1. Проверка `pivL` на текущем баре `i` (`1330–1354`).
    2. Расчёт новых пивотов (`newLegHigh` / `newLegLow`) на баре `i + 1` (`1271–1296`).
    3. Обновление `trailBot` (`1299`) на баре `i + 1` (если `nb` одновременно сделал большой слив ниже `trailBot`, `trailBot` не обновится до следующего бара/пивота).
    4. Проверка пробоя `pivL` на баре `i + 1`.
  - Симметричная проблема в ветке `pivL` SFP (`1332–1337`) пропускает обновление `trailTop` и пивотов на баре `i + 1`.
- **Минимальный безопасный фикс:** заменить `i++; continue;` на флаг пропуска `skipBosHIdx = i + 1` (или использовать тот же подход, что в `runStrictBosCheckV19_:1557–1559`, где цикл идёт штатно без `i++`, и лишь защищается от перезаписи `BSL_SFP` на `i + 1`).

---

### [S3A-03] `P2-Medium` — Противоречие между `masterCode === 'FAKE_BOS_4H'` и `ltfStatus === 'ACTIVE_*'` в `buildBtcMtfChainV19_`
- **Локация:** `apps_script/Код.js:1950–1951, 2012–2039, 2051–2054, 2128, 2134–2138` (`buildBtcMtfChainV19_`)
- **Причина и сценарий воспроизведения (подтверждено в VM):**
  - `inHtfPoi` вычисляется как `(!d1IsRange) && Boolean(d1.inPoi || h4.inPoi)` (`1951`) без проверки `h4FakeBos`.
  - Если `1D = LONG` (вне POI), а `4H = SHORT` (контр-тренд `FAKE_BOS_4H`, но цена находится внутри `4H POI`), то `inHtfPoi` становится `true`, и LTF Gating (`2021–2038`) активирует проверку `1H/15m` в сторону `1D LONG`.
  - **VM-вывод (`CHECK5B_FAKE_BOS_LTF`):**
    `{"masterCode":"FAKE_BOS_4H","masterHuman":"⚠️ 4H откатывает против дневного тренда (LONG)","ltfStatus":"ACTIVE_CONFIRMED","ltfHuman":"✅ 1H и 15m уже подтверждают старший тренд вверх"}`.
  - На карточке в строке `14` одновременно показывается предупреждение о `FAKE BOS` (`A14`) и зелёное подтверждение `ACTIVE_CONFIRMED` (`D14`).
- **Минимальный безопасный фикс:** при `h4FakeBos === true && !d1.inPoi` переводить `ltfStatus` в `'INACTIVE_OUTSIDE_POI'` (или отдельный статус `'WAIT_H4_SYNC'`) и не засчитывать `h4.inPoi` контр-трендовой 4H-ноги как рабочую HTF POI.

---

### [S3A-04] `P2-Medium` — Расхождение `masterBadge` и `masterHuman` при `1D = NONE`, `1W = LONG/SHORT`
- **Локация:** `apps_script/Код.js:2069–2073, 2126–2133` (`buildBtcMtfChainV19_`)
- **Причина и сценарий воспроизведения (подтверждено в VM):**
  - Когда `d1.dir === 'NONE'` и `w1.dir === 'LONG'`, `htfDir` берётся из `1W` (`1950`: `'LONG'`).
  - В блоке `masterBadge` (`2069–2072`) срабатывает `else` → `masterCode = 'MIXED'`, `masterBadge = '⏳ 1D NONE / 4H SHORT — ПЕРЕХОДНАЯ ФАЗА'`.
  - В блоке `masterHuman` (`2126–2132`) последняя ветка `else if (d1.dir !== 'NONE')` пропускает `d1.dir === 'NONE'`, оставляя дефолт `'⚪ Нет чёткого тренда'`.
  - **VM-вывод (`CHECK5A_D1_NONE_W1_LONG`):**
    `{"masterCode":"MIXED","masterBadge":"⏳ 1D NONE / 4H SHORT — ПЕРЕХОДНАЯ ФАЗА","masterHuman":"⚪ Нет чёткого тренда"}`.
- **Минимальный безопасный фикс:** добавить в `2132` проверку `else if (htfDir !== 'NONE')` (например: `'⏳ 1D без тренда, 1W ' + dirWordRu(w1.dir) + ' / 4H ' + (h4.isRange ? 'боковик' : dirWordRu(h4.dir))`).

---

### [S3A-05] `P2-Medium` — Условие `ageForCheck >= staleExtBars` в `detectRangeRegimeV19_` почти всегда истинно, а возвращаемый `boxAge` не совпадает с `ageForCheck`
- **Локация:** `apps_script/Код.js:1715–1722, 1730` (`detectRangeRegimeV19_`)
- **Причина и сценарий воспроизведения (подтверждено в VM):**
  - `boxLo` и `boxHi` рассчитываются на `[startBox .. n-1]`, где `startBox = n - boxWin` при `barsSinceExt < floor(staleExtBars * 0.8)` (`1670–1672`). Следовательно, все последние `boxWin` баров гарантированно лежат внутри `[boxLo .. boxHi]`, поэтому `boxAge >= boxWin`.
  - Во всех 5 конфигурациях `buildBtcMtfChainV19_` (`1929–1933`) `boxWin >= staleExtBars` (`16>=8`, `20>=10`, `28>=18`, `28>=16`, `24>=12`). Таким образом, `ageForCheck = Math.min(boxAge, Math.max(barsSinceExt, boxWin)) >= boxWin >= staleExtBars` почти всегда `true` и не отфильтровывает свежий экстремум (достаточно набрать `rangeScore >= 3` по другим факторам: `noCleanSwings` + `ER` + `CHOP`).
  - Кроме того, строка `1730` возвращает `Math.min(boxAge, Math.max(barsSinceExt, staleExtBars))` вместо `ageForCheck`.
  - **VM-вывод (`CHECK2_RANGE_AGE`):** при `barsSinceExt: 1` (свежий экстремум 1 бар назад!) возвращается `{"barsSinceExt":1,"boxAge":10,"rangeScore":2,"isRange":false,"rangeReason":"ER=0.11, CHOP=68.1"}`.
- **Минимальный безопасный фикс:** явно требовать `barsSinceExt >= Math.floor(staleExtBars * 0.5)` (если это действительно цель фильтра «возраст коробки») и унифицировать возвращаемый `boxAge` с `ageForCheck`.

---

### [S3A-06] `P2-Medium` — Перезапись глубокого `FVG` более мелким верхним `FVG` в `analyzeSmcTfV19_`
- **Локация:** `apps_script/Код.js:1809–1827` (`analyzeSmcTfV19_`)
- **Причина и сценарий воспроизведения:**
  - Цикл `for (let k = fvgFrom; k <= fvgTo; k++)` перезаписывает единичную переменную `fvg = { lo: fLo, hi: fHi }` последним немитигированным FVG.
  - Если внутри Discount/Premium-половины импульса сформировались 2 немитигированных FVG (один глубокий ближе к OB/OTE, второй ближе к `mid = (impLow + impHigh) / 2`), в карточке `fvgStr` и в проверке `hitFvg` (`1846`) остаётся только ближайший к `mid`, а глубокий FVG теряется (тот же класс проблемы, что `S2-06`).
- **Минимальный безопасный фикс:** сохранять массив немитигированных FVG или проверять `hitFvg` по всем активным FVG, а в `fvgStr` выводить FVG, в котором находится цена (либо ближайший к зоне OTE).

---

### [S3A-07] `P2-Medium` — Ретроспективный ATR-прунинг в `extractStrictSwingsV19_`
- **Локация:** `apps_script/Код.js:1471–1491` (`extractStrictSwingsV19_`), `apps_script/Код.js:1763, 1769` (`analyzeSmcTfV19_`)
- **Причина и сценарий воспроизведения:**
  - `minProm = (minSwingAtr || 1.3) * atr` использует **текущий** `ATR14` (последние 14 свечей) для фильтрации свингов на всей 200-свечной истории.
  - После резкого всплеска волатильности (например, 3–5× от среднего) исторические свинги спокойного режима вырезаются как шум, что способно резко изменить `strictSwings.length` и `strictBos.dir` на старших ТФ (`1W`/`1D`/`4H`). При сильном сжатии волатильности, наоборот, старый шум проходит фильтр.
  - В цикле `while` стоит фиксированный `guard < 120` (`1475`), хотя для 200 баров это обычно с запасом.
- **Минимальный безопасный фикс:** на этапе 6 оценить переход на локальный ATR окна или медианный `ATR` по истории; в рамках минимального фикса — задокументировать ограничение и контролировать, не обрывается ли цикл по `guard === 120`.

---

### [S3A-08] `P3-Low` — Неточная диагностика `CHOP=` при срабатывании `ov14 >= 0.50`
- **Локация:** `apps_script/Код.js:1713` (`detectRangeRegimeV19_`)
- **Причина:** условие `if (chop14 >= 50 || chop20 >= 51 || ov14 >= 0.50)` всегда добавляет `'CHOP=' + Math.max(chop14, chop20)`, даже если сработал только `ov14`.
- **Минимальный безопасный фикс:** указывать реальный триггер (`'OV=' + ov14`, если `chop14 < 50 && chop20 < 51`).

---

### [S3A-09] `P3-Low` — Неточный текст `ЦЕНА В 4H OTE 62–82%` при срабатывании `inPoi` по `OB/FVG` вне OTE
- **Локация:** `apps_script/Код.js:1844–1847` (`analyzeSmcTfV19_`), `apps_script/Код.js:2000` (`buildBtcMtfChainV19_`)
- **Причина:** `inPoi` становится `true` и при `hitOb || hitFvg` в диапазоне `45–92%`, а строка `2000` всегда выводит `ЦЕНА В 4H OTE 62–82%`.
- **Минимальный безопасный фикс:** писать `ЦЕНА В 4H OTE 62–82%` только при `h4.inOte`, иначе `ЦЕНА В 4H OB/FVG (45–92%)`.

---

### [S3A-10] `P3-Low` — Нет fallback для `rangePosPct` / `retracePct` и `biasDir` в `formatMtfRowHumanV19_`
- **Локация:** `apps_script/Код.js:2527, 2530, 2545` (`formatMtfRowHumanV19_`)
- **Причина (частично подтверждено в VM):** `CHECK4_FMT_PARTIAL_RANGE` → `Коробка 90.000 – 110.00 · в середине (undefined%)`. На реальных объектах из `analyzeSmcTfV19_` поля всегда числовые, но для частичных/кэшированных объектов защитный fallback полезен. На `2545` при `biasDir === 'NONE'` стрелка по умолчанию становится `'↓'`.
- **Минимальный безопасный фикс:** использовать `(r.rangePosPct != null ? r.rangePosPct : 50)`, `(r.retracePct != null ? r.retracePct : 0)` и тернарник для `arrow` (`'↑'`, `'↓'`, `''`).

---

### [S3A-11] `P3-Low` — Проверка truthiness вместо `!= null` в `subRangeStr`
- **Локация:** `apps_script/Код.js:1905` (`analyzeSmcTfV19_`)
- **Причина:** `intr.strongLvl && intr.weakLvl` считает `0` ложным значением (для крипто-фьючерсов с `price > 0` безопасно).
- **Минимальный безопасный фикс:** заменить на `intr.strongLvl != null && intr.weakLvl != null`.

---

### [S3A-12] `P3-Low` — Приоритет подсветки при одновременном наличии `✅` и `⚠️` в fallback `r.role`
- **Локация:** `apps_script/Код.js:1998` (`buildBtcMtfChainV19_`), `apps_script/Код.js:2585–2591` (`formatMtfRowHumanV19_`)
- **Причина:** `h4.role` на `1998` содержит оба символа (`✅` и `⚠️`), поэтому при fallback в `formatMtfRowHumanV19_` выигрывает жёлтый фон (`#FEF3C7`), тогда как `h4.roleHuman` (`2112`) окрашивается в зелёный (`#DCFCE7`).
- **Минимальный безопасный фикс:** при наличии `r.roleHuman` поведение консистентно; при желании выровнять цвет можно передавать явный `roleTone` или проверять `⚠️` осознанно в обоих полях.

---

## Итог для перехода к Этапу 3B

Ядро **StructPro MTF (`1W → 15m`)**, **детектор боковика**, **Fake BOS**, **LTF Gating** и **форматтер `formatMtfRowHumanV19_`** проверены построчно и подтверждены в Node VM.  
Главные приоритеты для сводного плана Этапа 6: **`S3A-01`** (`CHOCH` vs `barsSinceBos` в `detectRangeRegimeV19_`), **`S3A-02`** (`i++; continue;` в `runLuxAlgoLegV19_`) и **`S3A-03` / `S3A-04`** (согласованность `masterCode`, `masterHuman` и `ltfStatus`).  
Модуль ликвидности 1D/4H (`analyzeLiquidityTfV19_`, `formatLiquidityCardRowV19_`) не проверялся и оставлен на **Этап 3B**.
