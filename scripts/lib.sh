#!/usr/bin/env bash
# Shared settings for the db-*.sh scripts. Source this file; do not run it.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_ROOT="$REPO_ROOT/.pgdata"
DATA_DIR="$PG_ROOT/data"
LOG_FILE="$PG_ROOT/postgres.log"
PORT_FILE="$PG_ROOT/port"
URL_FILE="$PG_ROOT/database-url"
DB_USER="engine"
DB_NAME="jobengine"
BASE_PORT="${PGENGINE_PORT:-54329}"

die() {
  echo "error: $*" >&2
  exit 1
}

# PostgreSQL binaries: pg_config --bindir, then PATH, then the Debian/Ubuntu layout.
find_pg_bin() {
  local dir
  if command -v pg_config >/dev/null 2>&1; then
    dir="$(pg_config --bindir)"
    if [ -x "$dir/pg_ctl" ] && [ -x "$dir/initdb" ]; then
      echo "$dir"
      return
    fi
  fi
  if command -v pg_ctl >/dev/null 2>&1 && command -v initdb >/dev/null 2>&1; then
    dirname "$(command -v pg_ctl)"
    return
  fi
  for dir in $(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -rV); do
    if [ -x "$dir/pg_ctl" ] && [ -x "$dir/initdb" ]; then
      echo "$dir"
      return
    fi
  done
  die "PostgreSQL server binaries (initdb, pg_ctl) not found. Install PostgreSQL 13+ or add its bin directory to PATH."
}

require_pg() {
  PG_BIN="$(find_pg_bin)" || exit 1
  local tool
  for tool in initdb pg_ctl psql createdb; do
    [ -x "$PG_BIN/$tool" ] || command -v "$tool" >/dev/null 2>&1 || die "$tool not found"
  done
}

# Path of a client tool: next to the server binaries, otherwise from PATH.
pg_tool() {
  if [ -x "$PG_BIN/$1" ]; then
    echo "$PG_BIN/$1"
  else
    command -v "$1"
  fi
}

is_running() {
  [ -f "$DATA_DIR/PG_VERSION" ] && "$PG_BIN/pg_ctl" -D "$DATA_DIR" status >/dev/null 2>&1
}

port_in_use() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

free_port() {
  local port
  for port in $(seq "$BASE_PORT" "$((BASE_PORT + 100))"); do
    if ! port_in_use "$port"; then
      echo "$port"
      return
    fi
  done
  die "no free port found from $BASE_PORT"
}
