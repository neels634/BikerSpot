// Run with: npm test
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ridingSinceLabel, toProfileRow, validateProfile, type ProfileDetails } from './fields.ts'

const base: ProfileDetails = { displayName: 'Pia', location: 'Pune', bio: '', about: '', ridingSince: 2019, ridingStyle: 'Touring', interests: ['Mountains'], bike: 'Himalayan 450', avatarUrl: null }

describe('profile details', () => {
  it('accepts a normal profile', () => assert.equal(validateProfile(base, 2026), null))
  it('rejects what the database would reject', () => {
    assert.ok(validateProfile({ ...base, displayName: '  ' }, 2026))
    assert.ok(validateProfile({ ...base, ridingSince: 2027 }, 2026), 'future year')
    assert.ok(validateProfile({ ...base, ridingSince: 1940 }, 2026))
    assert.ok(validateProfile({ ...base, interests: Array(9).fill('x') }, 2026))
    assert.ok(validateProfile({ ...base, about: 'x'.repeat(601) }, 2026))
    assert.ok(validateProfile({ ...base, avatarUrl: 'https://x/y.png' }, 2026))
    assert.ok(validateProfile({ ...base, avatarUrl: `data:image/jpeg;base64,${'A'.repeat(70000)}` }, 2026))
  })
  it('trims what it saves and keeps an empty year as null', () => {
    const row = toProfileRow({ ...base, displayName: '  Pia R  ', interests: [' Mountains ', ''], ridingSince: null })
    assert.equal(row.display_name, 'Pia R')
    assert.deepEqual(row.interests, ['Mountains'])
    assert.equal(row.riding_since, null)
  })
  it('labels riding experience', () => {
    assert.equal(ridingSinceLabel(2019, 2026), 'Riding since 2019 · 7 years')
    assert.equal(ridingSinceLabel(2026, 2026), 'Riding since 2026')
    assert.equal(ridingSinceLabel(null, 2026), '')
  })
})
