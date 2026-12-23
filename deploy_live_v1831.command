#!/bin/bash
set -e
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")/apps_script" && pwd)"
cd "$SCRIPT_DIR"

echo "=== Деплой Bitunix PRO v18.36 (ПРОВЕРКА ВХОДА + OPEN-пары + Live 1м + 30Д) ==="

if ! command -v clasp >/dev/null 2>&1; then
  echo "❌ clasp не найден. Установите: npm install -g @google/clasp"
  exit 1
fi

if [ ! -f "$HOME/.clasprc.json" ]; then
  echo "🔑 Нужна одноразовая авторизация Google (откроется браузер)..."
  clasp login
fi

echo "🚀 Отправляю apps_script/Код.js (v18.36) в Google Таблицу..."
clasp push --force

echo "✅ Код v18.36 залит в Google Таблицу!"
echo "📊 Открываю таблицу в браузере..."
open "https://docs.google.com/spreadsheets/d/1MOknFXkhJVONit5Kkla5cshJq7qo6HwpMmzNGCqr5sw/edit"

echo ""
echo "👉 Если Live-триггер уже был включён, таблица подхватит v18.36 сама на следующем 1-мин тике."
echo "   В меню таблицы нажми: 🎯 Чек-лист Bitunix PRO v18.36 → 🧹 Убрать лишние вкладки (оставить только Чек-лист)"
echo ""
read -p "Нажмите Enter, чтобы закрыть окно..."
