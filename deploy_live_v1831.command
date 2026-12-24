#!/bin/bash
set -e
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")/apps_script" && pwd)"
cd "$SCRIPT_DIR"

echo "=== Деплой Bitunix 4H LuxAlgo Structure + POI + BTC v19.1 (0 сигналов, только чистая структура 5 свингов + POI) ==="

if ! command -v clasp >/dev/null 2>&1; then
  echo "❌ clasp не найден. Установите: npm install -g @google/clasp"
  exit 1
fi

if [ ! -f "$HOME/.clasprc.json" ]; then
  echo "🔑 Нужна одноразовая авторизация Google (откроется браузер)..."
  clasp login
fi

echo "🚀 Отправляю apps_script/Код.js (v19.1) в Google Таблицу..."
clasp push --force

echo "✅ Код v19.1 залит в Google Таблицу!"
echo "📊 Открываю таблицу в браузере..."
open "https://docs.google.com/spreadsheets/d/1MOknFXkhJVONit5Kkla5cshJq7qo6HwpMmzNGCqr5sw/edit"

echo ""
echo "👉 В открывшейся таблице (подожди 3 сек, пока появится меню):"
echo "   Нажми: 🧭 Структура 4H LuxAlgo v19.1 → 🚀 Запустить v19.1 (очистить лишнее + BTC + скан 4H POI + авто 30 мин)"
echo ""
read -p "Нажмите Enter, чтобы закрыть окно..."
