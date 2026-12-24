# Bitunix PRO v25.3 CLEAN — Локальный проект для Antigravity

## Структура папки
- `scanner_v148.py` — актуальный Python-сканер **v25.3 CLEAN PRO** (UTF-8 без BOM, проверен `py_compile`).
- `.github/workflows/scan.yml` — workflow GitHub Actions (автозапуск каждые 15 минут 24/7).
- `apps_script/Code_PRO_v18.27.gs` — актуальный вебхук Google Apps Script **v18.27** (проверен `node --check`).
- `apps_script/.clasp.json` — привязан к `Script ID` вашей таблицы (`1SpyreY6OHdw4uk3NwvtVrNVL-zOuYhjme1R_jk-Xme9xXGPc996sXNcs`).

## 1. Одноразовая привязка к GitHub
Откройте папку `Voronka Bitunix` в Терминале или Antigravity и привяжите её к репозиторию `ooocity1-bit/Bitunix-pro-scanner` (ветка `main`), после чего Antigravity сможет сам делать `git commit` и `git push origin main`.

## 2. Одноразовая авторизация Google Apps Script (`clasp`)
1. Включите **Google Apps Script API** в настройках пользователя Apps Script.
2. В таблице откройте **Расширения → Apps Script → Настройки проекта → Свойства скрипта** и убедитесь, что задано свойство `WEBHOOK_SECRET` (то же значение, что в GitHub Secrets).
3. В Терминале выполните 1 раз:
```bash
cd "$HOME/Desktop/Voronka Bitunix/apps_script"
clasp login
clasp pull
```
Проверьте имя основного файла (`Code.js` или `Код.js`), замените его содержимым `Code_PRO_v18.27.gs`, удалите дубликат и выполните:
```bash
clasp push
```
После этого Antigravity сможет автоматически обновлять Apps Script таблицы одной командой `clasp push`.
