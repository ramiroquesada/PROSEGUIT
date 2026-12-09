#!/usr/bin/env bash
# Backup diario de PROSEGUIT: base de datos (pg_dump) + fotos subidas (uploads).
#
# Uso en el servidor:
#   ./scripts/backup.sh               # crea un backup y borra los más viejos que KEEP_DAYS
#
# Programarlo con cron (todos los días a las 02:30):
#   30 2 * * * cd /ruta/a/proseguit && ./scripts/backup.sh >> backups/diario/backup.log 2>&1
#
# Variables opcionales:
#   BACKUPS_ROOT  carpeta raíz de backups (por defecto <repo>/backups)
#   KEEP_DAYS     días que se conservan los backups diarios (por defecto 14)
#
# Los backups que hace deploy.sh antes de cada actualización quedan en BACKUPS_ROOT
# directamente y este script no los toca: sólo rota los de BACKUPS_ROOT/diario.

set -Eeuo pipefail

readonly REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
readonly COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
readonly ENV_FILE="${ENV_FILE:-.env.production}"
readonly BACKUPS_ROOT="${BACKUPS_ROOT:-$REPO_ROOT/backups}"
readonly DAILY_DIR="$BACKUPS_ROOT/diario"
readonly KEEP_DAYS="${KEEP_DAYS:-14}"

fail() {
  echo "$(date -Is) ERROR: $*" >&2
  exit 1
}

[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] && (( KEEP_DAYS >= 1 )) || fail "KEEP_DAYS debe ser un entero >= 1"
command -v docker >/dev/null 2>&1 || fail "Falta el comando docker"

cd "$REPO_ROOT"
[[ -f "$COMPOSE_FILE" ]] || fail "No existe $COMPOSE_FILE"
[[ -f "$ENV_FILE" ]] || fail "No existe $ENV_FILE"

compose=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$DAILY_DIR/$timestamp"
tmp="$target.incompleto"
mkdir -p "$tmp"

# Si algo falla, no dejar un backup a medias que parezca bueno
trap 'rm -rf "$tmp"' ERR

"${compose[@]}" exec -T postgres pg_dump -U proseguit -Fc --no-owner --no-privileges proseguit > "$tmp/postgres.dump"
[[ -s "$tmp/postgres.dump" ]] || fail "El dump de PostgreSQL quedó vacío"

"${compose[@]}" exec -T backend sh -c 'tar -C /app/backend/uploads -czf - .' > "$tmp/uploads.tar.gz"
[[ -s "$tmp/uploads.tar.gz" ]] || fail "El archivo de uploads quedó vacío"

mv "$tmp" "$target"
trap - ERR

echo "$(date -Is) Backup creado: $target ($(du -sh "$target" | cut -f1))"

# Rotación: borra sólo carpetas con nombre de backup diario (AAAAMMDDTHHMMSSZ) más viejas que KEEP_DAYS
find "$DAILY_DIR" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*T[0-9]*Z' -mtime "+$((KEEP_DAYS - 1))" -print -exec rm -rf {} + \
  | sed "s/^/$(date -Is) Borrado por antigüedad: /"
# Restos de corridas interrumpidas
find "$DAILY_DIR" -mindepth 1 -maxdepth 1 -type d -name '*.incompleto' -mmin +60 -exec rm -rf {} +

exit 0
