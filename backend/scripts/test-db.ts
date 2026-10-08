/**
 * Throwaway PostgreSQL for the e2e suite. Started by test/global-setup.ts as a child process
 * (embedded-postgres is ESM-only, so it is kept out of Jest's CommonJS runtime).
 *
 * Prints `READY <connection-url>` once accepting connections, then stops and deletes its data
 * when stdin closes or receives "stop". Using stdin (not signals) keeps shutdown reliable on Windows.
 */
import EmbeddedPostgres from 'embedded-postgres'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const port = Number(process.argv[2] ?? 54330)
const password = randomBytes(16).toString('hex')
const dir = mkdtempSync(join(tmpdir(), 'bikerspot-e2e-'))

async function main() {
  const pg = new EmbeddedPostgres({ databaseDir: dir, port, user: 'postgres', password, persistent: false, onLog: () => {}, onError: () => {} })
  await pg.initialise()
  await pg.start()
  await pg.createDatabase('bikerspot_e2e')
  process.stdout.write(`READY postgresql://postgres:${password}@localhost:${port}/bikerspot_e2e?schema=public\n`)

  let stopping = false
  const stop = async () => {
    if (stopping) return
    stopping = true
    try {
      await pg.stop()
    } finally {
      rmSync(dir, { recursive: true, force: true })
      process.exit(0)
    }
  }
  process.stdin.on('data', (d) => d.toString().includes('stop') && void stop())
  process.stdin.on('end', () => void stop())
}

main().catch((e) => {
  console.error(e)
  rmSync(dir, { recursive: true, force: true })
  process.exit(1)
})
