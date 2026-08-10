#!/usr/bin/env bash
# Automated chaos drop security + smoke guards for CI.
set -euo pipefail

fail() { echo "::error::$1"; exit 1; }
warn() { echo "::warning::$1"; }

echo "== Chaos security / bug guards =="

# Essential files
test -f index.html || fail "missing index.html"
test -f js/main.js || fail "missing js/main.js"
test -f js/chaos.js || fail "missing js/chaos.js"
test -f server/index.js || fail "missing server/index.js"
grep -q 'js/main.js' index.html || fail "index.html must load main.js"
grep -q 'initChaosBoard' js/main.js || fail "main.js must init chaos board"
grep -q '/api/health' server/index.js || fail "server must expose /api/health"
grep -q 'X-Chaos-Secret' server/index.js || fail "internal drops must require X-Chaos-Secret"
grep -q 'escapeHtml' js/chaos.js || fail "chaos board must escape HTML"

# Typing/spaces fix must remain (game keys ignore text fields)
grep -q 'textarea' js/game.js || fail "game.js must ignore keys while typing in textarea/input"

# Secrets must not appear in client bundles / committed env files
if git ls-files | grep -E '(^|/)\.env$' >/dev/null; then
  fail ".env files must not be committed"
fi
if git ls-files | grep -E '(^|/)\.env\.[^/]+$' | grep -v '\.env\.example$' >/dev/null; then
  fail "non-example .env.* files must not be committed"
fi

# Dangerous patterns in browser JS
for f in js/*.js; do
  if grep -nE '\\beval\\s*\\(|new Function\\s*\\(|document\\.write\\s*\\(' "$f" >/dev/null; then
    fail "dangerous eval/document.write in $f"
  fi
done

# Client must not reference internal secret name as a value source
if grep -nE 'CHAOS_INTERNAL_SECRET|FLY_API_TOKEN|CURSOR_API_KEY' js/*.js >/dev/null; then
  # ads-config mentioning public ad keys is fine; secret *names* in client are not
  fail "client JS must not reference deploy/secret env names"
fi

# Server syntax
node --check server/index.js
node --check server/db.js
for f in js/*.js; do
  node --check "$f"
done

# PR body markers when provided by CI
if [[ -n "${CHAOS_PR_BODY:-}" ]]; then
  echo "$CHAOS_PR_BODY" | grep -qi 'CHAOS_QA_PASS:\\s*yes' || fail "PR body missing CHAOS_QA_PASS: yes"
  echo "$CHAOS_PR_BODY" | grep -qi 'CHAOS_SECURITY_PASS:\\s*yes' || fail "PR body missing CHAOS_SECURITY_PASS: yes"
  echo "$CHAOS_PR_BODY" | grep -qi 'CHAOS_SUMMARY:' || warn "PR body missing CHAOS_SUMMARY"
fi

echo "Chaos security/bug guards OK"
