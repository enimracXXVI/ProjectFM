import { expect, it } from 'vitest'
import code from '../../public/fmsave/extract.py?raw'
import { READER_VERSION } from './save'

it('the app expects the reader version extract.py has', () => {
  expect(Number(code.match(/^READER_VERSION = (\d+)/m)?.[1])).toBe(READER_VERSION)
})
