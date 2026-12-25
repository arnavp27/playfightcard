#!/bin/sh
# Check the game balance after changing data/stats.json.   Usage: tools/simulate.sh [games]
cd "$(dirname "$0")/.." || exit 1
exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tools/simulate.js -- "${1:-6000}"
