import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { READER_VERSION } from './save'

it('the app expects the reader version extract.py has', () => {
  const code = readFileSync(new URL('../../public/fmsave/extract.py', import.meta.url), 'utf8')
  expect(Number(code.match(/^READER_VERSION = (\d+)/m)?.[1])).toBe(READER_VERSION)
})
