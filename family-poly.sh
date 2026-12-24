#!/bin/sh
# Inicia Family Poly en macOS y Linux.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instala la versión LTS desde https://nodejs.org y vuelve a abrir el juego."
  exit 1
fi
if [ ! -f dist/server.mjs ]; then
  echo "El juego aún no está compilado. Ejecuta: npm ci && npm run build"
  exit 1
fi
exec node --disable-warning=ExperimentalWarning dist/server.mjs --abrir
