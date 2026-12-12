import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CheckList } from './CheckList'

describe('CheckList', () => {
  it('lists the chosen ones first, under Selected', () => {
    const html = renderToStaticMarkup(
      <CheckList
        inline
        value={['c', 'a']}
        placeholder="Clubs"
        onChange={() => {}}
        options={[
          { value: 'a', label: 'Arsenal' },
          { value: 'b', label: 'Bologna' },
          { value: 'c', label: 'Como' },
        ]}
      />,
    )
    const at = (t: string) => html.indexOf(t)
    expect(at('Selected')).toBeGreaterThan(-1)
    expect(at('Selected')).toBeLessThan(at('Arsenal'))
    expect(at('Arsenal')).toBeLessThan(at('Bologna'))
    expect(at('Como')).toBeLessThan(at('Bologna'))
  })
})
