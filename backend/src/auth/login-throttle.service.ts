import { Inject, Injectable } from '@nestjs/common'
import { APP_ENV, type Env } from '../config/env'
import { PrismaService } from '../prisma/prisma.service'

/**
 * Per-username brute-force protection, stored in PostgreSQL so it holds across restarts and instances.
 * Applies identically to existing and non-existing usernames (no account enumeration).
 * Complements the per-IP rate limit, which stops one client from spraying many usernames.
 */
@Injectable()
export class LoginThrottleService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  private get windowMs() {
    return this.env.LOGIN_LOCK_MINUTES * 60_000
  }

  /** Seconds until the username may try again, or 0 if not locked. */
  async lockedFor(key: string): Promise<number> {
    const row = await this.prisma.loginThrottle.findUnique({ where: { key } })
    const ms = row?.lockedUntil ? row.lockedUntil.getTime() - Date.now() : 0
    return ms > 0 ? Math.ceil(ms / 1000) : 0
  }

  /** Records a failure; returns true when this failure triggered a lock. */
  async recordFailure(key: string): Promise<boolean> {
    const now = new Date()
    const existing = await this.prisma.loginThrottle.findUnique({ where: { key } })
    const stale = !existing || now.getTime() - existing.firstFailureAt.getTime() > this.windowMs || (existing.lockedUntil && existing.lockedUntil <= now)
    const row = stale
      ? await this.prisma.loginThrottle.upsert({
          where: { key },
          create: { key, failures: 1, firstFailureAt: now },
          update: { failures: 1, firstFailureAt: now, lockedUntil: null },
        })
      : await this.prisma.loginThrottle.update({ where: { key }, data: { failures: { increment: 1 } } })
    if (row.failures >= this.env.LOGIN_MAX_FAILURES && !row.lockedUntil) {
      await this.prisma.loginThrottle.update({ where: { key }, data: { lockedUntil: new Date(now.getTime() + this.windowMs) } })
      return true
    }
    return false
  }

  async reset(key: string) {
    await this.prisma.loginThrottle.deleteMany({ where: { key } })
  }
}
