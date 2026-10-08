import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { bootApp, TEST_ORIGIN } from './helpers'

describe('Phase 1 — foundation (e2e, real PostgreSQL)', () => {
  let app: NestExpressApplication
  beforeAll(async () => {
    app = await bootApp()
  })
  afterAll(async () => {
    await app.close()
  })
  const http = () => request(app.getHttpServer())

  it('GET /api/health → 200 in the success envelope', async () => {
    const res = await http().get('/api/health').expect(200)
    expect(res.body).toEqual({ success: true, data: { status: 'ok', uptimeSeconds: expect.any(Number) } })
  })

  it('GET /api/health/ready → 200 when the database answers', async () => {
    const res = await http().get('/api/health/ready').expect(200)
    expect(res.body.data).toEqual({ status: 'ok', database: 'up' })
  })

  it('unknown routes → 404 in the standard error format', async () => {
    const res = await http().get('/api/does-not-exist').expect(404)
    expect(res.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: 'Not found', details: [], requestId: expect.any(String) } })
  })

  it('malformed JSON → 400 without leaking parser internals', async () => {
    const res = await http().post('/api/health').set('Content-Type', 'application/json').send('{bad').expect(400)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('BAD_REQUEST')
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|at JSON\.parse|node_modules/)
  })

  it('bodies over the limit → 413', async () => {
    const res = await http().post('/api/health').set('Content-Type', 'application/json').send(JSON.stringify({ x: 'a'.repeat(200_000) })).expect(413)
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE')
  })

  it('sets security headers and hides the framework', async () => {
    const res = await http().get('/api/health')
    expect(res.headers['content-security-policy']).toContain("default-src 'self'")
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['strict-transport-security']).toBeDefined()
    expect(res.headers['x-powered-by']).toBeUndefined()
  })

  it('CORS allows only the configured frontend origin, with credentials', async () => {
    const ok = await http().options('/api/health').set('Origin', TEST_ORIGIN).set('Access-Control-Request-Method', 'POST')
    expect(ok.headers['access-control-allow-origin']).toBe(TEST_ORIGIN)
    expect(ok.headers['access-control-allow-credentials']).toBe('true')
    const bad = await http().options('/api/health').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST')
    expect(bad.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('propagates a safe incoming X-Request-Id and replaces an unsafe one', async () => {
    const good = await http().get('/api/health').set('X-Request-Id', 'abc12345-trace')
    expect(good.headers['x-request-id']).toBe('abc12345-trace')
    const bad = await http().get('/api/health').set('X-Request-Id', '<script>alert(1)</script>')
    expect(bad.headers['x-request-id']).not.toContain('<')
  })

  it('serves OpenAPI docs', async () => {
    const res = await http().get('/api/docs-json').expect(200)
    expect(res.body.openapi).toMatch(/^3\./)
    expect(Object.keys(res.body.paths)).toContain('/api/health')
  })
})
