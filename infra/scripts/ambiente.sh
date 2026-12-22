#!/usr/bin/env bash
# Maneja los ambientes QA y PROD (DEV se levanta con pnpm dev). Ver infra/README.md
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

uso() {
  cat <<'U'
Uso: infra/scripts/ambiente.sh <acción> <qa|prod>
  crear <qa|prod> [URL]   genera infra/env/.env.<ambiente> con secretos nuevos
  subir <qa|prod>         construye las imágenes y levanta el ambiente
  bajar <qa|prod>         lo detiene (conserva los datos)
  estado <qa|prod>        contenedores
  logs <qa|prod> [serv.]  registro en vivo
U
  exit 1
}

[ $# -ge 2 ] || uso
ACCION=$1 AMB=$2
shift 2
case $AMB in
  qa) RAMA=qa ;;
  prod) RAMA=main ;;
  *) uso ;;
esac
ENV_FILE="$ROOT/infra/env/.env.$AMB"

dc() {
  [ -f "$ENV_FILE" ] || { echo "Falta $ENV_FILE. Créalo con: infra/scripts/ambiente.sh crear $AMB" >&2; exit 1; }
  docker compose -p "kaibil-$AMB" --env-file "$ENV_FILE" -f "$ROOT/infra/compose/instance.yml" "$@"
}

crear() {
  # Nunca se sobrescribe: perder POSTGRES_PASSWORD deja la base sin acceso
  [ ! -e "$ENV_FILE" ] || { echo "Ya existe $ENV_FILE; no se toca" >&2; exit 1; }
  local url=${1:-} origen="" sitio="" http="" https="" segura=""
  case $url in
    "") ;;
    https://*) origen=${url%/} sitio=${origen#https://} http=80 https=443 segura=true ;;
    *) echo "La URL debe empezar con https:// (sin URL queda en localhost)" >&2; exit 1 ;;
  esac
  local clave jwt otp
  clave=$(openssl rand -hex 24) jwt=$(openssl rand -hex 32) otp=$(openssl rand -hex 32)
  umask 077
  while IFS= read -r l; do
    case $l in
      WEB_ORIGIN=*) l="WEB_ORIGIN=${origen:-${l#*=}}" ;;
      SITE_ADDRESS=*) l="SITE_ADDRESS=${sitio:-${l#*=}}" ;;
      HTTP_PORT=*) l="HTTP_PORT=${http:-${l#*=}}" ;;
      HTTPS_PORT=*) l="HTTPS_PORT=${https:-${l#*=}}" ;;
      COOKIE_SECURE=*) l="COOKIE_SECURE=${segura:-${l#*=}}" ;;
      POSTGRES_PASSWORD=*) l="POSTGRES_PASSWORD=$clave" ;;
      JWT_SECRET=*) l="JWT_SECRET=$jwt" ;;
      OTP_SECRET=*) l="OTP_SECRET=$otp" ;;
    esac
    printf '%s\n' "$l"
  done <"$ENV_FILE.example" >"$ENV_FILE"
  echo "Creado $ENV_FILE"
}

case $ACCION in
  crear) crear "$@" ;;
  subir)
    actual=$(git -C "$ROOT" branch --show-current)
    [ "$actual" = "$RAMA" ] || echo "Aviso: $AMB corresponde a la rama '$RAMA' y estás en '$actual'" >&2
    dc up -d --build --wait
    echo "$AMB listo: $(sed -n 's/^WEB_ORIGIN=//p' "$ENV_FILE")"
    ;;
  bajar) dc down ;;
  estado) dc ps ;;
  logs) dc logs -f --tail 100 "$@" ;;
  *) uso ;;
esac
