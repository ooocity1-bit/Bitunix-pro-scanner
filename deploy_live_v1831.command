#!/bin/bash
set -e
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.asdf/shims:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1090
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
fi

pause_on_exit() {
  rc=$?
  if [ -t 0 ]; then
    echo ""
    if [ "$rc" -ne 0 ]; then
      echo "❌ Деплой завершился с ошибкой (код выхода: $rc)."
    fi
    read -r -p "Нажмите Enter, чтобы закрыть окно..." _
  fi
  exit "$rc"
}
trap pause_on_exit EXIT

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

FORCE_OFFLINE=0
if [ "${1:-}" = "--force-offline" ]; then
  FORCE_OFFLINE=1
fi

echo "=== Деплой Bitunix 4H LuxAlgo Structure + POI + BTC v19.9 (GitHub + Google Таблица) ==="

if ! command -v node >/dev/null 2>&1; then
  echo "❌ node не найден в PATH ($PATH). Установите Node.js (brew install node)."
  exit 1
fi

echo "🧪 0/2 Прогоняю обязательный тест-гейт (R15)..."
node --check "apps_script/Код.js"
node tests/test_luxalgo_v19.js

if [ "$FORCE_OFFLINE" -eq 0 ]; then
  CUR_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  if [ "$CUR_BRANCH" != "main" ]; then
    echo "❌ Текущая ветка '$CUR_BRANCH', а деплой разрешён только из 'main'! Переключитесь: git checkout main"
    exit 1
  fi
  if [ -n "$(git status --porcelain -- apps_script tests)" ]; then
    echo "❌ Есть незакоммиченные правки в apps_script/ или tests/! Сначала закоммитьте их для соблюдения R13."
    exit 1
  fi
fi

echo "☁️ 1/2 Отправляю актуальный код v19.9 на GitHub (origin/main)..."
if git push origin main; then
  echo "✅ GitHub (main) обновлён!"
else
  if [ "$FORCE_OFFLINE" -eq 1 ]; then
    echo "⚠️ Не удалось запушить на GitHub, но задан флаг --force-offline — продолжаю заливку в Google Таблицу..."
  else
    echo "❌ Ошибка git push origin main! Деплой остановлен для защиты синхронизации GitHub ↔ Google Таблица (R13)."
    echo "   Если нужно принудительно залить локальный код без GitHub: ./deploy_live_v1831.command --force-offline"
    exit 1
  fi
fi

cd "$ROOT_DIR/apps_script"

if ! command -v clasp >/dev/null 2>&1; then
  echo "❌ clasp не найден. Установите: npm install -g @google/clasp"
  exit 1
fi

if ! clasp show-authorized-user >/dev/null 2>&1 && [ ! -f "${clasp_config_auth:-$HOME/.clasprc.json}" ]; then
  echo "🔑 Нужна одноразовая авторизация Google (откроется браузер)..."
  clasp login
fi

echo "🚀 2/2 Отправляю apps_script/Код.js (v19.9) в Google Таблицу..."
clasp push --force

echo "✅ Код v19.9 залит в Google Таблицу!"
echo "📊 Открываю таблицу в браузере..."
if command -v open >/dev/null 2>&1; then
  open "https://docs.google.com/spreadsheets/d/1MOknFXkhJVONit5Kkla5cshJq7qo6HwpMmzNGCqr5sw/edit"
fi

echo ""
echo "👉 В открывшейся таблице (подожди 3 сек, пока появится меню):"
echo "   Нажми: 🧭 Структура 4H LuxAlgo v19.9 → 🚀 Запустить v19.9 (все ~800+ пар + листинг/делистинг + BTC + авто 30 мин)"
