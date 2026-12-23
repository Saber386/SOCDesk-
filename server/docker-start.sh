#!/bin/sh
set -e

# Each installation gets its own signing secret, kept across restarts.
if [ -z "$JWT_SECRET" ]; then
  [ -s /data/jwt-secret ] || node -e 'process.stdout.write(require("crypto").randomBytes(48).toString("hex"))' > /data/jwt-secret
  JWT_SECRET="$(cat /data/jwt-secret)"
  export JWT_SECRET
fi

# The database needs a moment on first start.
tries=0
until npm run db:deploy; do
  tries=$((tries + 1))
  [ "$tries" -lt 30 ] || exit 1
  sleep 2
done

npm run db:seed
exec node --import tsx src/server.js
