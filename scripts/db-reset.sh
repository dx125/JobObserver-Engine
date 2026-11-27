#!/usr/bin/env bash
# Delete the private cluster and create it again with all migrations.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

bash "$REPO_ROOT/scripts/db-down.sh"
rm -rf "$PG_ROOT"
bash "$REPO_ROOT/scripts/db-up.sh"
