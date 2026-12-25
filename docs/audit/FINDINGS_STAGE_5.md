# Этап 5. Результаты аудита: Боковая панель (`Sidebar.html`) и серверный мост

**Область проверки:** `apps_script/Код.js` (строки `4127–4458`, серверные функции сайдбара) и `apps_script/Sidebar.html` (строки `1–1273`, весь HTML/CSS/JS).  
**Основание:** `docs/audit/CARBON_AUDIT_PLAYBOOK.md` (Этап 5, пункты 1–4) и `docs/rules/INVARIANT_RULES.md` (`R1–R16`).  
**Статус кода:** код проекта не изменялся (строго аудит и отчёт).  
**Выполненные проверки:**
- `PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" node --check "apps_script/Код.js"` — OK.
- `PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" node tests/test_luxalgo_v19.js` — `ALL 42 TESTS PASSED!`.
- Проверка синтаксиса JS внутри `apps_script/Sidebar.html` через `new vm.Script(...)` — `OK (698 lines)`.
- Проверка использования серверных флагов в `apps_script/Sidebar.html`: `livePricesOk in Sidebar.html: false`, `utcSyncedCount in Sidebar.html: false`.
- VM-симуляции клиентских гонок, сбоев `applyData(null)`, приоритета `getDirHintForSym` и рассинхрона `assignBucket`/`cycleBucket`.

---

## Сводка по уровням критичности

- **`P0-Critical`:** `0` (`CLEAN` — синтаксических крашей, торговых сигналов, обхода строгого `*USDT`-фильтра на сервере или расхождения имён RPC-методов нет).
- **`P1-High`:** `5`
  - `S5-01`: `assignBucket` / `cycleBucket` не имеют `withFailureHandler`, допускают out-of-order гонку и рассинхрон toggle-семантики с `PropertiesService`; `setSidebarBucketV195` продолжает запись при неуспешном `tryLock(5000)`, а `saveSidebarBucketsV19_` тихо глотает ошибки.
  - `S5-02`: Гонка `scheduleAutoSync` + `syncToSheet` — отмена 200ms `debounceTimer` при завершении предыдущего RPC оставляет таблицу на устаревшей паре.
  - `S5-03`: `applyData(null)` падает с `TypeError` на чтении `data.longs`.
  - `S5-04`: Прямая вставка `item.sym` в `innerHTML` внутри `renderList` без HTML-экранирования и без клиентской `*USDT`-валидации.
  - `S5-05`: `getSidebarDataV195` молча скрывает сбой LIVE-запроса Bitunix и пустой кэш `UTC_DAY_REF_V19_`, а `Sidebar.html` полностью игнорирует `livePricesOk` и `utcSyncedCount`.
- **`P2-Medium`:** `6`
  - `S5-06`: Неверный приоритет направления в `getDirHintForSym` на вкладке `short` при конфликте ручной корзины и 4H POI.
  - `S5-07`: `selectSidebarSymbolV195` выполняет `ensureManualTabV19_` и `ss.setActiveSheet(sh)` до захвата `DocumentLock`, а `refreshAllFromSidebarV195` использует несовместимый `ScriptLock` (пересечение с `S4-01`, `S4-06`).
  - `S5-08`: `refreshAllData` не координируется с `loadData()` / `selectSidebarSymbolV195`, не имеет локального таймаута разблокировки `btnReload` и не проверяет поля `scanSummary` на `undefined`.
  - `S5-09`: `saveSidebarPipelineV19_` ограничивает резервную копию в `PropertiesService` по длине JS-строки (`raw.length > 8000`), а не по байтам UTF-8; `packSidebarPipelineV19_` обрезает до 80 записей без собственной сортировки.
  - `S5-10`: В `getSidebarDataV195` live-цена подменяется для `longs`/`shorts`, но `poiLabel`, `retrace` и `eff` остаются со старого рендера листов.
  - `S5-11`: Принудительный `document.getElementById('list').focus()` в `applyData` и обработчиках фильтров перехватывает фокус из поля поиска при асинхронной загрузке.
