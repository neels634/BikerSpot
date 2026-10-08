import 'reflect-metadata'
import { createApp } from './app.factory'
import { loadEnv } from './config/env'

async function bootstrap() {
  const env = loadEnv()
  const app = await createApp(env)
  await app.listen(env.PORT)
}

bootstrap().catch((err: unknown) => {
  // Config errors list variable names only; nothing secret is printed.
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
