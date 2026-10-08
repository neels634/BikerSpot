import { LoginSchema, RegisterSchema } from './dto/auth.schemas'
import { passwordProblems } from './password.policy'
import { PasswordService } from './password.service'

describe('password policy', () => {
  it('accepts a strong password', () => {
    expect(passwordProblems('Ghats&Coast2026', 'neel')).toEqual([])
    expect(passwordProblems('StrongPassword123!', 'rider123')).toEqual([]) // the PRD's example
  })
  it.each([
    ['Ab1!', /at least 10/],
    ['alllowercaseletters', /3 of/],
    ['Password@123', /too common/],
    ['x'.repeat(129) + 'A1!', /at most 128/],
  ])('rejects %s', (pw, msg) => {
    expect(passwordProblems(pw).join(' ')).toMatch(msg)
  })
  it('rejects passwords containing the username', () => {
    expect(passwordProblems('Neel_Rides!2026', 'neel_rides').join(' ')).toMatch(/username/)
  })
})

describe('auth schemas', () => {
  it('normalises usernames to lower-case and trims them', () => {
    expect(RegisterSchema.parse({ username: '  Neel_Rides ', password: 'Ghats&Coast2026' }).username).toBe('neel_rides')
    expect(LoginSchema.parse({ username: 'NEEL_RIDES', password: 'x' }).username).toBe('neel_rides')
  })
  it('strips unknown keys (no mass assignment)', () => {
    expect(RegisterSchema.parse({ username: 'neel_rides', password: 'Ghats&Coast2026', role: 'ADMIN' })).not.toHaveProperty('role')
  })
})

describe('PasswordService', () => {
  const svc = new PasswordService()
  it('hashes with Argon2id and verifies', async () => {
    const h = await svc.hash('Ghats&Coast2026')
    expect(h.startsWith('$argon2id$')).toBe(true)
    expect(await svc.verify(h, 'Ghats&Coast2026')).toBe(true)
    expect(await svc.verify(h, 'ghats&coast2026')).toBe(false)
    expect(await svc.verify('not-a-hash', 'x')).toBe(false)
    expect(await svc.verifyDummy('x')).toBe(false)
  })
})
