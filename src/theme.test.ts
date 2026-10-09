import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { THEME_STORAGE_KEY, normalizeMode, resolveTheme, useTheme } from './theme.ts'

describe('theme', () => {
  it('normalizes unknown saved values to light', () => {
    assert.equal(normalizeMode('dark'), 'dark')
    assert.equal(normalizeMode('system'), 'system')
    assert.equal(normalizeMode('light'), 'light')
    assert.equal(normalizeMode(undefined), 'light')
    assert.equal(normalizeMode('purple'), 'light')
  })

  it('resolves system mode from the device preference', () => {
    assert.equal(resolveTheme('system', true), 'dark')
    assert.equal(resolveTheme('system', false), 'light')
    assert.equal(resolveTheme('dark', false), 'dark')
    assert.equal(resolveTheme('light', true), 'light')
  })

  it('defaults to light and toggles', () => {
    assert.equal(useTheme.getState().mode, 'light')
    useTheme.getState().setMode('dark')
    assert.equal(useTheme.getState().mode, 'dark')
    useTheme.getState().setMode('light')
  })

  it('uses the storage key the index.html pre-paint script reads', () => {
    assert.equal(THEME_STORAGE_KEY, 'bikerspot-theme-v1')
  })
})
