import { loadEnv } from './env'

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  SESSION_SECRET: 'x'.repeat(40),
  FRONTEND_URL: 'http://localhost:5173',
}

describe('loadEnv', () => {
  it('accepts a valid development config and applies defaults', () => {
    const env = loadEnv({ ...base }, '')
    expect(env.NODE_ENV).toBe('development')
    expect(env.PORT).toBe(3000)
    expect(env.SWAGGER_ENABLED).toBe(true)
    expect(env.TRUST_PROXY).toBe(false)
  })

  it('rejects missing and weak values, naming variables but never echoing secrets', () => {
    expect(() => loadEnv({ ...base, SESSION_SECRET: 'short-secret' }, '')).toThrow(/SESSION_SECRET/)
    expect(() => loadEnv({ ...base, SESSION_SECRET: 'short-secret' }, '')).not.toThrow(/short-secret/)
    expect(() => loadEnv({ SESSION_SECRET: base.SESSION_SECRET, FRONTEND_URL: base.FRONTEND_URL }, '')).toThrow(/DATABASE_URL/)
    expect(() => loadEnv({ ...base, DATABASE_URL: 'mysql://x' }, '')).toThrow(/DATABASE_URL/)
  })

  it('requires TLS to the database and an https origin in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' }, '')).toThrow(/sslmode/)
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', DATABASE_URL: base.DATABASE_URL + '?sslmode=require' }, '')).toThrow(/https/)
    const env = loadEnv({ ...base, NODE_ENV: 'production', DATABASE_URL: base.DATABASE_URL + '?sslmode=require', FRONTEND_URL: 'https://bikerspot.in' }, '')
    expect(env.SWAGGER_ENABLED).toBe(false) // docs are off in production unless explicitly enabled
  })
})
