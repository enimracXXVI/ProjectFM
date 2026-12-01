import { useMutation, useQueryClient } from '@tanstack/react-query'
import { setPlayerExtra } from '../data/api'
import type { PlayerRow } from '../data/db'
import { RIVALS_KEY, planOf, planPatch, type Plan } from './plans'

/** Saves a plan; players added to or removed from "competing with" get the change too. */
export function useSavePlan(squad: PlayerRow[]) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ player, plan }: { player: PlayerRow; plan: Plan }) => {
      const before = planOf(player).rivals
      await setPlayerExtra(player, planPatch(plan))
      const added = plan.rivals.filter((id) => !before.includes(id))
      const removed = before.filter((id) => !plan.rivals.includes(id))
      for (const id of [...added, ...removed]) {
        const other = squad.find((p) => p.id === id)
        if (!other) continue
        const theirs = planOf(other).rivals.filter((x) => x !== player.id)
        if (added.includes(id)) theirs.push(player.id)
        await setPlayerExtra(other, { [RIVALS_KEY]: theirs.length ? theirs.join(',') : null })
      }
    },
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: ['players', v.player.career_id] })
      qc.invalidateQueries({ queryKey: ['player'] })
    },
  })
}
