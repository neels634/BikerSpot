import { HttpStatus, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { AuditAction, AuditService } from '../audit/audit.service'
import { AppError } from '../common/errors/app-error'
import { PrismaService } from '../prisma/prisma.service'
import type { LoginInput, RegisterInput } from './dto/auth.schemas'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password.service'
import { SessionsService } from './sessions.service'
import { toPublicUser, type PublicUser } from './user.view'

export interface IssuedSession {
  user: PublicUser
  token: string
  expiresAt: Date
}

const INVALID_CREDENTIALS = () => new AppError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Incorrect username or password')

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionsService,
    private readonly throttle: LoginThrottleService,
    private readonly audit: AuditService,
  ) {}

  async register(input: RegisterInput, req: Request): Promise<IssuedSession> {
    const passwordHash = await this.passwords.hash(input.password)
    let user
    try {
      user = await this.prisma.user.create({ data: { username: input.username, passwordHash, lastLoginAt: new Date() } })
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') {
        throw new AppError(HttpStatus.CONFLICT, 'USERNAME_TAKEN', 'That username is already taken', [{ path: 'username', message: 'That username is already taken' }])
      }
      throw e
    }
    const { token, session } = await this.sessions.create(user.id, req)
    await this.audit.record({ action: AuditAction.REGISTER, userId: user.id, entityType: 'user', entityId: user.id, req })
    return { user: toPublicUser(user), token, expiresAt: session.expiresAt }
  }

  /**
   * Username/password login with uniform failure behaviour: unknown username, wrong password and
   * (pre-verification) lockout all look the same to the caller, and take comparable time.
   */
  async login(input: LoginInput, req: Request, previousToken?: string): Promise<IssuedSession> {
    const key = input.username
    const lockedFor = await this.throttle.lockedFor(key)
    if (lockedFor > 0) {
      throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${Math.ceil(lockedFor / 60)} minute(s).`)
    }

    const user = await this.prisma.user.findUnique({ where: { username: key } })
    const ok = user ? await this.passwords.verify(user.passwordHash, input.password) : await this.passwords.verifyDummy(input.password)
    if (!user || !ok) {
      const lockedNow = await this.throttle.recordFailure(key)
      await this.audit.record({ action: AuditAction.LOGIN_FAILED, userId: user?.id, metadata: { reason: user ? 'bad_password' : 'unknown_user' }, req })
      if (lockedNow) await this.audit.record({ action: AuditAction.ACCOUNT_LOCKED, userId: user?.id, metadata: { key }, req })
      throw INVALID_CREDENTIALS()
    }
    if (user.status !== 'ACTIVE') {
      // Only revealed after a correct password.
      throw new AppError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account is not active. Contact support.')
    }

    await this.throttle.reset(key)
    // Session fixation: any session presented with the login request is discarded.
    if (previousToken) await this.sessions.revokeByToken(previousToken)
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    const { token, session } = await this.sessions.create(user.id, req)
    await this.audit.record({ action: AuditAction.LOGIN, userId: user.id, entityType: 'session', entityId: session.id, req })
    return { user: toPublicUser(updated), token, expiresAt: session.expiresAt }
  }

  async logout(token: string | undefined, req: Request) {
    if (!token) return
    const userId = await this.sessions.revokeByToken(token)
    if (userId) await this.audit.record({ action: AuditAction.LOGOUT, userId, req })
  }

  async logoutAll(userId: string, req: Request) {
    const count = await this.sessions.revokeAll(userId)
    await this.audit.record({ action: AuditAction.LOGOUT_ALL, userId, metadata: { sessionsRevoked: count }, req })
  }

  async refresh(sessionId: string, userId: string, req: Request) {
    const { token, session } = await this.sessions.rotate(sessionId, req)
    await this.audit.record({ action: AuditAction.SESSION_REFRESHED, userId, entityType: 'session', entityId: session.id, req })
    return { token, expiresAt: session.expiresAt }
  }
}
