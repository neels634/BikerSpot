/**
 * Local PostgreSQL for development and tests, with no system install.
 * Runs a real PostgreSQL server from node_modules (embedded-postgres), data in backend/.pgdata.
 *
 *   npm run db:start      # start (Ctrl+C to stop)
 *
 * Creates the `bikerspot` role plus `bikerspot_dev` and `bikerspot_test` databases on first run.
 * Production never uses this: point DATABASE_URL at a managed PostgreSQL instead.
 */
import EmbeddedPostgres from 'embedded-postgres'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

if (existsSync('.env')) process.loadEnvFile('.env')

const port = Number(process.env.DEV_DB_PORT ?? 54329)
const appPassword = process.env.DEV_DB_PASSWORD
if (!appPassword) {
  console.error('DEV_DB_PASSWORD is not set in backend/.env')
  process.exit(1)
}
const dir = join(process.cwd(), '.pgdata')
const fresh = !existsSync(join(dir, 'PG_VERSION'))

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    port,
    user: 'postgres',
    password: appPassword!, // superuser password = same local secret; never used by the app
    authMethod: 'scram-sha-256',
    persistent: true,
    onLog: () => {},
    onError: (e: unknown) => console.error('[postgres]', e),
  })
  if (fresh) await pg.initialise()
  await pg.start()

  const admin = pg.getPgClient()
  await admin.connect()
  const role = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = 'bikerspot'")
  if (!role.rowCount) {
    // The app role owns its databases (needed for migrations) but is not a superuser.
    await admin.query(`CREATE ROLE bikerspot LOGIN PASSWORD '${appPassword!.replace(/'/g, "''")}' NOSUPERUSER NOCREATEROLE CREATEDB`)
  }
  for (const db of ['bikerspot_dev', 'bikerspot_test']) {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [db])
    if (!exists.rowCount) await admin.query(`CREATE DATABASE ${db} OWNER bikerspot`)
  }
  await admin.end()

  console.log(`PostgreSQL ${fresh ? 'initialised and ' : ''}running on localhost:${port} (databases: bikerspot_dev, bikerspot_test). Ctrl+C to stop.`)
  const stop = async () => {
    await pg.stop()
    process.exit(0)
  }
  process.on('SIGINT', () => void stop())
  process.on('SIGTERM', () => void stop())
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
