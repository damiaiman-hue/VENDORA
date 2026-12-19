#!/usr/bin/env bash
# Runs schema.sql plus the rule tests on a throw-away local PostgreSQL database.
# Usage: PGHOST=/path/to/socket PGPORT=5499 PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")"
psql -q -v ON_ERROR_STOP=1 -c 'drop database if exists vendora_test' -c 'create database vendora_test'
export PGDATABASE=vendora_test
psql -q -v ON_ERROR_STOP=1 -f stub_supabase.sql
psql -q -v ON_ERROR_STOP=1 -f ../schema.sql >/dev/null 2>&1 || { echo 'schema.sql failed'; psql -q -v ON_ERROR_STOP=1 -f ../schema.sql 2>&1 | grep -i error; exit 1; }
psql -q -v ON_ERROR_STOP=1 -f ../schema.sql >/dev/null 2>&1 && echo 'schema.sql can be re-run safely'
psql -v ON_ERROR_STOP=1 -f rules.test.sql 2>&1 | grep -v '^$'
