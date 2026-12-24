#!/bin/bash
set -e
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

echo "=== Деплой Bitunix 4H LuxAlgo Structure + POI + BTC v19.2 (GitHub + Google Таблица) ==="

echo "☁️ 1/2 Отправляю актуальный код v19.2 и отключение старого cron на GitHub (origin/main)..."
if git push origin main; then
  echo "✅ GitHub (main) обновлён! Старый 15-мин cron отключён."
else
  echo "⚠️ Не удалось автоматически запушить на GitHub (проверь вход в git/GitHub), продолжаю заливку в Google Таблицу..."
fi

cd "$ROOT_DIR/apps_script"

if ! command -v clasp >/dev/null 2>&1; then
  echo "❌ clasp не найден. Установите: npm install -g @google/clasp"
  exit 1
fi

if [ ! -f "$HOME/.clasprc.json" ]; then
  echo "🔑 Нужна одноразовая авторизация Google (откроется браузер)..."
  clasp login
fi

echo "🚀 2/2 Отправляю apps_script/Код.js (v19.2) в Google Таблицу..."
clasp push --force

echo "✅ Код v19.2 залит в Google Таблицу!"
echo "📊 Открываю таблицу в браузере..."
open "https://docs.google.com/spreadsheets/d/1MOknFXkhJVONit5Kkla5cshJq7qo6HwpMmzNGCqr5sw/edit"

echo ""
echo "👉 В открывшейся таблице (подожди 3 сек, пока появится меню):"
echo "   Нажми: 🧭 Структура 4H LuxAlgo v19.2 → 🚀 Запустить v19.2 (очистить лишнее + BTC + скан 4H POI + авто 30 мин)"
echo ""
read -p "Нажмите Enter, чтобы закрыть окно..."
