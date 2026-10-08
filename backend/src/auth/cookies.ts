import type { CookieOptions, Request, Response } from 'express'
import type { Env } from '../config/env'

export const SESSION_COOKIE = 'bs_session'
export const CSRF_COOKIE = 'bs_csrf'
export const CSRF_HEADER = 'x-csrf-token'

/** Session cookie: HttpOnly (JS can't read it), SameSite=Lax, scoped to the API path, Secure in production. */
const sessionOpts = (env: Env): CookieOptions => ({ httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax', path: '/api' })

export function setSessionCookie(res: Response, env: Env, token: string, expiresAt: Date) {
  res.cookie(SESSION_COOKIE, token, { ...sessionOpts(env), expires: expiresAt })
}
export function clearSessionCookie(res: Response, env: Env) {
  res.clearCookie(SESSION_COOKIE, sessionOpts(env))
}

/**
 * CSRF double-submit cookie. Readable by JS (not HttpOnly) by design; the value is also returned by
 * GET /api/auth/csrf so a frontend on another subdomain can send it back in the X-CSRF-Token header.
 */
const csrfOpts = (env: Env): CookieOptions => ({ httpOnly: false, secure: env.COOKIE_SECURE, sameSite: 'lax', path: '/' })
export function setCsrfCookie(res: Response, env: Env, token: string) {
  res.cookie(CSRF_COOKIE, token, csrfOpts(env))
}

export const readCookie = (req: Request, name: string): string | undefined => {
  const v = (req.cookies as Record<string, unknown> | undefined)?.[name]
  return typeof v === 'string' && v.length > 0 && v.length < 512 ? v : undefined
}
