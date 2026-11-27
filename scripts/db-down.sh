#!/usr/bin/env bash
# Stop the private PostgreSQL cluster. Data in ./.pgdata is kept.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

require_pg

if is_running; then
  "$PG_BIN/pg_ctl" -D "$DATA_DIR" -m fast -w stop >/dev/null
  echo "PostgreSQL stopped"
else
  echo "PostgreSQL is not running"
fi
rm -f "$URL_FILE" "$PORT_FILE"
