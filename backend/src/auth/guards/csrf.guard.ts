import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { timingSafeEqual } from 'node:crypto'
import { AppError } from '../../common/errors/app-error'
import { APP_ENV, type Env } from '../../config/env'
import { CSRF_COOKIE, CSRF_HEADER, readCookie } from '../cookies'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

const same = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/**
 * CSRF protection for cookie-authenticated, state-changing requests (POST/PUT/PATCH/DELETE):
 *  1. If the browser sent Origin (or Referer), it must be the configured frontend.
 *  2. Double-submit token: X-CSRF-Token header must equal the bs_csrf cookie (from GET /api/auth/csrf).
 * Applies to login/register too (prevents login CSRF).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(APP_ENV) private readonly env: Env) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>()
    if (SAFE.has(req.method)) return true

    const origin = req.headers.origin
    const referer = req.headers.referer
    if (origin && origin !== this.env.FRONTEND_URL) throw this.blocked('Cross-site request blocked')
    if (!origin && referer && !referer.startsWith(this.env.FRONTEND_URL + '/') && referer !== this.env.FRONTEND_URL) throw this.blocked('Cross-site request blocked')

    const cookie = readCookie(req, CSRF_COOKIE)
    const header = req.headers[CSRF_HEADER]
    if (!cookie || typeof header !== 'string' || !same(cookie, header)) throw this.blocked('Missing or invalid CSRF token. Fetch GET /api/auth/csrf and send it as X-CSRF-Token.')
    return true
  }

  private blocked(message: string) {
    return new AppError(HttpStatus.FORBIDDEN, 'CSRF_INVALID', message)
  }
}
