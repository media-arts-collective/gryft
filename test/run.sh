#!/bin/sh
# The rules against Google's own emulator. FB: the firebase command (version 14).
cd "$(dirname "$0")" && H=$(pwd) && mkdir -p "${W:=/tmp/gryft-emu}" && cp ../database.rules.json "$W/" && cd "$W" &&
echo '{"database":{"rules":"database.rules.json"},"emulators":{"auth":{"port":9099,"host":"127.0.0.1"},"database":{"port":9000,"host":"127.0.0.1"},"ui":{"enabled":false}}}' > firebase.json &&
"$FB" emulators:exec --project demo-gryft --only auth,database "node $H/rules.test.mjs"
