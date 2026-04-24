#!/usr/bin/env bash
# Semi-automated eval runner for progsu CRM ingestion.
# Runs Claude Code against each case and shape-diffs audit_log.
#
# Usage:
#   ./evals/run.sh                    # runs all cases against current DB
#   ./evals/run.sh 001 003            # runs specific case ids
#
# Requirements: claude CLI, psql, jq, yq. Reads DATABASE_URL from env.
#
# STATUS: skeleton — the shape-diff / scoring logic is stubbed. Finish when the
# case corpus grows past ~15 and manual review starts costing real time. See
# plans/09-feature-roadmap.md Lane D for the full design.

set -euo pipefail

CASES_DIR="$(dirname "$0")/cases"
RUNS_DIR="$(dirname "$0")/runs"
mkdir -p "$RUNS_DIR"

RUN_FILE="$RUNS_DIR/$(date -u +%Y%m%dT%H%M%SZ).jsonl"
echo "Run output: $RUN_FILE"

# Capture audit_log high-water mark before each case
hwm() { psql "$DATABASE_URL" -Atc "SELECT COALESCE(MAX(id), 0) FROM audit_log"; }

# Select cases
if [ "$#" -eq 0 ]; then
  files=("$CASES_DIR"/*.yaml)
else
  files=()
  for id in "$@"; do
    matches=("$CASES_DIR/$id"*.yaml)
    files+=("${matches[@]}")
  done
fi

for f in "${files[@]}"; do
  id=$(yq -r '.id' "$f")
  input=$(yq -r '.input' "$f")
  ambiguity=$(yq -r '.ambiguity_flag' "$f")

  echo ">>> $id"
  before=$(hwm)

  if [ "$ambiguity" = "true" ]; then
    # For ambiguity cases we just record that Claude was invoked and check whether
    # it wrote anything. Expected: refuse = no writes appeared in audit_log.
    claude --print "$input" > /dev/null || true
  else
    claude --print "$input" > /dev/null
  fi

  after=$(hwm)
  delta=$(psql "$DATABASE_URL" -Atc "
    SELECT jsonb_build_object(
      'ops', jsonb_agg(jsonb_build_object('op', op, 'table', table_name, 'cols', changed_cols))
    )
    FROM (SELECT * FROM audit_log WHERE id > $before AND id <= $after ORDER BY id) a
  ")

  expected=$(yq -o=json '.expected_ops' "$f")

  jq -cn --arg id "$id" --argjson actual "$delta" --argjson expected "$expected" \
    '{id: $id, actual: $actual, expected: $expected, ts: now|todate}' >> "$RUN_FILE"
done

echo "Wrote $RUN_FILE"
echo "Review deltas with: jq '.' $RUN_FILE"
