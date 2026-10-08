export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 128

/** A short deny-list of passwords that satisfy the character rules but are guessed first. */
const COMMON = new Set([
  'password123!', 'password1234', 'passw0rd123', 'qwerty12345', 'qwertyuiop1', 'iloveyou123', 'welcome1234', 'admin12345!',
  'letmein1234', 'abc123456789', '1q2w3e4r5t6y', 'p@ssw0rd123', 'p@ssword123', 'changeme123', 'bikerspot123', 'royalenfield1',
  'motorcycle123', 'harleydavidson1', 'ktmduke390', 'qwerty@123', 'india@1234', 'welcome@123', 'admin@1234', 'password@123',
])

/**
 * Returns human-readable problems with a password (empty array = acceptable).
 * Rules: 10–128 characters, at least 3 of 4 character classes, not the username, not a common password.
 */
export function passwordProblems(password: string, username?: string): string[] {
  const problems: string[] = []
  if (password.length < PASSWORD_MIN) problems.push(`Password must be at least ${PASSWORD_MIN} characters`)
  if (password.length > PASSWORD_MAX) problems.push(`Password must be at most ${PASSWORD_MAX} characters`)
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  if (classes < 3) problems.push('Password must use at least 3 of: lower-case, upper-case, numbers, symbols')
  if (username && username.length >= 3 && password.toLowerCase().includes(username.toLowerCase())) problems.push('Password must not contain your username')
  if (COMMON.has(password.toLowerCase())) problems.push('This password is too common')
  return problems
}