- **`P3-Low`:** `5`
  - `S5-12`: Неиспользуемые в продакшне legacy-хелперы `toggleWatchlistListV19_` и `readWatchlistV19_`.
  - `S5-13`: `chgVal === 0` (`0.00%`) отображается с классом `pos` (зелёным цветом).
  - `S5-14`: Дублирование и расхождение форматирования `fmtPrice` / `fmtVol` между `Sidebar.html` и `Код.js`.
  - `S5-15`: Неявное автопереключение вкладки при пустом списке `long` внутри `applyData`.
  - `S5-16`: Горячие клавиши `l/s/f/Backspace/1-4` не проверяют `e.ctrlKey || e.metaKey || e.altKey`, перехватывая системные сочетания (`Cmd+F`, `Cmd+L`, `Cmd+S` и др.).

---

## Что проверено и признано `CLEAN`

- **Контракт имён RPC клиент ↔ сервер (все 4 вызова совпадают 1-в-1):**
  - `getSidebarDataV195()` (`Sidebar.html:1117` ↔ `Код.js:4323`)
  - `selectSidebarSymbolV195(sym, dirHint)` (`Sidebar.html:1073` ↔ `Код.js:4412`)
  - `setSidebarBucketV195(sym, bucket)` (`Sidebar.html:1101` ↔ `Код.js:4220`)
  - `refreshAllFromSidebarV195()` (`Sidebar.html:1147` ↔ `Код.js:4442`)
- **Серверная защита `*USDT` (R10 / R1):**
  - `isUsdtFuturesSymV19_` применяется во всех серверных точках входа и записи: `toggleWatchlistListV19_:4134, 4139`, `setSidebarBucketMapV19_:4153, 4160`, `packSidebarPipelineV19_:4252`, `unpackSidebarPipelineV19_:4273`, `getSidebarDataV195:4332, 4354, 4384`, `selectSidebarSymbolV195:4414` (с `throw new Error(...)`).
- **Синтаксис и отсутствие торговых сигналов (R1):**
  - `node --check "apps_script/Код.js"` — OK; `vm.Script` для `Sidebar.html` (`698` строк JS) — OK.
  - В `Sidebar.html` и серверном мосте нет TVX, SL/TP, скоринга или рекомендаций «купить/продать» — только диагностика структуры (`IN_POI`, `wait_poi`, `wait_bos`) и ручные корзины (`long`, `short`, `watch`).
- **Безопасность рендера карточки `renderDetail` (`Sidebar.html:909–987`):**
  - Все динамические строки в нижней карточке (`dSym`, `dBadge`, `dEff`, `dPrice`, `dChg`, `dPoi`, `dVol`, `dMarket`) пишутся через `.textContent`, а ссылка `dLink.href` использует `encodeURIComponent(item.sym)` (`Sidebar.html:981`).
- **Разблокировка `btnReload` в штатном обработчике ошибки (`Sidebar.html:1129–1146`):**
  - И в `withSuccessHandler`, и в `withFailureHandler` для `refreshAllFromSidebarV195` кнопка гарантированно возвращается в `btn.disabled = false` и `btn.textContent = '🔄 Обновить'`.
- **Корректность `readSidebarBucketsV19_` (`Код.js:4180–4199`) и миграции legacy `WATCHLIST_V19`:**
  - При отсутствии `SIDEBAR_BUCKETS_V19` выполняется безопасная миграция из CSV `WATCHLIST_V19` с фильтрацией через `isUsdtFuturesSymV19_` и ограничением размера карты (`<= 300` ключей).
- **Автотесты:**
  - `node tests/test_luxalgo_v19.js` — `ALL 42 TESTS PASSED!`.

---

## Найденные проблемы (`P1 → P3`)

### [S5-01] `P1-High` — `assignBucket` / `cycleBucket`: отсутствие `withFailureHandler`, out-of-order гонка и рассинхрон toggle-семантики с сервером
- **Локация:**
  - `apps_script/Sidebar.html:1076–1108` (`assignBucket`, `cycleBucket`)
  - `apps_script/Код.js:4201–4213` (`saveSidebarBucketsV19_`)
  - `apps_script/Код.js:4220–4231` (`setSidebarBucketV195`)
