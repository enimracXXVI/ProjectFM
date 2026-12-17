import { describe, expect, it } from 'vitest'
import { isTransient } from './transient'

describe('isTransient', () => {
  it('retries server hiccups and dropped connections', () => {
    expect(
      isTransient(Object.assign(new Error('HTTP 502'), { name: 'AuthRetryableFetchError' })),
    ).toBe(true)
    expect(isTransient({ message: 'x', status: 503 })).toBe(true)
    expect(isTransient({ message: 'x', statusCode: '504' })).toBe(true)
    expect(isTransient(new TypeError('Failed to fetch'))).toBe(true)
  })
  it('does not retry real refusals', () => {
    expect(
      isTransient({ message: 'new row violates row-level security policy', status: 403 }),
    ).toBe(false)
    expect(isTransient(new Error('Invalid input'))).toBe(false)
    expect(isTransient(null)).toBe(false)
  })
})
