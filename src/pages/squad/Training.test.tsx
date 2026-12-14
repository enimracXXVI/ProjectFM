import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerRow } from '../../data/db'
import { DEFAULT_ROLES } from '../../data/roles'
import { TRAINING_KEYS } from '../../training/individual'
import { TrainingSelect } from './Training'

const saved = vi.hoisted(() => [] as Record<string, string | null>[])
vi.mock('../../data/api', () => ({
  setPlayerExtra: async (_p: unknown, patch: Record<string, string | null>) => {
    saved.push(patch)
  },
}))

const attributes = Object.fromEntries(
  [...new Set(DEFAULT_ROLES.flatMap((r) => [...r.key, ...r.preferred]))].map((a) => [a, 12]),
)
const player = {
  id: 'p1',
  career_id: 'c1',
  name: 'Test Player',
  positions: 'M (C)',
  attributes,
  extra: {},
} as unknown as PlayerRow

afterEach(cleanup)

describe('training role pop-up', () => {
  it('opens on the button and saves the role picked (click on a mouse device)', async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('hover') })) as never
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrainingSelect player={player} field="ip" />
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: /for Test Player/ }))
    expect(screen.getByText('His positions')).toBeTruthy()
    const cm = DEFAULT_ROLES.find((r) => r.phase === 'ip' && r.positions.includes('M (C)'))!
    await userEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${cm.name}`) })[0])
    expect(saved.at(-1)?.[TRAINING_KEYS.ip]).toBe(`role:${cm.id}`)
    expect(screen.queryByText('His positions')).toBeNull()
  })
})
