#!/usr/bin/env bash
# Corre TODA la evidencia desde cero:
#   1. Base vacía "Football-TKT-arranque": primer arranque (00-arranque.mjs).
#   2. Base "Football-TKT-pruebas" con el seed de Las TKT: todos los roles, seguridad, navegadores y carga.
# Requiere: Docker (pnpm db:up) y el front corriendo en :3000 (cd apps/web && pnpm dev).
# Borra y vuelve a crear SOLO las dos bases de prueba; la base Football-TKT no se toca.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd ../.. && pwd)"
OUT="$PWD/salida"
STORAGE="${STORAGE_DIR:-/tmp/kaibil-evidencia-storage}"
DBC=kaibil-dev-db-1
URL=postgres://kaibil:kaibil@localhost:5433

curl -sf -o /dev/null http://localhost:3000 || { echo "Arranca el front primero: cd apps/web && pnpm dev"; exit 1; }
if lsof -i :4000 -sTCP:LISTEN >/dev/null; then echo "El puerto 4000 está ocupado: detén la API antes de correr la evidencia"; exit 1; fi

api_up() { # $1 = base
  (cd "$ROOT/apps/api" && DATABASE_URL="$URL/$1" STORAGE_DIR="$STORAGE" exec pnpm dev >"$OUT/api.log" 2>&1) &
  API_PID=$!
  for _ in $(seq 1 60); do grep -q "successfully started" "$OUT/api.log" 2>/dev/null && return; sleep 2; done
  echo "La API no arrancó"; exit 1
}
api_down() { # la API que arrancó este script (el puerto estaba libre al empezar)
  pkill -P "$API_PID" 2>/dev/null || true
  kill "$API_PID" 2>/dev/null || true
  lsof -ti :4000 -sTCP:LISTEN | xargs kill 2>/dev/null || true
  for _ in $(seq 1 15); do lsof -i :4000 -sTCP:LISTEN >/dev/null || return 0; sleep 1; done
}
reset_db() { # $1 = base
  docker exec $DBC psql -U kaibil -d postgres -qc "DROP DATABASE IF EXISTS \"$1\" WITH (FORCE)" -c "CREATE DATABASE \"$1\""
  (cd "$ROOT" && DATABASE_URL="$URL/$1" pnpm --filter @kaibil/db db:migrate >/dev/null)
}

rm -rf "$OUT" "$STORAGE" && mkdir -p "$OUT" "$STORAGE"
trap 'api_down' EXIT

echo "== Primer arranque (base vacía)"
reset_db Football-TKT-arranque
api_up Football-TKT-arranque
node 00-arranque.mjs
api_down
mv "$OUT/api.log" "$OUT/api-arranque.log"

echo "== Seed de Las TKT"
reset_db Football-TKT-pruebas
api_up Football-TKT-pruebas
(cd "$ROOT" && DATABASE_URL="$URL/Football-TKT-pruebas" pnpm --filter @kaibil/api seed:tkt | tail -1)

echo "== Roles, seguridad, navegadores y carga"
node correr.mjs
