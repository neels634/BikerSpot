import { existsSync } from 'node:fs'
import { z } from 'zod'

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// connection string'),
    SESSION_SECRET: z.string().min(32, 'must be at least 32 characters'),
    FRONTEND_URL: z.url(),
    API_URL: z.url().optional(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    SWAGGER_ENABLED: bool.optional(),
    /** Set when running behind a reverse proxy / load balancer so client IPs are read from X-Forwarded-For. */
    TRUST_PROXY: bool.default(false),
    /** Escape hatch for private networks where the DB has no TLS. Never set this on a public network. */
    DATABASE_SSL_DISABLED: bool.default(false),

    // ---- Sessions & auth hardening ----
    /** Absolute session lifetime (refresh never extends past it). */
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    /** Sliding inactivity timeout. */
    SESSION_IDLE_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    /** Secure cookies (HTTPS only). Defaults to true in production. */
    COOKIE_SECURE: bool.optional(),
    /** Requests per minute per IP across the API. */
    RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(300),
    /** Requests per minute per IP on login / register / refresh. */
    AUTH_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(10),
    /** Failed logins for one username before it is locked. */
    LOGIN_MAX_FAILURES: z.coerce.number().int().min(1).max(50).default(5),
    LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return
    if (!env.DATABASE_SSL_DISABLED && !/[?&]sslmode=(require|verify-ca|verify-full)/.test(env.DATABASE_URL)) {
      ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'production requires sslmode=require (or verify-ca / verify-full)' })
    }
    if (env.COOKIE_SECURE === false) {
      ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'cookies must be Secure in production' })
    }
    if (!env.FRONTEND_URL.startsWith('https://')) {
      ctx.addIssue({ code: 'custom', path: ['FRONTEND_URL'], message: 'production requires an https:// origin' })
    }
  })
  .transform((env) => ({
    ...env,
    SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
    COOKIE_SECURE: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
  }))

export type Env = z.infer<typeof schema>

/**
 * Validates process environment at startup. Fails fast with variable names only (never values,
 * so secrets cannot leak into logs).
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env, envFile = '.env'): Env {
  if (source === process.env && envFile && existsSync(envFile) && process.env.NODE_ENV !== 'production') {
    process.loadEnvFile(envFile) // does not override variables already set
  }
  const parsed = schema.safeParse(source)
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`)
  }
  return parsed.data
}

export const APP_ENV = Symbol('APP_ENV')