- **Причина и сценарий воспроизведения (подтверждено VM-симуляцией):**
  1. У вызова `google.script.run.setSidebarBucketV195(...)` в `assignBucket` (`Sidebar.html:1093–1101`) **нет `.withFailureHandler(...)`**. При любом сетевом сбое или ошибке GAS UI навсегда остаётся с оптимистично изменённой корзиной, не откатывая состояние и не сообщая пользователю.
  2. На клиентской стороне нет очереди: при двух быстрых кликах по флажку (`cycleBucket`) оба RPC уходят параллельно. На сервере `setSidebarBucketMapV19_` работает в **toggle-режиме** (`if (out[s] === b) delete out[s]; else out[s] = b;`), поэтому порядок исполнения критичен.
  3. **Результат VM-симуляции:**
     ```text
     assignBucket has withFailureHandler? false
     After out-of-order cycleBucket -> Client bucket: long | Server PropertiesService: watch
     User pressed L to remove -> Client optimistic bucket: undefined | RPC arg sent to server: [ 'SYM1USDT', 'long' ]
     ```
     После перестановки `Req 2` (`long`) и `Req 1` (`watch`) клиент считает, что пара в `long`, а в `PropertiesService` записано `watch`. Когда пользователь нажимает `L`, чтобы убрать пару из `long`, клиент удаляет её локально, но отправляет `['SYM1USDT', 'long']` — и сервер вместо удаления **переключает** пару в `long`.
  4. На сервере `setSidebarBucketV195` (`Код.js:4222–4225`) игнорирует результат `const locked = lock.tryLock(5000);` — если блокировка не получена, выполняется неатомарный read-modify-write `PropertiesService`.
  5. `saveSidebarBucketsV19_` (`Код.js:4209–4212`) при исключении записи возвращает `bucketsMap || {}`, маскируя сбой перед клиентом.
  6. В `withSuccessHandler` (`Sidebar.html:1096–1099`) при расхождении серверной карты с локальной не вызываются `rebuildFiltered(true)` и `renderDetail()`.
- **Минимальный безопасный фикс:**
  - Передавать явное целевое значение (`'long' | 'short' | 'watch' | 'none'`) вместо серверного toggle (или добавить флаг `explicit: true` в `setSidebarBucketV195` для обратной совместимости с тестом `35`).
  - В `assignBucket` добавить сериализованную очередь (`bucketInFlight` / `pendingBuckets`) и `.withFailureHandler(...)` с откатом состояния и показом ошибки в `statusTxt`; при расхождении ответа сервера с локальным состоянием вызывать `rebuildFiltered(true)`.
  - В `setSidebarBucketV195` при `!locked` выбрасывать ошибку (`throw new Error(...)`), в `saveSidebarBucketsV19_` не глушить ошибку записи в `PropertiesService`.

---

### [S5-02] `P1-High` — Гонка `scheduleAutoSync` + `syncToSheet`: отмена ожидающего `debounceTimer` оставляет таблицу на устаревшей паре
- **Локация:** `apps_script/Sidebar.html:1008–1016` (`scheduleAutoSync`), `apps_script/Sidebar.html:1026–1074` (`syncToSheet`).
- **Причина и сценарий воспроизведения (подтверждено VM-симуляцией):**
  1. Пользователь кликает `SYM1USDT` (`selectIndex(0, true, true)`) → стартует RPC #1.
  2. Пока RPC #1 в полёте, кликает `SYM2USDT` (`selectIndex(1, true, true)`) → записывается `state.pendingSync = { sym: 'SYM2USDT', ... }`.
  3. Сразу нажимает `ArrowDown` на `SYM3USDT` (`selectIndex(2, true, false)`) → запускается `scheduleAutoSync()` (`state.debounceTimer` на `200ms`).
  4. Если RPC #1 завершается **раньше**, чем истекают `200ms`, его `withSuccessHandler` вызывает `syncToSheet(next.force, next.sym, next.dirHint)` для `SYM2USDT` (`Sidebar.html:1053`), который на строке `1027` **безусловно** выполняет `if (state.debounceTimer) { clearTimeout(state.debounceTimer); state.debounceTimer = null; }`, безвозвратно отменяя таймер для `SYM3USDT`.
  5. **Результат VM-симуляции:**
     ```text
     UI selectedSym: SYM3USDT | Sheet opened: SYM2USDT | Status: ✅ Открыт в таблице: SYM2USDT | Remaining timers: 0 | Extra RPCs: 0
     ```
     В интерфейсе сайдбара выбрана `SYM3USDT`, а в таблице `🎯 ПРОВЕРКА ВХОДА` остаётся `SYM2USDT` со статусом `✅ Открыт в таблице: SYM2USDT`.
