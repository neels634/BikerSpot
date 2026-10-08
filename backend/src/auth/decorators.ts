import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common'
import type { Request } from 'express'
import type { User } from '../generated/prisma/client'

export const IS_PUBLIC = 'auth:isPublic'
/** Route does not require a session. Every other route does (secure by default). */
export const Public = () => SetMetadata(IS_PUBLIC, true)

export const AUTH_RATE_LIMIT = 'auth:rateLimited'
/** Applies the stricter per-IP auth rate limit (login, register, refresh). */
export const AuthRateLimit = () => SetMetadata(AUTH_RATE_LIMIT, true)

export interface AuthContext {
  user: User
  sessionId: string
  expiresAt: Date
}
export type AuthedRequest = Request & { auth?: AuthContext }

/** The authenticated user, as loaded server-side from the session (never from client input). */
export const CurrentAuth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => {
  const auth = ctx.switchToHttp().getRequest<AuthedRequest>().auth
  if (!auth) throw new Error('CurrentAuth used on a route without SessionAuthGuard')
  return auth
})
