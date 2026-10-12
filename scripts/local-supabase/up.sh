#!/bin/bash
# Throwaway local Supabase for testing when supabase.co (and Docker) aren't available, e.g. in cloud sessions.
# Runs the real Supabase pieces: Postgres 16 (:54322), PostgREST (:3000), Supabase Auth (:9999) and Supabase Storage
# (:5000, files kept in /tmp/bikerspot-storage), fronted by a small proxy on :54321 that serves /rest/v1, /auth/v1 and
# /storage/v1 like a hosted project URL. Storage needs Node 24, so the first run downloads Node 24 and builds Storage.
# Emails (sign-up confirmations, password resets) go to a local sink and are saved in /tmp/bikerspot-mail/*.eml.
# Needs: PostgreSQL 16 server binaries, a `postgres` OS user, node, curl, and root (to run Postgres as `postgres`).
# On first start it applies supabase/migrations and supabase/seed.sql. Email sign-ups are auto-confirmed.
# Usage: scripts/local-supabase/up.sh   (then use the printed VITE_* values in .env.local)
#        scripts/local-supabase/up.sh --reset   (wipe the database first)
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
BIN=$HERE/.bin; PG=/usr/lib/postgresql/16/bin; DATA=/tmp/bikerspot-pgdata
SECRET=super-secret-jwt-token-with-at-least-32-characters-long
PSQL="psql -h /tmp -p 54322 -U postgres -v ON_ERROR_STOP=1 -q"

# Stop services from a previous run (tracked by pid files).
for n in auth rest proxy mail storage; do [ -f /tmp/bikerspot-$n.pid ] && kill "$(cat /tmp/bikerspot-$n.pid)" 2>/dev/null || true; rm -f /tmp/bikerspot-$n.pid; done
pkill -f "[s]torage-src/dist/start/server.js" 2>/dev/null || true
sleep 1
if [ "$1" = "--reset" ] && [ -d $DATA ]; then su postgres -c "$PG/pg_ctl -D $DATA stop -m fast" >/dev/null 2>&1 || true; rm -rf $DATA /tmp/bikerspot-storage; fi

if [ ! -x $BIN/postgrest ]; then
  mkdir -p $BIN
  curl -sSL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar -xJ -C $BIN
  curl -sSL https://github.com/supabase/auth/releases/download/v2.177.0/auth-v2.177.0-x86.tar.gz | tar -xz -C $BIN
fi