- **Минимальный безопасный фикс:**
  - В `scheduleAutoSync` при `state.syncInFlight === true` сразу обновлять `state.pendingSync` (не полагаясь на `debounceTimer`), либо в `syncToSheet` очищать `state.debounceTimer` только когда запрос стартует для актуального `state.selectedSym` (и не сбрасывать чужой ожидающий таймер при дренаже `pendingSync`).
  - В `withSuccessHandler` при отображении статуса `✅ Открыт в таблице: ...` сверять, совпадает ли `sym` с `state.selectedSym`.

---

### [S5-03] `P1-High` — `applyData(null)` падает с `TypeError`
- **Локация:** `apps_script/Sidebar.html:648–668` (`applyData`), `apps_script/Sidebar.html:1134` (`refreshAllData`).
- **Причина и сценарий воспроизведения (подтверждено VM-симуляцией):**
  - В `applyData(data)` строка `649` проверяет `(data && data.all)`, но строки `658`, `662`, `666`, `667` обращаются к `data.longs`, `data.shorts`, `data.waitPoi`, `data.waitBos` без проверки `data`.
  - В Google Apps Script `withSuccessHandler(null)` возможен при пустом/нестандартном ответе или сбое сериализации.
  - **Результат VM-симуляции:**
    ```text
    1. applyData(null) crash: Cannot read properties of null (reading 'longs')
    ```
- **Минимальный безопасный фикс:**
  - В начале `applyData(data)` добавить `const d = (data && typeof data === 'object') ? data : {};` и читать все поля (`all`, `longs`, `shorts`, `waitPoi`, `waitBos`, `buckets`, `watchlist`) строго из `d`.

---

### [S5-04] `P1-High` — Прямая подстановка `item.sym` в `innerHTML` в `renderList` без экранирования и клиентской валидации
- **Локация:** `apps_script/Sidebar.html:877–882` (`renderList`).
- **Причина и сценарий воспроизведения:**
  - Строки `878–879` собирают DOM через строковую конкатенацию:
    ```js
    '<button class="' + flagCls + '" data-cycle="' + item.sym + '" title="' + flagTitle + '">⚑</button>' +
    '<div class="sym-cell"><span class="' + dotCls + '"></span><span class="sym-name">' + item.sym + '</span>' + tagHtml + '</div>'
    ```
  - На сервере `isUsdtFuturesSymV19_` фильтрует `/^[A-Z0-9]+USDT$/`, что снижает практический риск при штатном ответе, однако на клиенте нет ни HTML-экранирования, ни проверки формата `item.sym`. Любое некорректное значение в `state.all` / `state.buckets` / `poiMeta` ломает разметку или открывает DOM-XSS (особенно в атрибуте `data-cycle="..."`).
- **Минимальный безопасный фикс:**
  - Добавить минимальную функцию `escHtml(s)` (или собирать элементы через `document.createElement` + `textContent` / `dataset.cycle = item.sym`), а также клиентскую проверку `/^[A-Z0-9]+USDT$/` при приёме данных в `applyData`.

---

