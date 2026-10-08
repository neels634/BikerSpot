import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'

declare global {
  var __E2E_DB__: ChildProcess | undefined
}

const root = join(__dirname, '..')

/** Starts a throwaway PostgreSQL, applies every migration to it, and exposes DATABASE_URL to the tests. */
export default async function globalSetup() {
  const port = 54330 + Math.floor(Math.random() * 400)
  const child = spawn(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), join(root, 'scripts/test-db.ts'), String(port)], {
    cwd: root,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  globalThis.__E2E_DB__ = child

  const url = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Test database did not start within 90s')), 90_000)
    let buf = ''
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString()
      const m = buf.match(/READY (\S+)/)
      if (m) {
        clearTimeout(timer)
        resolve(m[1])
      }
    })
    child.on('exit', (code) => reject(new Error(`Test database exited early (${code})`)))
  })

  process.env.DATABASE_URL = url
  execFileSync(process.execPath, [join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  })
}
