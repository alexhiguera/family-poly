#!/usr/bin/env bash
# Compila assets/bob/<cat>/<nombre>.pipe → assets/models/<cat>/<nombre>.glb con Bob y los optimiza.
# Uso: scripts/build-models.sh [--all] [--previa DIR] [filtro ...]
#   --all         recompila todo (por defecto solo lo modificado)
#   --previa DIR  además guarda un render de Bob en DIR/<cat>_<nombre>.png
#   filtro        subcadena de la ruta: "tokens/", "city/puente"...
# Convenciones:
#   - assets/bob/<cat>/_comun.pipe (opcional) se antepone a cada modelo de su categoría.
#   - «# tris: 3000» en un .pipe fija su presupuesto de triángulos.
#   - Los materiales opacos se funden en una paleta (1 malla). Se conservan aparte los que emiten luz, los
#     transparentes, y los llamados tela, agua, cristal, rotulo, luz* o keep_*; y las piezas llamadas mov_*.
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export RAIZ
export BOB="${BOB:-$HOME/.local/bin/bob}"
export FP_TOOLS="${FP_TOOLS:-$HOME/.cache/family-poly-tools}"
export TODO=0 PREVIA=""
filtros=()
while [ $# -gt 0 ]; do
  case "$1" in
    --all) TODO=1 ;;
    --previa) PREVIA="$2"; mkdir -p "$PREVIA"; shift ;;
    *) filtros+=("$1") ;;
  esac
  shift
done
[ -x "$BOB" ] || { echo "Falta Bob en $BOB (https://github.com/Bndrwe/bob)"; exit 1; }
if [ ! -d "$FP_TOOLS/node_modules/@gltf-transform/core" ]; then
  mkdir -p "$FP_TOOLS"
  (cd "$FP_TOOLS" && echo '{"private":true,"type":"module"}' > package.json &&
    npm i --no-audit --no-fund @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 \
      @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.6)
fi

compilar() {
  local src="$1" rel cat nom out comun tmp
  rel="${src#"$RAIZ"/assets/bob/}"; cat="$(dirname "$rel")"; nom="$(basename "$rel" .pipe)"
  out="$RAIZ/assets/models/$cat/$nom.glb"; comun="$(dirname "$src")/_comun.pipe"
  if [ "$TODO" = 0 ] && [ -z "$PREVIA" ] && [ "$out" -nt "$src" ] && [ "$out" -nt "$RAIZ/scripts/lib/models/optimize.mjs" ] &&
    { [ ! -f "$comun" ] || [ "$out" -nt "$comun" ]; }; then return 0; fi
  mkdir -p "$(dirname "$out")"; tmp="$(mktemp -d)"
  { if [ -f "$comun" ]; then cat "$comun"; fi; echo; cat "$src"; } > "$tmp/m.pipe"
  local extra=(); [ -n "$PREVIA" ] && extra=(--render "$PREVIA/${cat//\//_}_$nom.png")
  if ! (cd "$tmp" && "$BOB" eval -q --scene --out m.glb "${extra[@]}" m.pipe) > "$tmp/log" 2>&1; then
    echo "ERROR $rel (líneas contadas con _comun.pipe delante)"; cat "$tmp/log"; rm -rf "$tmp"; return 1
  fi
  grep -iE 'warn|leak|NO' "$tmp/log" | sed "s|^|  $rel: |" | head -5 || true
  node "$RAIZ/scripts/lib/models/optimize.mjs" "$tmp/m.glb" "$out" "$src" || { rm -rf "$tmp"; return 1; }
  rm -rf "$tmp"
}
export -f compilar

find "$RAIZ/assets/bob" -name '*.pipe' ! -name '_*' | sort | {
  if [ ${#filtros[@]} -gt 0 ]; then grep -F "$(printf '%s\n' "${filtros[@]}")" || true; else cat; fi
} | xargs -r -P "${JOBS:-6}" -I{} bash -c 'compilar "$1"' _ {}