if [ ! -f $BIN/storage-src/dist/start/server.js ]; then
  echo "Building Supabase Storage (first run only)…"
  NODE24=$(curl -sSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -o 'node-v24[0-9.]*-linux-x64.tar.xz' | head -1)
  [ -x $BIN/node24/bin/node ] || { curl -sSL https://nodejs.org/dist/latest-v24.x/$NODE24 | tar -xJ -C $BIN && mv $BIN/${NODE24%.tar.xz} $BIN/node24; }
  [ -d $BIN/storage-src ] || git clone -q --depth 1 --branch v1.81.0 https://github.com/supabase/storage $BIN/storage-src
  (cd $BIN/storage-src && export PATH=$BIN/node24/bin:$PATH && npm ci --ignore-scripts --no-audit --no-fund >/dev/null && npm rebuild fs-xattr >/dev/null && npm run build >/dev/null)
fi

fresh=0
if [ ! -d $DATA ]; then
  fresh=1; mkdir -p $DATA && chown postgres $DATA
  su postgres -c "$PG/initdb -D $DATA -U postgres --auth=trust >/dev/null"
fi
su postgres -c "$PG/pg_ctl -D $DATA -o '-p 54322 -k /tmp' -l /tmp/bikerspot-pg.log start" >/dev/null 2>&1 || true
for i in $(seq 1 20); do $PSQL -c 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
[ $fresh = 1 ] && $PSQL -f $HERE/roles.sql

export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:54322/postgres" GOTRUE_JWT_SECRET=$SECRET \
  GOTRUE_SITE_URL=http://localhost:5173 API_EXTERNAL_URL=http://localhost:54321/auth/v1 GOTRUE_API_HOST=127.0.0.1 PORT=9999 \
  GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
  GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_DISABLE_SIGNUP=false GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2500 GOTRUE_SMTP_ADMIN_EMAIL=admin@localhost \
  GOTRUE_URI_ALLOW_LIST='http://localhost:5173/**' GOTRUE_SMTP_MAX_FREQUENCY=1s GOTRUE_RATE_LIMIT_EMAIL_SENT=1000
nohup node $HERE/mailsink.mjs > /tmp/bikerspot-mail.log 2>&1 < /dev/null &
echo $! > /tmp/bikerspot-mail.pid
# Auth reads its migrations from ./migrations, so start it from $BIN.
cd $BIN
nohup ./auth > /tmp/bikerspot-auth.log 2>&1 < /dev/null &
echo $! > /tmp/bikerspot-auth.pid
cd "$ROOT"
# Auth creates the auth schema (and auth.uid()) on start; the app migrations depend on it.
WANT=$(ls $BIN/migrations/*.up.sql | wc -l)
for i in $(seq 1 60); do [ "$($PSQL -tAc "select count(*) from auth.schema_migrations" 2>/dev/null)" -ge "$WANT" ] 2>/dev/null && break; sleep 0.5; done
# Storage creates the storage schema on start; migrations add buckets and policies to it.
mkdir -p /tmp/bikerspot-storage
(cd $BIN/storage-src && env -i PATH=$BIN/node24/bin:/usr/bin:/bin HOME=$HOME NODE_ENV=production LOG_LEVEL=warn \
  SERVER_HOST=127.0.0.1 SERVER_PORT=5000 SERVER_ADMIN_PORT=5001 SERVER_REGION=local AUTH_JWT_SECRET=$SECRET AUTH_JWT_ALGORITHM=HS256 \
  DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres DB_INSTALL_ROLES=true DB_ANON_ROLE=anon DB_SERVICE_ROLE=service_role \
  DB_AUTHENTICATED_ROLE=authenticated DB_SUPER_USER=postgres STORAGE_BACKEND=file STORAGE_FILE_BACKEND_PATH=/tmp/bikerspot-storage \
  STORAGE_S3_BUCKET=local TENANT_ID=local FILE_SIZE_LIMIT=52428800 IMAGE_TRANSFORMATION_ENABLED=false PG_QUEUE_ENABLE=false \
  RATE_LIMITER_ENABLED=false OTEL_METRICS_ENABLED=false PROMETHEUS_METRICS_ENABLED=false \
  nohup node dist/start/server.js > /tmp/bikerspot-storage.log 2>&1 < /dev/null & echo $! > /tmp/bikerspot-storage.pid)
for i in $(seq 1 120); do $PSQL -tAc "select 1 from storage.buckets limit 1" >/dev/null 2>&1 && curl -sf http://127.0.0.1:5000/status >/dev/null 2>&1 && break; sleep 0.5; done

if [ $fresh = 1 ]; then
  for f in "$ROOT"/supabase/migrations/*.sql; do $PSQL -f "$f"; done
  $PSQL -f "$ROOT/supabase/seed.sql"
fi

PGRST_DB_URI="postgres://authenticator:postgres@127.0.0.1:54322/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
  PGRST_JWT_SECRET=$SECRET PGRST_SERVER_PORT=3000 nohup $BIN/postgrest > /tmp/bikerspot-rest.log 2>&1 < /dev/null &
echo $! > /tmp/bikerspot-rest.pid
nohup node $HERE/proxy.mjs > /tmp/bikerspot-proxy.log 2>&1 < /dev/null &
echo $! > /tmp/bikerspot-proxy.pid
sleep 2

ANON=$(node -e "
const c=require('crypto'),s='$SECRET',b=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const h=b({alg:'HS256',typ:'JWT'}),p=b({role:'anon',iss:'supabase',iat:1,exp:4102444800})
console.log(h+'.'+p+'.'+c.createHmac('sha256',s).update(h+'.'+p).digest('base64url'))")
echo "Local Supabase is up."
echo "VITE_SUPABASE_URL=http://localhost:54321"
echo "VITE_SUPABASE_ANON_KEY=$ANON"
