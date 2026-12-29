#!/bin/sh
# MODS: folder with playwright-core and @sparticuz/chromium. SHOTS: where pictures go. FB: the firebase command (version 14).
cd "$(dirname "$0")" && H=$(pwd) && mkdir -p "${W:=/tmp/gryft-emu}" && cp ../database.rules.json "$W/" && cd "$W" &&
echo '{"database":{"rules":"database.rules.json"},"emulators":{"auth":{"port":9099,"host":"127.0.0.1"},"database":{"port":9000,"host":"127.0.0.1"},"ui":{"enabled":false}}}' > firebase.json &&
"$FB" emulators:exec --project demo-gryft --only auth,database "node $H/rules.test.mjs > r.log 2>&1; node $H/pages.test.mjs core > a.log 2>&1 & node $H/pages.test.mjs lost > b.log 2>&1 & node $H/first.test.mjs > p.log 2>&1 & wait" > emu.log 2>&1
tail -n 1 r.log; echo '--- first page'; cat p.log; echo '--- core'; cat a.log; echo '--- lost signal'; cat b.log