### [S5-05] `P1-High` — `getSidebarDataV195` скрывает сбой LIVE-запроса Bitunix и отсутствие `UTC_DAY_REF_V19_`, а `Sidebar.html` игнорирует `livePricesOk` / `utcSyncedCount`
- **Локация:**
  - `apps_script/Код.js:4344–4375, 4407–4408` (`getSidebarDataV195`)
  - `apps_script/Sidebar.html:648–697` (`applyData`)
- **Причина и сценарий воспроизведения:**
  1. При таймауте, сетевом сбое или не-`200` ответе `UrlFetchApp.fetch('...market/tickers')` (`Код.js:4346–4360`) ошибка молча глотается в `catch (le) {}`, `livePriceMap` остаётся `null`, и в сайдбар возвращаются старые цены с листа `📡 РЫНОК LIVE` (нарушение прозрачности актуальности цен по `R11`).
  2. На строке `4355` используется `Number(t.lastPrice || t.last || t.markPrice || 0)` — ловушка строкового `"0"` (пересечение с `S1-06`).
  3. При пустом кэше `UTC_DAY_REF_V19_<today00Utc>_` (`Код.js:4363`) `utcSyncedCount === 0` (пересечение с `S1-04`), и `item.chg` остаётся тем значением, которое лежало на листе (в т.ч. rolling 24h или прошлый UTC-день), под заголовком `Изм.%` («от закрытия дневного бара 00:00 UTC»).
  4. Проверено поиском по файлу: `livePricesOk in Sidebar.html: false`, `utcSyncedCount in Sidebar.html: false` — клиент вообще не отображает эти индикаторы.
- **Минимальный безопасный фикс:**
  - В `applyData` показывать явный статус при `!d.livePricesOk` (например, `⚠️ Цены с листа (LIVE API недоступен)`) и при `d.all.length > 0 && d.utcSyncedCount === 0` (`· % дня: кэш листа`).
  - На строке `4355` использовать `firstPosNumV19_(t.lastPrice, t.last, t.markPrice)`.

---

### [S5-06] `P2-Medium` — Неверный приоритет направления в `getDirHintForSym` на вкладке `short`
- **Локация:** `apps_script/Sidebar.html:1018–1024` (`getDirHintForSym`).
- **Причина и сценарий воспроизведения (подтверждено VM-симуляцией):**
  - В коде строка `1019` проверяет:
    ```js
    if (state.tab === 'long' || state.buckets[sym] === 'long' || state.longPoiSet[sym]) return 'LONG';
    if (state.tab === 'short' || state.buckets[sym] === 'short' || state.shortPoiSet[sym]) return 'SHORT';
    ```
  - Если пара одновременно попала в ручную корзину `long` И в автоматическую `4H SHORT POI` (`shorts`), то даже когда пользователь открыл вкладку `🔴 Шорт` и кликает на эту пару, `getDirHintForSym` возвращает `'LONG'`:
    ```text
    2. getDirHintForSym(SYM2USDT) on tab=short: LONG
    ```
- **Минимальный безопасный фикс:**
  - Сначала проверять активную вкладку (`if (state.tab === 'long') return 'LONG'; if (state.tab === 'short') return 'SHORT';`), а уже затем — `longPoiSet` / `shortPoiSet`, `waitBosMap` / `waitPoiMap` и ручные корзины.

---

### [S5-07] `P2-Medium` — `selectSidebarSymbolV195` мутирует лист до захвата `DocumentLock` и конфликтует с `ScriptLock` в `refreshAllFromSidebarV195`
- **Локация:** `apps_script/Код.js:4412–4458` (`selectSidebarSymbolV195`, `refreshAllFromSidebarV195`).
- **Причина и сценарий воспроизведения:**
  - В `selectSidebarSymbolV195` вызовы `ensureManualTabV19_(ss, false)` (`4418`) и `ss.setActiveSheet(sh)` (`4420`) выполняются до `lock.tryLock(8000)` (`4424`). При таймауте блокировки активная вкладка всё равно уже переключена.
  - `selectSidebarSymbolV195` использует `LockService.getDocumentLock()` (`4423`), а `refreshAllFromSidebarV195` — `LockService.getScriptLock()` (`4443`), при этом оба записывают в `TAB_MANUAL_V19` (`B2`/`D2` и строки `5–20`). Это две независимые блокировки (пересечение с `S4-01`, `S4-06`).
