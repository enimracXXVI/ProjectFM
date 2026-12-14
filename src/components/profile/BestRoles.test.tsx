import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { BestRoles } from './ProfilePitch'
import { DEFAULT_ROLES } from '../../data/roles'
import type { ProfileData } from './shared'

const attributes = Object.fromEntries(
  [...new Set(DEFAULT_ROLES.flatMap((r) => [...r.key, ...r.preferred]))].map((a) => [a, 12]),
)
const data = { positions: 'M (C)', attributes } as unknown as ProfileData

describe('BestRoles', () => {
  it('lists the roles of a spot as buttons, the highlighted one pressed', () => {
    const cm = DEFAULT_ROLES.find((r) => r.phase === 'ip' && r.positions.includes('M (C)'))!
    const html = renderToStaticMarkup(
      <BestRoles data={data} spot="MC" roleId={cm.id} onPick={() => {}} />,
    )
    expect(html).toContain('M (C)')
    const pressed = html.indexOf('aria-pressed="true"', html.indexOf('<ul'))
    expect(pressed).toBeGreaterThan(-1)
    expect(html.slice(pressed, html.indexOf('</button>', pressed))).toContain(cm.name)
    expect(html).not.toContain('<select')
  })
})
