import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { PrismaService } from '../src/prisma/prisma.service'
import { bootApp, browser, STRONG_PASSWORD, TEST_ORIGIN, uname } from './helpers'

type Body = { success: boolean; data?: any; error?: { code: string; message: string; details: { path?: string; message: string }[] } } // eslint-disable-line @typescript-eslint/no-explicit-any

describe('Phase 2 — authentication (e2e, real PostgreSQL)', () => {
  let app: NestExpressApplication
  let prisma: PrismaService
  beforeAll(async () => {
    app = await bootApp()
    prisma = app.get(PrismaService)
  })
  afterAll(async () => {
    await app.close()
  })

  async function registered(username = uname()) {
    const b = await browser(app)
    const r = await b.post('/api/auth/register', { username, password: STRONG_PASSWORD })
    expect(r.status).toBe(201)
    const cookie = b.sessionCookie(r)!.split(';')[0] // "bs_session=<token>"
    return { b, username, cookie, user: (r.body as Body).data.user as { id: string } }
  }

  describe('register', () => {
    it('creates the user, starts a session and never returns the hash', async () => {
      const b = await browser(app)
      const username = uname('Rider')
      const r = await b.post('/api/auth/register', { username, password: STRONG_PASSWORD })
      expect(r.status).toBe(201)
      const body = r.body as Body
      expect(body.data.user).toMatchObject({ username: username.toLowerCase(), role: 'USER', status: 'ACTIVE' })
      expect(JSON.stringify(body)).not.toMatch(/passwordHash|password_hash|\$argon2/)
      const cookie = b.sessionCookie(r)!
      expect(cookie).toMatch(/HttpOnly/i)
      expect(cookie).toMatch(/SameSite=Lax/i)
      expect(cookie).toMatch(/Path=\/api/)
      // stored as Argon2id, never plaintext
      const row = await prisma.user.findUniqueOrThrow({ where: { username: username.toLowerCase() } })
      expect(row.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
      expect(row.passwordHash).not.toContain(STRONG_PASSWORD)
      await b.get('/api/auth/me').expect(200)
    })

    it('rejects duplicate usernames case-insensitively with 409 USERNAME_TAKEN', async () => {
      const { username } = await registered(uname('Dupe'))
      const b = await browser(app)
      const r = await b.post('/api/auth/register', { username: username.toUpperCase(), password: STRONG_PASSWORD })
      expect(r.status).toBe(409)
      expect((r.body as Body).error!.code).toBe('USERNAME_TAKEN')
    })

    it.each([
      ['too short username', { username: 'ab', password: STRONG_PASSWORD }, 'username'],
      ['invalid characters', { username: 'bad name!', password: STRONG_PASSWORD }, 'username'],
      ['reserved username', { username: 'Admin', password: STRONG_PASSWORD }, 'username'],
      ['short password', { username: 'valid_name1', password: 'Ab1!' }, 'password'],
      ['low-complexity password', { username: 'valid_name2', password: 'alllowercaseletters' }, 'password'],
      ['password containing username', { username: 'neel_rides', password: 'Neel_Rides!2026' }, 'password'],
      ['common password', { username: 'valid_name3', password: 'Password@123' }, 'password'],
      ['missing fields', {}, 'username'],
    ])('422 for %s', async (_label, payload, field) => {
      const b = await browser(app)
      const r = await b.post('/api/auth/register', payload)
      expect(r.status).toBe(422)
      const body = r.body as Body
      expect(body.error!.code).toBe('VALIDATION_ERROR')
      expect(body.error!.details.some((d) => d.path === field)).toBe(true)
    })

    it('ignores mass-assigned fields such as role', async () => {
      const b = await browser(app)
      const username = uname('sneaky')
      const r = await b.post('/api/auth/register', { username, password: STRONG_PASSWORD, role: 'ADMIN', status: 'ACTIVE' })
      expect(r.status).toBe(201)
      expect((r.body as Body).data.user.role).toBe('USER')
      expect((await prisma.user.findUniqueOrThrow({ where: { username } })).role).toBe('USER')
    })
  })

  describe('login / me / logout', () => {
    it('logs in, rotates the session cookie, and /me returns the user', async () => {
      const { username } = await registered()
      const b = await browser(app)
      const r = await b.post('/api/auth/login', { username: username.toUpperCase(), password: STRONG_PASSWORD })
      expect(r.status).toBe(200)
      expect(b.sessionCookie(r)).toBeDefined()
      const me = await b.get('/api/auth/me').expect(200)
      expect((me.body as Body).data.user.username).toBe(username)
    })

    it('wrong password and unknown user fail identically with 401 INVALID_CREDENTIALS', async () => {
      const { username } = await registered()
      const b = await browser(app)
      const wrong = await b.post('/api/auth/login', { username, password: 'Wrong-Password-99' })
      const unknown = await b.post('/api/auth/login', { username: uname('ghost'), password: 'Wrong-Password-99' })
      expect(wrong.status).toBe(401)
      expect(unknown.status).toBe(401)
      const strip = (x: Body) => ({ ...x, error: { ...x.error, requestId: undefined } })
      expect(strip(wrong.body as Body)).toEqual(strip(unknown.body as Body))
      expect((wrong.body as Body).error!.code).toBe('INVALID_CREDENTIALS')
    })

    it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
      const r = await request(app.getHttpServer()).get('/api/auth/me').expect(401)
      expect((r.body as Body).error!.code).toBe('UNAUTHORIZED')
    })

    it('logout revokes the session server-side (an old cookie stops working)', async () => {
      const { b } = await registered()
      const me = await b.get('/api/auth/me').expect(200)
      expect(me.status).toBe(200)
      const cookieBefore = (await prisma.session.findMany({ where: { revokedAt: null }, orderBy: { createdAt: 'desc' }, take: 1 }))[0]
      const out = await b.post('/api/auth/logout')
      expect(out.status).toBe(204)
      await b.get('/api/auth/me').expect(401)
      const row = await prisma.session.findUniqueOrThrow({ where: { id: cookieBefore.id } })
      expect(row.revokedAt).not.toBeNull()
    })

    it('logout-all ends every session for the account', async () => {
      const { username } = await registered()
      const a = await browser(app)
      const c = await browser(app)
      expect((await a.post('/api/auth/login', { username, password: STRONG_PASSWORD })).status).toBe(200)
      expect((await c.post('/api/auth/login', { username, password: STRONG_PASSWORD })).status).toBe(200)
      expect((await a.post('/api/auth/logout-all')).status).toBe(204)
      await c.get('/api/auth/me').expect(401)
    })
  })

  describe('session lifetime', () => {
    it('an expired session is rejected with SESSION_EXPIRED and the cookie is cleared', async () => {
      const { b, user } = await registered()
      await prisma.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
      const r = await b.get('/api/auth/me').expect(401)
      expect((r.body as Body).error!.code).toBe('SESSION_EXPIRED')
      expect(b.sessionCookie(r)).toMatch(/bs_session=;/)
    })

    it('an idle-expired session is rejected too', async () => {
      const { b, user } = await registered()
      await prisma.session.updateMany({ where: { userId: user.id }, data: { idleExpiresAt: new Date(Date.now() - 1000) } })
      expect(((await b.get('/api/auth/me').expect(401)).body as Body).error!.code).toBe('SESSION_EXPIRED')
    })

    it('refresh rotates the token and keeps the absolute expiry', async () => {
      const { b, user, cookie: oldCookie } = await registered()
      const before = await prisma.session.findFirstOrThrow({ where: { userId: user.id, revokedAt: null } })
      await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', oldCookie).expect(200)
      const r = await b.post('/api/auth/refresh')
      expect(r.status).toBe(200)
      const after = await prisma.session.findFirstOrThrow({ where: { userId: user.id, revokedAt: null } })
      expect(after.id).not.toBe(before.id)
      expect(after.expiresAt.getTime()).toBe(before.expiresAt.getTime())
      await b.get('/api/auth/me').expect(200)
      // the pre-refresh token is now dead
      await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', oldCookie).expect(401)
    })
  })

  describe('brute-force protection', () => {
    it('locks a username after 5 failures, even for the right password, then reports ACCOUNT_LOCKED', async () => {
      const { username } = await registered()
      const b = await browser(app)
      for (let i = 0; i < 5; i++) expect((await b.post('/api/auth/login', { username, password: `Wrong-Pass-${i}x` })).status).toBe(401)
      const r = await b.post('/api/auth/login', { username, password: STRONG_PASSWORD })
      expect(r.status).toBe(429)
      expect((r.body as Body).error!.code).toBe('ACCOUNT_LOCKED')
    })

    it('behaves the same for usernames that do not exist (no enumeration)', async () => {
      const ghost = uname('ghost')
      const b = await browser(app)
      for (let i = 0; i < 5; i++) expect((await b.post('/api/auth/login', { username: ghost, password: `Wrong-Pass-${i}x` })).status).toBe(401)
      expect(((await b.post('/api/auth/login', { username: ghost, password: 'Anything-123x' })).body as Body).error!.code).toBe('ACCOUNT_LOCKED')
    })

    it('a successful login clears the failure count', async () => {
      const { username } = await registered()
      const b = await browser(app)
      for (let i = 0; i < 3; i++) await b.post('/api/auth/login', { username, password: `Wrong-Pass-${i}x` })
      expect((await b.post('/api/auth/login', { username, password: STRONG_PASSWORD })).status).toBe(200)
      expect(await prisma.loginThrottle.findUnique({ where: { key: username } })).toBeNull()
    })
  })

  describe('account status', () => {
    it('a suspended user cannot sign in and existing sessions stop working', async () => {
      const { b, username, user } = await registered()
      await prisma.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED' } })
      await b.get('/api/auth/me').expect(401)
      const fresh = await browser(app)
      const r = await fresh.post('/api/auth/login', { username, password: STRONG_PASSWORD })
      expect(r.status).toBe(403)
      expect((r.body as Body).error!.code).toBe('ACCOUNT_SUSPENDED')
    })
  })

  describe('CSRF', () => {
    it('blocks state-changing requests without a CSRF token', async () => {
      const r = await request(app.getHttpServer()).post('/api/auth/login').set('Origin', TEST_ORIGIN).send({ username: 'someone', password: 'x' })
      expect(r.status).toBe(403)
      expect((r.body as Body).error!.code).toBe('CSRF_INVALID')
    })

    it('blocks requests from a foreign Origin even with a valid token', async () => {
      const b = await browser(app)
      const csrf = ((await b.get('/api/auth/csrf')).body as Body).data.csrfToken as string
      const r = await b.agent.post('/api/auth/login').set('Origin', 'https://evil.example').set('X-CSRF-Token', csrf).send({ username: 'someone', password: 'x' })
      expect(r.status).toBe(403)
    })
  })

  describe('audit trail', () => {
    it('records register, login, failed login and logout without secrets', async () => {
      const { b, username, user } = await registered()
      await b.post('/api/auth/logout')
      await b.post('/api/auth/login', { username, password: 'Wrong-Pass-1x' })
      await b.post('/api/auth/login', { username, password: STRONG_PASSWORD })
      const logs = await prisma.auditLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } })
      expect(logs.map((l) => l.action)).toEqual(['REGISTER', 'LOGOUT', 'LOGIN_FAILED', 'LOGIN'])
      expect(JSON.stringify(logs)).not.toContain(STRONG_PASSWORD)
      expect(JSON.stringify(logs)).not.toContain('Wrong-Pass-1x')
    })
  })
})

describe('Phase 2 — rate limiting (e2e)', () => {
  let app: NestExpressApplication
  beforeAll(async () => {
    app = await bootApp({ AUTH_RATE_LIMIT_PER_MIN: '3' })
  })
  afterAll(async () => {
    await app.close()
  })

  it('returns 429 TOO_MANY_REQUESTS once an IP exceeds the auth limit', async () => {
    const b = await browser(app)
    const codes: number[] = []
    for (let i = 0; i < 4; i++) codes.push((await b.post('/api/auth/login', { username: uname('rl'), password: 'Wrong-Pass-1x' })).status)
    expect(codes.slice(0, 3)).toEqual([401, 401, 401])
    expect(codes[3]).toBe(429)
    // non-auth endpoints are unaffected by the auth limit
    await b.get('/api/health').expect(200)
  })
})
