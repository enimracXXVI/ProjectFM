import type { PlayerRow } from '../../data/db'
import { shortName } from '../../lib/names'
import { BACKUP_COUNT } from '../../tactics/analysis'
import type { TacticSlot } from '../../tactics/types'

/** Whether FM marks the player injured. */
export const injured = (p: PlayerRow) => /\bInj\b/.test(p.extra.status ?? '')

/** The slot's replacements, always BACKUP_COUNT places ('' none). */
export const backupsOf = (s: TacticSlot) =>
  Array.from({ length: BACKUP_COUNT }, (_, k) => s.backups?.[k] ?? null)

/** What is wrong with a slot's replacements (injured, already starting, covering too much…). */
export function backupProblems(
  slot: TacticSlot,
  slots: TacticSlot[],
  squad: PlayerRow[],
): string[] {
  const byId = new Map(squad.map((p) => [p.id, p]))
  const xi = new Set(slots.map((s) => s.player).filter(Boolean))
  const covers = new Map<string, number>()
  for (const s of slots)
    for (const b of backupsOf(s)) if (b) covers.set(b, (covers.get(b) ?? 0) + 1)
  const out: string[] = []
  const backups = backupsOf(slot)
  for (const b of backups) {
    if (!b) continue
    const p = byId.get(b)
    if (!p) {
      out.push('a replacement is not in the squad list')
      continue
    }
    if (injured(p)) out.push(`${shortName(p)} is injured`)
    if (xi.has(b)) out.push(`${shortName(p)} already starts`)
    if ((covers.get(b) ?? 0) > 2) out.push(`${shortName(p)} covers ${covers.get(b)} positions`)
  }
  if (backups[0] && backups[0] === backups[1]) out.push('same player twice')
  return [...new Set(out)]
}