- **Минимальный безопасный фикс:**
  - Перенести `ensureManualTabV19_` и `ss.setActiveSheet(sh)` внутрь `try` после успешного `tryLock`.
  - Синхронизировать тип блокировки между `selectSidebarSymbolV195`, `onEditV195` и `refreshAllFromSidebarV195` (единый `ScriptLock` или дополнительный `DocumentLock` при обновлении `TAB_MANUAL_V19`).

---

### [S5-08] `P2-Medium` — `refreshAllData` не координируется с `syncInFlight`, не защищён от зависания RPC и не проверяет `scanSummary`
- **Локация:** `apps_script/Sidebar.html:1120–1148` (`refreshAllData`).
- **Причина и сценарий воспроизведения:**
  - Во время выполнения `refreshAllData` (может длиться 30–240с) пользователь может нажимать `↑/↓` / кликать пары, отправляя `selectSidebarSymbolV195` параллельно с `refreshAllFromSidebarV195`.
  - При обрыве соединения со стороны iframe GAS (без вызова `withFailureHandler`) кнопка `btnReload` останется в состоянии `disabled` до перезагрузки панели.
  - Строка `1137` форматирует `s.liveCount`, `s.sec`, `s.longCount`, `s.shortCount` без fallback на случай частичного объекта `scanSummary`.
- **Минимальный безопасный фикс:**
  - Выставлять флаг `refreshInFlight` и проверять поля `scanSummary` через `s.liveCount ?? '—'`.

---

### [S5-09] `P2-Medium` — Обрезка `SIDEBAR_PIPE_V19` по длине строки (символы), а не по байтам UTF-8
- **Локация:** `apps_script/Код.js:4245–4266` (`packSidebarPipelineV19_`), `apps_script/Код.js:4291–4307` (`saveSidebarPipelineV19_`).
- **Причина и сценарий воспроизведения:**
  - Лимит `PropertiesService` — `9 KB` в **байтах UTF-8**, а строка `4298` проверяет `raw.length > 8000` (количество UTF-16 code units). Если в поле `i` (`inv`) или других строках окажутся многобайтные символы, реальный размер в байтах превысит `9 KB` и `setProperty` упадёт (ошибка проглотится в `catch (e)`).
  - `packSidebarPipelineV19_` обрезает списки через `.slice(0, 80)` без внутренней сортировки — корректность зависит от того, отсортировал ли вызывающий код `waitPoiList`/`waitBosList`.
- **Минимальный безопасный фикс:**
  - Проверять байтовый размер (`Utilities.newBlob(raw).getBytes().length > 8000` или более жёсткий порог `6500` символов) и при необходимости безопасно сбрасывать свойство в `saveSidebarPipelineV19_`.

---

### [S5-10] `P2-Medium` — Расхождение `poiLabel` / `retrace` / `eff` с подменённой `livePrice` в `getSidebarDataV195`
- **Локация:** `apps_script/Код.js:4376–4395` (`getSidebarDataV195` → `readPoiList`), `apps_script/Sidebar.html:947–953` (`renderDetail`).
- **Причина и сценарий воспроизведения:**
  - `readPoiList` подменяет `price` на свежий `livePriceMap[sym]`, но `poiLabel` (`r[3]`), `retrace` (`r[4]`), `inv` (`r[6]`) и `eff` (`r[7]`) читаются напрямую из листа `🟢 4H LONG` / `🔴 4H SHORT` от времени последнего скана (до 30 мин назад).
  - При резком движении цены в сайдбаре отображается новая цена, но старый `retrace` и процент расстояния до `inv` (без пометки времени расчёта POI).
- **Минимальный безопасный фикс:**
  - Возвращать в ответе `getSidebarDataV195` время последнего 4H-скана (`scanMeta` / `A2`) и показывать его в `statusTxt` или подсказке `dPoi`, не выдавая старый `retrace` за пересчитанный вживую.

