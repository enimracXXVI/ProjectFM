import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { RoleExplorer } from './RoleExplorer'
import { DEFAULT_ROLES } from '../data/roles'

const attributes = Object.fromEntries(
  [...new Set(DEFAULT_ROLES.flatMap((r) => [...r.key, ...r.preferred]))].map((a) => [a, 12]),
)
const player = { positions: 'M (C)', attributes, ratings: { MC: 20 } }

describe('RoleExplorer', () => {
  const cm = DEFAULT_ROLES.find((r) => r.phase === 'ip' && r.positions.includes('M (C)'))!

  it('lists the roles of a position, the picked one pressed, its details beside', () => {
    const html = renderToStaticMarkup(
      <RoleExplorer player={player} spot="MC" value={cm.id} onPick={() => {}} pickLabel="Pick" />,
    )
    expect(html).toContain('M (C)')
    const pressed = html.indexOf('aria-pressed="true"', html.indexOf('<ul'))
    expect(html.slice(pressed, html.indexOf('</button>', pressed))).toContain(cm.name)
    // Details of the picked role next to the list (key attributes)
    expect(html).toContain('Key')
    expect(html).not.toContain('<select')
  })

  it('with the pitch: every spot is a button, and one phase only when fixed', () => {
    const html = renderToStaticMarkup(
      <RoleExplorer pitch phase="ip" player={player} value="" onPick={() => {}} pickLabel="Pick" />,
    )
    expect(html).toContain('aria-label="Roles at M (C), rating 20"')
    expect(html).not.toContain('Out of possession')
  })
})
