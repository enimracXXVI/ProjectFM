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
    expect(html).toContain(`aria-pressed="true" title="Tap again to clear"`)
    expect(html).toContain(cm.name)
    expect(html).not.toContain('<select')
  })
})
