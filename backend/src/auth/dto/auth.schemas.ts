import { z } from 'zod'
import { passwordProblems } from '../password.policy'

/** Usernames are case-insensitive: stored and compared lower-case. */
export const normalizeUsername = (u: string) => u.trim().toLowerCase()

const RESERVED = new Set(['admin', 'administrator', 'root', 'system', 'support', 'moderator', 'mod', 'api', 'bikerspot', 'staff', 'help', 'security', 'null', 'undefined', 'me'])

export const UsernameSchema = z
  .string({ error: 'Username is required' })
  .trim()
  .min(3, 'Username must be 3–30 characters')
  .max(30, 'Username must be 3–30 characters')
  .regex(/^[A-Za-z0-9_]+$/, 'Use only letters, numbers and underscores')
  .transform(normalizeUsername)

export const RegisterSchema = z
  .object({
    username: UsernameSchema.refine((u) => !RESERVED.has(u), 'This username is reserved'),
    password: z.string({ error: 'Password is required' }).max(256, 'Password is too long'),
  })
  .superRefine((v, ctx) => {
    for (const message of passwordProblems(v.password, v.username)) ctx.addIssue({ code: 'custom', path: ['password'], message })
  })
export type RegisterInput = z.infer<typeof RegisterSchema>

export const LoginSchema = z.object({
  username: UsernameSchema,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(256, 'Password is too long'),
})
export type LoginInput = z.infer<typeof LoginSchema>
