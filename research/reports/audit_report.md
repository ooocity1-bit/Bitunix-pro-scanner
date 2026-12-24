# Быстрый аудит проекта Bitunix PRO

Дата проверки: 2026-12-23  
Проверенные файлы: `scanner_v148.py`, `apps_script/Код.js`, `.github/workflows/scan.yml`  
Статус правок: **ничего не изменялось** (только создан этот отчёт).

---

## 1. Git status и остатки от предыдущей сессии

- **Staged deletions (`Changes to be committed`):**
  - `.github/workflows/scan.yml`
  - `README.md`
  - `scanner_v148.py`
- **Untracked files:**
  - `.github/` (включая `workflows/scan.yml`)
  - `scanner_v148.py`
  - `apps_script/` (`.clasp.json`, `appsscript.json`, `Код.js`)
  - `README_ANTIGRAVITY.md` (в нём указано старое имя `apps_script/Code_PRO_v18.27.gs`, фактически лежит `apps_script/Код.js`)
  - `Код_v18.26_backup.js` (бэкап предыдущей версии)
  - `.DS_Store`, `__pycache__/`
- Предыдущих файлов отчётов (`audit_report.md` и т.п.) не найдено.

---

## 2. Синтаксис и BOM

- `python3 -m py_compile scanner_v148.py`: **OK** (`exit=0`).
- **BOM (UTF-8 EF BB BF):** отсутствует во всех трёх файлах (`scanner_v148.py`, `apps_script/Код.js`, `.github/workflows/scan.yml`).
- `node --check apps_script/Код.js`: **не выполнен** (в окружении не установлен `node`).
- `.github/workflows/scan.yml`: синтаксис визуально корректный (PyYAML в окружении не установлен).

---

## 3. Найденные баги и риски

### Критичные / Высокий приоритет

1. **Перезапись ТВХ и стопа при повторном сигнале (lookahead / рассинхрон в статистике)**
   - `apps_script/Код.js:1261-1268`
   - При повторном попадании того же `sigKey` в тот же день время `firstT` сохраняется от *первого* появления (`firstT → timeStr`), но `ex.price` и `ex.stopPct` перезаписываются новыми значениями.
   - Далее `collectPendingEvalV1817_` (`apps_script/Код.js:744-756`) передаёт в `evaluate_one_signal` **новую** цену и стоп, но **старое** время `firstTsMs`.

2. **Риск обрыва GitHub Actions по `timeout-minutes: 5`**
   - `.github/workflows/scan.yml:16` (`timeout-minutes: 5`, т.е. 300 с)
   - `scanner_v148.py:1906` (`MAX_SCAN_SEC = 250.0` ограничивает только основной цикл сканирования, но **не** защищает `evaluate_pending_signals`, `live_updates` и `post_webhook_with_retry`).
   - `scanner_v148.py:553-564`: `post_webhook_with_retry` делает до 4 попыток с `timeout=75` (до 300+ с только на вебхук). При сбое Apps Script или медленных ответах бирж джоб будет убит по таймауту раньше завершения ретраев.

3. **Ложная метка `🏆 [ТОП-1 ЛОВУШКА]` у ранга B**
   - `scanner_v148.py:2048-2057`
   - `is_trap` исключён из `has_elite` (`has_elite = is_top_ns or no_oi_s`), однако ниже в `elif is_trap:` осталась старая строка: при `show_b=True` или `strict_oi_s=False` сигнал ранга B (`has_elite=False`) всё равно получает префикс `🏆 [ТОП-1 ЛОВУШКА]`.

### Средний приоритет

4. **Микро-lookahead и обработка свечи активации в `evaluate_one_signal`**
   - `scanner_v148.py:411-413`: если `first_ts % 900000 <= 120000` (первые 2 минуты 15м бара), `start_t` откатывается на начало свечи, захватывая движение цены до момента появления сигнала.
   - `scanner_v148.py:440-478`: для `is_ready=True` свеча, на которой `l <= entry <= h`, сразу же проверяется на `sl_hit` и `tp_hit` без `continue`. Правило SL-First соблюдается, но при импульсной свече через `entry` сразу к `tp_price` тейк может засчитаться на той же свече.
   - `scanner_v148.py:372-378, 401-406`: уровни SL/TP пересчитываются из округлённого `stopPct`, а не из точных `stopP`/`tpP` (небольшая погрешность округления).

5. **Потенциально неиспользуемая логика в `live_updates`**
   - `scanner_v148.py:2557, 2571` и `apps_script/Код.js:1193-1202`
   - `_fetch_lu_one` запрашивает `1d` свечи (до 25 символов) и считает `_atr_live`, но возвращает `"atrPct": 0, "atrLivePct": _atr_live`. В `Код.js` поле `atrLivePct` вообще не используется, а условие `(_d["atrPct"] > 0 or _d["volAll24"] > 0)` делает `atrPct > 0` всегда ложным.

6. **5 последовательных запросов с ретраями в `fetch_agg_oi_cvd`**
   - `scanner_v148.py:1664-1668`: последовательно выполняются 5 вызовов (`OKX OI`, `Gate OI`, `OKX candles`, `Gate candles`, `Bitget candles`), каждый с `timeout=6` и до 4 ретраев в `get_json`. При проблемах у одной из бирж время одного тикера сильно растёт.

7. **Неполная диагностика ошибок Bitunix в `get_json`**
   - `scanner_v148.py:298-309`: при HTTP 200 и `code != 0` (не rate limit) увеличивается только `http_err` без логирования кода/сообщения API.

8. **Расхождения дефолтных настроек Python ↔ Apps Script**
   - `maxAtrPct`: `scanner_v148.py:134` = `75.0`, `apps_script/Код.js:603` = `90`, `apps_script/Код.js:690` (fallback) = `100`.
   - `riskUsd`: `apps_script/Код.js:620` (лист настроек) = `1`, `apps_script/Код.js:707` (fallback) = `100`.
   - `scanner_v148.py:1876-1877`: жёсткие потолки `min(max_atr, 75.0)` и `min(max_atr, 90.0)` не дают поднять порог через таблицу.

### Низкий приоритет / Edge cases

9. **Edge case в `get_context_4h1d` / `get_context` при `c4h_forming is None`**
   - `scanner_v148.py:928-929, 1922`: если новый UTC-день ещё не дал свечу в `c4h_full` и `c4h_forming is None`, `c1d[-1]` окажется вчерашним днём, и его `H-L` пойдёт как `today_tr`.
10. **Синтаксическая несогласованность порядка обновления в `analyze_luxalgo_smc_4h`**
    - `scanner_v148.py:1187, 1204, 1211-1214`: `longIntBos` и `shortIntChoch` проверяют `sw_bias` до его обновления на той же свече.
11. **Отсутствие ретрая при 429 в `_cz_get`**
    - `scanner_v148.py:1474-1477`: после `sleep` сразу возвращается `None`.
12. **Предсказуемый дефолт секрета в `Код.js`**
    - `apps_script/Код.js:547`: fallback `'CHANGE_ME_IN_SCRIPT_PROPERTIES'`, если `WEBHOOK_SECRET` не задан в Script Properties.
13. **Не зафиксирована версия `requests` в CI**
    - `.github/workflows/scan.yml:27`: `pip install requests`.
14. **Расхождение `README_ANTIGRAVITY.md`**
    - В `README_ANTIGRAVITY.md:6` указано `apps_script/Code_PRO_v18.27.gs`, фактически используется `apps_script/Код.js`.
