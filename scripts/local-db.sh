#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if command -v pg_ctl >/dev/null; then
  bin="$(command -v pg_ctl)"
  bin="$(dirname "$bin")"
elif command -v brew >/dev/null; then
  bin="$(brew --prefix postgresql@16)/bin"
else
  echo "Install PostgreSQL 16 or point DATABASE_URL at an existing PostgreSQL instance."
  exit 1
fi
dir="${BASSNIFF_DB_DIR:-$PWD/.bassniff-db}"
port="${BASSNIFF_DB_PORT:-55437}"
name="${BASSNIFF_DB_NAME:-bassniff}"
if [[ ! "$port" =~ ^[0-9]{1,5}$ || ! "$name" =~ ^[a-zA-Z_][a-zA-Z_0-9]*$ ]]; then
  echo "Port atau nama database demo tidak valid." >&2
  exit 1
fi
if [[ ! -f "$dir/PG_VERSION" ]]; then
  mkdir -p "$dir"
  "$bin/initdb" -D "$dir" -U bassniff --auth-local=trust --auth-host=scram-sha-256 --no-locale --encoding=UTF8
  # Permit local demo connections over loopback only.
  printf '%s\n' 'host all bassniff 127.0.0.1/32 trust' > "$dir/pg_hba.conf"
fi
if ! "$bin/pg_ctl" -D "$dir" status >/dev/null; then
  "$bin/pg_ctl" -D "$dir" -l "$dir/server.log" -o "-h 127.0.0.1 -p $port -k /tmp" -w start
fi
if [[ "$("$bin/psql" -h 127.0.0.1 -p "$port" -U bassniff -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='$name'")" != 1 ]]; then
  "$bin/createdb" -h 127.0.0.1 -p "$port" -U bassniff "$name"
fi
