#!/usr/bin/env bash
#
# install-todo-sync.sh — generate + load the dailydash todo-sync LaunchAgent.
#
# Creates ~/Library/LaunchAgents/com.dailydash.todosync.plist that runs
# server/tools/todo-sync.ts headlessly via the repo's local tsx:
#   - twice daily at 07:00 and 13:00 (StartCalendarInterval)
#   - on file change to config.json + each project's .planning dir (WatchPaths)
# RunAtLoad is false so install does NOT trigger an immediate sync.
#
# The hash-gate inside todo-sync.ts ensures WatchPaths storms don't trigger
# repeated synthesis — Claude is only called when a project's inputs changed.
# Default synthesizer is claude-code (Max OAuth, no API billing).
#
# Re-running this script regenerates and reloads the plist (idempotent).
set -euo pipefail

# ─── Resolve absolute paths ──────────────────────────────────────────────────
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_DIR="${DAILYDASH_CONFIG_DIR:-$HOME/.config/dailydash}"
CONFIG_JSON="$CONFIG_DIR/config.json"

LABEL="com.dailydash.todosync"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"
OUT_LOG="$CONFIG_DIR/todo-sync.out.log"
ERR_LOG="$CONFIG_DIR/todo-sync.err.log"

SCRIPT_PATH="$REPO_ROOT/server/tools/todo-sync.ts"
if [[ ! -f "$SCRIPT_PATH" ]]; then
  echo "error: cannot find $SCRIPT_PATH" >&2
  exit 1
fi

# ─── Resolve absolute node + tsx (launchd has a minimal PATH) ─────────────────
NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  echo "error: 'node' not found on PATH — install Node.js first" >&2
  exit 1
fi

# Prefer the repo's local tsx binary; fall back to a global one.
TSX_BIN=""
for candidate in \
  "$REPO_ROOT/node_modules/.bin/tsx" \
  "$REPO_ROOT/server/node_modules/.bin/tsx"; do
  if [[ -x "$candidate" ]]; then
    TSX_BIN="$candidate"
    break
  fi
done
if [[ -z "$TSX_BIN" ]]; then
  TSX_BIN="$(command -v tsx || true)"
fi
if [[ -z "$TSX_BIN" ]]; then
  echo "error: 'tsx' not found (looked in node_modules/.bin and PATH)" >&2
  echo "       run 'npm install' in the repo root first" >&2
  exit 1
fi

# ─── Resolve absolute claude binary (default synthesizer is claude-code) ───────
# The headless tool runs `claude -p` via DAILYDASH_CLAUDE_BIN. launchd has a
# minimal PATH, so resolve the absolute path here. The claude-code path uses the
# Max subscription via OAuth in ~/.claude — NO Anthropic API billing — so the
# plist carries the binary path but never sets the Anthropic API-key env var
# (setting it would silently route to API billing — T-rhp-01).
CLAUDE_BIN="$(command -v claude || true)"
if [[ -z "$CLAUDE_BIN" ]]; then
  echo "error: 'claude' not found on PATH — install/login to Claude Code first" >&2
  exit 1
fi

# ─── Read projectDirs from config.json with a JSON-aware reader ────────────────
# Use node (always present here) to parse — never hand-parse JSON with grep.
PROJECT_DIRS=()
if [[ -f "$CONFIG_JSON" ]]; then
  while IFS= read -r dir; do
    [[ -n "$dir" ]] && PROJECT_DIRS+=("$dir")
  done < <("$NODE_BIN" -e '
    try {
      const fs = require("fs");
      const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      const dirs = Array.isArray(cfg.projectDirs) ? cfg.projectDirs : [];
      for (const d of dirs) if (typeof d === "string" && d) console.log(d);
    } catch (e) { /* degrade: no projectDirs */ }
  ' "$CONFIG_JSON")
else
  echo "note: $CONFIG_JSON not found — WatchPaths will watch config dir only" >&2
fi

mkdir -p "$(dirname "$PLIST")"
mkdir -p "$CONFIG_DIR"

# ─── Build WatchPaths entries (config.json + each project's .planning dir) ─────
WATCH_ENTRIES=""
WATCH_ENTRIES+="    <string>${CONFIG_JSON}</string>"$'\n'
for dir in "${PROJECT_DIRS[@]}"; do
  WATCH_ENTRIES+="    <string>${dir}/.planning</string>"$'\n'
done

# ─── EnvironmentVariables ─────────────────────────────────────────────────────
# Always emit the dict: DAILYDASH_CLAUDE_BIN is always resolved at this point.
# Conditionally include DAILYDASH_CONFIG_DIR only when it was set in the env.
# The Anthropic API-key env var is never set here — the default claude-code path
# uses Max OAuth, and setting it would silently route to API billing (T-rhp-01).
CONFIG_DIR_ENTRY=""
if [[ -n "${DAILYDASH_CONFIG_DIR:-}" ]]; then
  CONFIG_DIR_ENTRY=$'\n'"    <key>DAILYDASH_CONFIG_DIR</key>"$'\n'"    <string>${DAILYDASH_CONFIG_DIR}</string>"
fi
ENV_BLOCK=$(cat <<ENVEOF
  <key>EnvironmentVariables</key>
  <dict>
    <key>DAILYDASH_CLAUDE_BIN</key>
    <string>${CLAUDE_BIN}</string>${CONFIG_DIR_ENTRY}
  </dict>
ENVEOF
)

# ─── Write the plist ──────────────────────────────────────────────────────────
cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${TSX_BIN}</string>
    <string>${SCRIPT_PATH}</string>
  </array>
${ENV_BLOCK}
  <key>StartCalendarInterval</key>
  <array>
    <dict>
      <key>Hour</key>
      <integer>7</integer>
      <key>Minute</key>
      <integer>0</integer>
    </dict>
    <dict>
      <key>Hour</key>
      <integer>13</integer>
      <key>Minute</key>
      <integer>0</integer>
    </dict>
  </array>
  <key>WatchPaths</key>
  <array>
${WATCH_ENTRIES}  </array>
  <key>RunAtLoad</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${OUT_LOG}</string>
  <key>StandardErrorPath</key>
  <string>${ERR_LOG}</string>
</dict>
</plist>
PLISTEOF

# ─── (Re)load the LaunchAgent ─────────────────────────────────────────────────
launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"

echo "Installed LaunchAgent: ${PLIST}"
echo "  synthesizer: claude-code (default) — claude bin: ${CLAUDE_BIN}"
echo "  schedule:  07:00 and 13:00 daily, plus on-change of watched paths"
echo "  watching:  ${CONFIG_JSON}"
for dir in "${PROJECT_DIRS[@]}"; do
  echo "             ${dir}/.planning"
done
echo "  stdout:    ${OUT_LOG}"
echo "  stderr:    ${ERR_LOG}"
echo "Uninstall with: scripts/uninstall-todo-sync.sh"
