export default async function globalTeardown() {
  const child = globalThis.__E2E_DB__
  if (!child || child.exitCode !== null) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill()
      resolve()
    }, 20_000)
    child.on('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    child.stdin!.write('stop\n')
    child.stdin!.end()
  })
}
