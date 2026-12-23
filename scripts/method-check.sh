#!/usr/bin/env bash
# Runs the development roles, then the confirmation roles only if the pass rule holds.
# Safe to repeat: finished steps are read from the logs, not paid for again.
set -uo pipefail
cd "$(dirname "$0")/.."
dev=(runs/site-reliability-engineer-a.jsonl runs/paediatric-nurse-a.jsonl runs/customer-success-manager-a.jsonl)
npm run -s engine -- --resume "${dev[0]}" --resume "${dev[1]}" --resume "${dev[2]}" --write gemini-3.5-flash-lite --attempts 10 || exit 1
npx tsx scripts/pass-rule.ts "${dev[@]}" || { echo "Development roles did not pass. Confirmation not started."; exit 1; }

confirm() { # slug, role, control, control
  local log; log=$(ls runs/"$1"-a-*.jsonl 2>/dev/null | head -1)
  if [ -n "$log" ]; then npm run -s engine -- --resume "$log" --attempts 10
  else npm run -s engine -- --role "$2" --control "$3" --control "$4" --attempts 10; fi
}
# One after the other: they share a per-minute limit, so running together saves nothing.
confirm structural-engineer "Structural Engineer" "What is your greatest weakness?" "Where do you see yourself in five years?"
confirm restaurant-head-chef "Restaurant Head Chef" "How would your friends describe you?" "What motivates you?"
npx tsx scripts/pass-rule.ts runs/structural-engineer-a-*.jsonl runs/restaurant-head-chef-a-*.jsonl
