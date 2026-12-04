#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo 'Python 3.9 or newer is required. Install Python, then reopen this launcher.'
  read -r answer
  exit 1
fi
python3 -m ocs.server
result=$?
if [ "$result" -ne 0 ]; then
  echo 'The app could not start. The error is shown above. Press Return to close.'
  read -r answer
fi
exit "$result"
