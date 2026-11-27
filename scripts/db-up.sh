#!/usr/bin/env bash
# Create (if needed) and start a private PostgreSQL cluster in ./.pgdata, create the
# database and apply db/migrations in order. Safe to run repeatedly.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

require_pg

[ "$(id -u)" != "0" ] || die "PostgreSQL refuses to run as root. Run this script as a regular user."

major="$("$PG_BIN/initdb" --version | grep -oE '[0-9]+' | head -1)"
[ "$major" -ge 13 ] || die "PostgreSQL 13 or newer is required (found $major)."

mkdir -p "$PG_ROOT"

if [ ! -f "$DATA_DIR/PG_VERSION" ]; then
  echo "Initializing cluster in $DATA_DIR"
  "$PG_BIN/initdb" -D "$DATA_DIR" -U "$DB_USER" -E UTF8 --locale=C --auth=trust >/dev/null
fi

if is_running; then
  port="$(cat "$PORT_FILE")"
  echo "PostgreSQL already running on port $port"
else
  port="$(free_port)"
  echo "Starting PostgreSQL on port $port"
  # TCP on loopback only; no unix socket, so deep repository paths are not a problem.
  "$PG_BIN/pg_ctl" -D "$DATA_DIR" -l "$LOG_FILE" -w \
    -o "-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null \
    || die "PostgreSQL did not start; see $LOG_FILE"
  echo "$port" > "$PORT_FILE"
fi

PSQL=("$(pg_tool psql)" -h 127.0.0.1 -p "$port" -U "$DB_USER" -v ON_ERROR_STOP=1 -q -X)

if [ "$("${PSQL[@]}" -d postgres -tAc "select 1 from pg_database where datname = '$DB_NAME'")" != "1" ]; then
  "$(pg_tool createdb)" -h 127.0.0.1 -p "$port" -U "$DB_USER" "$DB_NAME"
fi

"${PSQL[@]}" -d "$DB_NAME" -c \
  "set client_min_messages = warning; create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())"

for file in "$REPO_ROOT"/db/migrations/*.sql; do
  name="$(basename "$file")"
  applied="$("${PSQL[@]}" -d "$DB_NAME" -tAc "select 1 from schema_migrations where name = '$name'")"
  if [ "$applied" != "1" ]; then
    echo "Applying $name"
    # The migration and its bookkeeping row commit together.
    { cat "$file"; printf "\ninsert into schema_migrations (name) values ('%s');\n" "$name"; } \
      | "${PSQL[@]}" -d "$DB_NAME" --single-transaction -f -
  fi
done

echo "postgresql://$DB_USER@127.0.0.1:$port/$DB_NAME" > "$URL_FILE"
echo "Database ready: $(cat "$URL_FILE")"
