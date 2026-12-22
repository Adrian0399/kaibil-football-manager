#!/usr/bin/env bash
# Pasa los cambios al siguiente ambiente en GitHub, sin conflictos. No toca tus archivos ni tu rama actual.
#   pasar.sh qa     develop → qa, sin los archivos de prueba
#   pasar.sh prod   qa → main, exactamente lo que se probó en QA
set -euo pipefail
cd "$(dirname "$0")/../.."

# Solo existen en develop
PRUEBAS=(':(glob)e2e/**' ':(glob)**/test/**' ':(glob)**/*.test.*' ':(glob)**/vitest.config.*' '.github/workflows/ci.yml')

# Contenido de un commit sin los archivos de prueba, armado en un índice temporal
sin_pruebas() {
  local dir arbol
  dir=$(mktemp -d)
  GIT_INDEX_FILE="$dir/index" git read-tree "$1"
  GIT_INDEX_FILE="$dir/index" git rm -rfq --cached --ignore-unmatch -- "${PRUEBAS[@]}"
  arbol=$(GIT_INDEX_FILE="$dir/index" git write-tree)
  rm -rf "$dir"
  echo "$arbol"
}

contiene() { git merge-base --is-ancestor "$2" "$1"; } # ¿$1 ya incluye a $2?

git fetch -q origin
case ${1:-} in
  qa)
    RAMA=qa
    ORIGEN=$(git rev-parse origin/develop)
    ACTUAL=$(git rev-parse origin/qa)
    ARBOL=$(sin_pruebas "$ORIGEN")
    if contiene "$ACTUAL" "$ORIGEN" && [ "$(git rev-parse "$ACTUAL^{tree}")" = "$ARBOL" ]; then echo "qa ya está al día"; exit 0; fi
    # Un arreglo hecho directo en qa se perdería: primero debe estar en develop
    if ! contiene "$ORIGEN" "$ACTUAL"; then
      BASE=$(git merge-base "$ACTUAL" "$ORIGEN")
      BASE_ARBOL=$(sin_pruebas "$BASE")
      if [ "$(git rev-parse "$ACTUAL^{tree}")" != "$BASE_ARBOL" ]; then
        echo "qa tiene cambios que no están en develop. Llévalos a develop y vuelve a intentar:" >&2
        git diff --stat "$BASE_ARBOL" "$ACTUAL" >&2
        exit 1
      fi
    fi
    NUEVO=$(git commit-tree "$ARBOL" -p "$ACTUAL" -p "$ORIGEN" -m "chore: promote develop to qa without test files")
    ;;
  prod)
    RAMA=main
    NUEVO=$(git rev-parse origin/qa)
    ACTUAL=$(git rev-parse origin/main)
    if [ "$ACTUAL" = "$NUEVO" ]; then echo "main ya está al día"; exit 0; fi
    if ! contiene "$NUEVO" "$ACTUAL"; then echo "main tiene commits que no están en qa. Llévalos a develop y pásalos por qa." >&2; exit 1; fi
    ;;
  *) echo "Uso: infra/scripts/pasar.sh <qa|prod>" >&2; exit 1 ;;
esac

# Sin --force: si alguien subió algo mientras tanto, GitHub lo rechaza
git push origin "$NUEVO:refs/heads/$RAMA"
# La rama local se adelanta sola, salvo que estés en ella
if [ "$(git branch --show-current)" = "$RAMA" ]; then
  echo "Estás en $RAMA: actualízala con git pull"
else
  git fetch -q . "$NUEVO:refs/heads/$RAMA" || echo "Aviso: tu rama local $RAMA tiene commits propios y no se actualizó" >&2
fi
echo "$RAMA actualizada: $(git log -1 --format='%h %s' "$NUEVO")"
