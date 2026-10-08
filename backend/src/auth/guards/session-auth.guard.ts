import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Response } from 'express'
import { AppError } from '../../common/errors/app-error'
import { APP_ENV, type Env } from '../../config/env'
import { clearSessionCookie, readCookie, SESSION_COOKIE } from '../cookies'
import { IS_PUBLIC, type AuthedRequest } from '../decorators'
import { SessionsService } from '../sessions.service'

/** Global guard: every route needs a valid session unless marked @Public(). */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true
    const req = ctx.switchToHttp().getRequest<AuthedRequest>()
    const res = ctx.switchToHttp().getResponse<Response>()
    const result = await this.sessions.check(readCookie(req, SESSION_COOKIE))
    if (!result.ok) {
      if (result.reason !== 'missing') clearSessionCookie(res, this.env)
      if (result.reason === 'expired') throw new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.')
      throw AppError.unauthorized()
    }
    req.auth = { user: result.user, sessionId: result.sessionId, expiresAt: result.expiresAt }
    return true
  }
}
