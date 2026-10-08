import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { createApp } from '../src/app.factory'
import { loadEnv, type Env } from '../src/config/env'

export const TEST_ORIGIN = 'http://localhost:5173'

/** Env for e2e runs: real database from global-setup, no .env file, quiet logs. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv(
    {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL!,
      SESSION_SECRET: 'e2e-session-secret-that-is-long-enough-1234567890',
      FRONTEND_URL: TEST_ORIGIN,
      LOG_LEVEL: 'silent',
      SWAGGER_ENABLED: 'true',
      // Many requests come from one test IP; the rate-limit test boots its own app with low limits.
      RATE_LIMIT_PER_MIN: '100000',
      AUTH_RATE_LIMIT_PER_MIN: '100000',
      ...overrides,
    },
    '',
  )
}

export async function bootApp(overrides?: Record<string, string>): Promise<NestExpressApplication> {
  const app = await createApp(testEnv(overrides))
  await app.init()
  return app
}

let n = 0
/** Unique, valid username per call so tests never collide in the shared e2e database. */
export const uname = (prefix = 'rider') => `${prefix}_${Date.now().toString(36)}${(n++).toString(36)}`.slice(0, 30)
export const STRONG_PASSWORD = 'Ghats&Coast2026'

/**
 * A cookie-keeping client that behaves like the browser app: fetches a CSRF token first and sends it
 * (plus the frontend Origin) on every state-changing request.
 */
export async function browser(app: NestExpressApplication) {
  const agent = request.agent(app.getHttpServer())
  const res = await agent.get('/api/auth/csrf').expect(200)
  let csrf = (res.body as { data: { csrfToken: string } }).data.csrfToken
  const send = (method: 'post' | 'put' | 'patch' | 'delete', url: string, body?: object) =>
    agent[method](url).set('Origin', TEST_ORIGIN).set('X-CSRF-Token', csrf).send(body)
  return {
    agent,
    get: (url: string) => agent.get(url),
    post: async (url: string, body?: object) => {
      const r = await send('post', url, body)
      const t = (r.body as { data?: { csrfToken?: string } })?.data?.csrfToken
      if (t) csrf = t // login/register rotate the CSRF token
      return r
    },
    /** Raw Set-Cookie value for the session cookie from a response, if any. */
    sessionCookie: (r: request.Response) => ([] as string[]).concat(r.headers['set-cookie'] ?? []).find((c) => c.startsWith('bs_session=')),
  }
}