---

### [S5-11] `P2-Medium` — Принудительный `.focus()` на `#list` перехватывает фокус из поиска при завершении `loadData`
- **Локация:** `apps_script/Sidebar.html:696, 1156, 1180, 1183, 1194–1197, 1207`.
- **Причина и сценарий воспроизведения:**
  - Если пользователь начал печатать тикер в `#searchInput` сразу после открытия панели (пока выполняется асинхронный `loadData()`), строка `696` (`document.getElementById('list').focus()`) перехватывает фокус, и следующие нажатия букв `l`, `s`, `f` или цифр `1–4` начинают переключать корзины и вкладки вместо ввода текста.
- **Минимальный безопасный фикс:**
  - Вызывать `document.getElementById('list').focus()` в `applyData` только если `document.activeElement !== searchInput`.

---

### [S5-12] `P3-Low` — Неиспользуемые в продакшне legacy-функции `toggleWatchlistListV19_` и `readWatchlistV19_`
- **Локация:** `apps_script/Код.js:4128–4144` (`toggleWatchlistListV19_`), `apps_script/Код.js:4215–4218` (`readWatchlistV19_`).
- **Причина:** `toggleWatchlistListV19_` используется только в тесте `34`, `readWatchlistV19_` нигде не вызывается (остаток до перехода на мультикорзины).
- **Минимальный безопасный фикс:** оставить как есть до обновления теста `34` (или пометить комментарием `legacy`).

---

### [S5-13] `P3-Low` — Нулевое изменение `0.00%` подсвечивается как рост (`pos`)
- **Локация:** `apps_script/Sidebar.html:873–875` (`renderList`), `apps_script/Sidebar.html:976–978` (`renderDetail`).
- **Причина:** `chgVal >= 0 ? 'pos' : 'neg'` красит `0.00%` в зелёный цвет.
- **Минимальный безопасный фикс:** использовать нейтральный цвет при `chgVal === 0` (`chgVal > 0 ? 'pos' : (chgVal < 0 ? 'neg' : '')`).

---

### [S5-14] `P3-Low` — Расхождение округления `fmtVol` между `Sidebar.html` и `Код.js`
- **Локация:** `apps_script/Sidebar.html:615–622` (`fmtVol`) vs `apps_script/Код.js:83–91` (`fmtVolV19_`).
- **Причина:** для объёмов `>= $100M` (`1e8`) `Код.js:87` форматирует `$123M` (`.toFixed(0)`), а `Sidebar.html:619` — `123.4M` (`.toFixed(1)`).
- **Минимальный безопасный фикс:** синхронизировать правило форматирования `>= 1e8` при ближайшей чистке кода.

---

### [S5-15] `P3-Low` — Неявное автопереключение вкладки при пустом `long` внутри `applyData`
- **Локация:** `apps_script/Sidebar.html:683–690` (`applyData`).
- **Причина:** при первом открытии панели, если в `long` нет пар, `state.tab` молча переключается на `short`, `watch` или `all` без пояснения в статусе.
- **Минимальный безопасный фикс:** отражать выбранную вкладку при авто-переключении в сообщении `setStatus(...)`.

---

### [S5-16] `P3-Low` — Глобальный `keydown` перехватывает `Ctrl`/`Cmd`/`Alt` сочетания
- **Локация:** `apps_script/Sidebar.html:1223–1268`.
- **Причина:** обработчик проверяет только `tagName`, но не `if (e.ctrlKey || e.metaKey || e.altKey) return;`. В результате `Cmd+F` / `Ctrl+F` переносится в корзину `watch` (`f`), `Cmd+L` / `Ctrl+L` — в `long` (`l`), `Cmd+S` / `Ctrl+S` — в `short` (`s`).
- **Минимальный безопасный фикс:** добавить `if (e.ctrlKey || e.metaKey || e.altKey) return;` сразу после проверки `tagName` на строке `1225`.
