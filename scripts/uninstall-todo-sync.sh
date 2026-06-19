#!/usr/bin/env bash
#
# uninstall-todo-sync.sh — unload + remove the dailydash todo-sync LaunchAgent.
set -euo pipefail

LABEL="com.dailydash.todosync"
PLIST="$HOME/Library/LaunchAgents/${LABEL}.plist"

# Ignore "Could not find specified service" / "not loaded" errors.
launchctl unload "$PLIST" 2>/dev/null || true

rm -f "$PLIST"

echo "Uninstalled LaunchAgent: ${LABEL}"
echo "  removed: ${PLIST}"
echo "  note: log files and ~/.config/dailydash/todo-sync-state.json were left in place"
