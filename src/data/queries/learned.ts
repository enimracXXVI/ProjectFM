import { supabase } from '../../lib/supabase'
import { type LearnedKind } from '../../lib/learned'
import { UNKNOWN_WORD, withValue } from '../../lib/valueWord'
import { loadStoredConfig, mergeConfig, saveConfig } from '../config'
import { check } from './client'
import { listPlayers } from './players'
import { listStaff } from './staff'
import { listTactics, saveTactic } from './tactics'

/**
 * Teaches the FM word for a value: remembered for future imports, and written now on
 * every squad player (morale) or scout (knowledge) of the career showing "Unknown (value)".
 */
export async function teachWord(
  careerId: string,
  kind: LearnedKind,
  value: number,
  word: string,
): Promise<void> {
  const config = mergeConfig(await loadStoredConfig())
  await saveConfig('learned', {
    ...config.learned,
    [kind]: { ...config.learned[kind], [String(value)]: word },
  })
  const unknown = withValue(UNKNOWN_WORD, value)
  const known = withValue(word, value)
  if (kind === 'morale') {
    for (const p of await listPlayers(careerId)) {
      if (p.extra.Morale !== unknown) continue
      check(
        await supabase
          .from('players')
          .update({ extra: { ...p.extra, Morale: known } })
          .eq('id', p.id),
      )
    }
  } else {
    for (const s of await listStaff(careerId)) {
      if (!s.knowledge.some((k) => k.level === unknown)) continue
      const knowledge = s.knowledge.map((k) => (k.level === unknown ? { ...k, level: known } : k))
      check(await supabase.from('staff').update({ knowledge }).eq('id', s.id))
    }
  }
}

/**
 * Names a role number the save stores (Check in game): the number goes on that role in
 * Settings > Roles, and tactics that had it get the role straight away.
 */
export async function teachRole(
  careerId: string,
  stored: string,
  phase: 'ip' | 'oop',
  roleId: string,
): Promise<void> {
  const config = mergeConfig(await loadStoredConfig())
  const code = (BigInt(stored) & BigInt(config.fmCodes.roleCodeMask)).toString()
  await saveConfig(
    'roles',
    config.roles.map((r) => (r.id === roleId ? { ...r, fm: { ...r.fm, code } } : r)),
  )
  for (const t of await listTactics(careerId)) {
    let changed = false
    const slots = t.slots.map((s) => {
      if (phase === 'ip' && s.unknownRole === stored) {
        changed = true
        return { ...s, role: roleId, unknownRole: null }
      }
      if (phase === 'oop' && s.unknownRoleOop === stored) {
        changed = true
        return { ...s, roleOop: roleId, unknownRoleOop: null }
      }
      return s
    })
    if (changed) await saveTactic(careerId, t.id, { slots })
  }
}

/** Names an FM job code (Check in game): remembered, and written on every staff with it. */
export async function teachJob(careerId: string, code: number, title: string): Promise<void> {
  const config = mergeConfig(await loadStoredConfig())
  await saveConfig('learned', {
    ...config.learned,
    jobs: { ...config.learned.jobs, [String(code)]: title },
  })
  check(
    await supabase
      .from('staff')
      .update({ role: title })
      .eq('career_id', careerId)
      .eq('job_code', code),
  )
}
