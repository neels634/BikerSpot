import { Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { PinoLogger } from 'nestjs-pino'
import { AuditAction, Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

export { AuditAction }

export interface AuditEntry {
  action: AuditAction
  userId?: string | null
  entityType?: string
  entityId?: string
  /** Must never contain passwords, tokens or other secrets. */
  metadata?: Prisma.InputJsonObject
  req?: Request
}

export const clientIp = (req?: Request) => (req?.ip ?? req?.socket?.remoteAddress ?? '').slice(0, 45) || null
export const clientUa = (req?: Request) => (req?.headers['user-agent'] ?? '').slice(0, 255) || null

/**
 * Append-only audit trail for security-sensitive actions. Writing an audit row must never break the
 * user's request, so failures are logged (as security events) and swallowed.
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger,
  ) {
    logger.setContext('Audit')
  }

  async record(entry: AuditEntry): Promise<void> {
    const { action, userId, entityType, entityId, metadata, req } = entry
    // Every audited event is also a structured security log line (no secrets: ids and action only).
    this.logger.info({ security: true, action, userId: userId ?? undefined, entityType, entityId }, 'audit')
    try {
      await this.prisma.auditLog.create({
        data: { action, userId: userId ?? null, entityType, entityId, metadata, ipAddress: clientIp(req), userAgent: clientUa(req) },
      })
    } catch (err) {
      this.logger.error({ err, action }, 'Failed to write audit log')
    }
  }
}
