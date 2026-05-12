#!/usr/bin/env bash

URL="http://localhost:5678"

if command -v xdg-open &>/dev/null; then
  xdg-open "$URL"
elif command -v open &>/dev/null; then
  open "$URL"
else
  echo "Open in browser: $URL"
fi
