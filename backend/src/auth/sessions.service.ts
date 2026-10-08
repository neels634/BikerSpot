import { Inject, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { createHmac, randomBytes } from 'node:crypto'
import { APP_ENV, type Env } from '../config/env'
import type { User } from '../generated/prisma/client'
import { clientIp, clientUa } from '../audit/audit.service'
import { PrismaService } from '../prisma/prisma.service'

const DAY = 86_400_000
/** Don't write last_used_at on every request; once a minute is enough for idle tracking. */
const TOUCH_INTERVAL_MS = 60_000

export type SessionCheck =
  | { ok: true; sessionId: string; user: User; expiresAt: Date }
  | { ok: false; reason: 'missing' | 'invalid' | 'expired' | 'inactive_user' }

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  /** HMAC-SHA256 with SESSION_SECRET: the stored value can't be used as a cookie, even if the DB leaks. */
  hashToken(token: string): string {
    return createHmac('sha256', this.env.SESSION_SECRET).update(token).digest('hex')
  }

  private newToken() {
    return randomBytes(32).toString('base64url')
  }

  async create(userId: string, req?: Request, absoluteExpiry?: Date) {
    const now = Date.now()
    const token = this.newToken()
    const expiresAt = absoluteExpiry ?? new Date(now + this.env.SESSION_TTL_DAYS * DAY)
    const idleExpiresAt = new Date(Math.min(now + this.env.SESSION_IDLE_DAYS * DAY, expiresAt.getTime()))
    const session = await this.prisma.session.create({
      data: { userId, tokenHash: this.hashToken(token), expiresAt, idleExpiresAt, ipAddress: clientIp(req), userAgent: clientUa(req) },
    })
    return { token, session }
  }

  /** Validates a cookie token and slides the idle timeout. Expired sessions are revoked on sight. */
  async check(token: string | undefined): Promise<SessionCheck> {
    if (!token) return { ok: false, reason: 'missing' }
    const session = await this.prisma.session.findUnique({ where: { tokenHash: this.hashToken(token) }, include: { user: true } })
    if (!session || session.revokedAt) return { ok: false, reason: 'invalid' }
    const now = Date.now()
    if (now >= session.expiresAt.getTime() || now >= session.idleExpiresAt.getTime()) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } })
      return { ok: false, reason: 'expired' }
    }
    if (session.user.status !== 'ACTIVE') {
      await this.revokeAll(session.userId)
      return { ok: false, reason: 'inactive_user' }
    }
    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      const idle = Math.min(now + this.env.SESSION_IDLE_DAYS * DAY, session.expiresAt.getTime())
      await this.prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date(now), idleExpiresAt: new Date(idle) } })
    }
    return { ok: true, sessionId: session.id, user: session.user, expiresAt: session.expiresAt }
  }

  /**
   * Issues a new token and revokes the old one in one transaction. The absolute expiry is carried
   * over, so refreshing can never keep a session alive beyond SESSION_TTL_DAYS.
   */
  async rotate(sessionId: string, req?: Request) {
    return this.prisma.$transaction(async (tx) => {
      const old = await tx.session.update({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } })
      const token = this.newToken()
      const now = Date.now()
      const session = await tx.session.create({
        data: {
          userId: old.userId,
          tokenHash: this.hashToken(token),
          expiresAt: old.expiresAt,
          idleExpiresAt: new Date(Math.min(now + this.env.SESSION_IDLE_DAYS * DAY, old.expiresAt.getTime())),
          ipAddress: clientIp(req),
          userAgent: clientUa(req),
        },
      })
      return { token, session }
    })
  }

  async revoke(sessionId: string) {
    await this.prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } })
  }

  async revokeByToken(token: string): Promise<string | null> {
    const s = await this.prisma.session.findUnique({ where: { tokenHash: this.hashToken(token) }, select: { id: true, userId: true, revokedAt: true } })
    if (!s || s.revokedAt) return null
    await this.revoke(s.id)
    return s.userId
  }

  async revokeAll(userId: string) {
    const r = await this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
    return r.count
  }
}
