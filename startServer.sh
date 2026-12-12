#!/bin/bash

cd "$(dirname "$0")"

# Stop a server that is still running from before, so you always get the current version of server.cjs
fuser -k 4567/tcp 2>/dev/null && sleep 0.5

node server.cjs &

sleep 1

xdg-open "http://localhost:4567"
