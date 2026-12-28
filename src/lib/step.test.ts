import { describe, expect, it } from 'vitest'
import { step } from './step'

describe('step', () => {
  it('says which step failed, once', async () => {
    const run = step('Saving players', () =>
      step('Updating players', () => Promise.reject(new Error('boom'))),
    )
    await expect(run).rejects.toThrow(/^Updating players failed: boom$/)
  })
})
