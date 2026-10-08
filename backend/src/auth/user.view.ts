import type { User } from '../generated/prisma/client'

/** The only shape a user ever leaves the API in. Never includes the password hash. */
export interface PublicUser {
  id: string
  username: string
  role: User['role']
  status: User['status']
  createdAt: string
  lastLoginAt: string | null
}

export const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  username: u.username,
  role: u.role,
  status: u.status,
  createdAt: u.createdAt.toISOString(),
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
})
