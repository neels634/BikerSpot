import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

// Load backend/.env for local CLI use. In production the variables come from the environment.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
})
