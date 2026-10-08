import { Injectable } from '@nestjs/common'
import { hash, verify } from '@node-rs/argon2'
import { randomBytes } from 'node:crypto'

/**
 * Argon2id with OWASP-recommended parameters (19 MiB memory, 2 iterations, 1 lane).
 * `algorithm: 2` is Argon2id in @node-rs/argon2's (const) enum.
 */
export const ARGON2_OPTIONS = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

@Injectable()
export class PasswordService {
  private dummy?: Promise<string>

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS)
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password)
    } catch {
      return false
    }
  }

  /**
   * Burns the same time as a real verification. Used when the username does not exist so response
   * timing does not reveal which usernames are registered.
   */
  async verifyDummy(password: string): Promise<false> {
    this.dummy ??= this.hash(randomBytes(16).toString('hex'))
    await this.verify(await this.dummy, password)
    return false
  }
}
