import { supabase } from '../../lib/supabase'
import { loadStoredConfig, mergeConfig } from '../config'
import type { MatchLogRow, SaveTactics, TacticRow, TacticSlot } from '../../tactics/types'
import { fromSave } from '../../tactics/fm'
import { check } from './client'
import { listPlayers } from './players'

export async function listTactics(careerId: string): Promise<TacticRow[]> {
  return check(
    await supabase
      .from('tactics')
      .select('*')
      .eq('career_id', careerId)
      // The save's tactics first, in FM's order (the primary tactic first), then the user's own
      .order('save_index', { ascending: true, nullsFirst: false })
      .order('created_at'),
  )
}

export async function saveTactic(
  careerId: string,
  id: string | null,
  input: Partial<Omit<TacticRow, 'id' | 'career_id' | 'created_at' | 'updated_at'>>,
): Promise<TacticRow> {
  const q = id
    ? supabase.from('tactics').update(input).eq('id', id)
    : supabase.from('tactics').insert({ ...input, career_id: careerId })
  return check(await q.select('*').single()) as TacticRow
}

export async function deleteTactic(id: string): Promise<void> {
  check(await supabase.from('tactics').delete().eq('id', id))
}

/**
 * Tactics from the save: new ones are added with the save's current XI as preferred XI;
 * existing ones are updated from the save (shape, roles, instructions), keeping the
 * preferred XI and notes. Codes are read with Settings > Roles, Instructions and FM codes.
 */
export async function importSaveTactics(careerId: string, data: SaveTactics): Promise<number> {
  const existing = await listTactics(careerId)
  const players = await listPlayers(careerId)
  const config = mergeConfig(await loadStoredConfig())
  const byUid = new Map(players.map((p) => [p.fm_uid, p.id]))
  const starters = data.selection.filter((s) => !s.substitute)
  // The save's selection is the XI of the primary tactic (FM's first)
  const primary = Math.min(...data.tactics.map((t) => t.index))
  for (const t of data.tactics) {
    const old = existing.find((x) => x.save_index === t.index)
    const read = fromSave(t, config.roles, config.fmCodes)
    const slots: TacticSlot[] = read.slots.map((s, i) => ({
      ...s,
      // A role the save names wins; otherwise the user's earlier choice stays
      role: s.role ?? old?.slots[i]?.role ?? null,
      roleOop: s.roleOop ?? old?.slots[i]?.roleOop ?? null,
      player:
        old?.slots[i]?.player ??
        (t.index === primary
          ? byUid.get(starters.find((x) => x.slot === t.slots[i].number)?.uniqueId ?? -1)
          : null) ??
        null,
      // Replacements are only chosen in the app
      ...(old?.slots[i]?.backups ? { backups: old.slots[i].backups } : {}),
    }))
    await saveTactic(careerId, old?.id ?? null, {
      name: t.name,
      style: t.style,
      mentality: read.mentality,
      slots,
      instructions: read.team ? { team: read.team } : (old?.instructions ?? {}),
      save_index: t.index,
    })
  }
  return data.tactics.length
}

export async function getMatchLog(careerId: string, key: string): Promise<MatchLogRow | null> {
  return check(
    await supabase
      .from('match_log')
      .select('*')
      .eq('career_id', careerId)
      .eq('match_key', key)
      .maybeSingle(),
  ) as MatchLogRow | null
}

export async function listMatchLog(careerId: string): Promise<MatchLogRow[]> {
  return check(await supabase.from('match_log').select('*').eq('career_id', careerId))
}

export async function saveMatchLog(
  careerId: string,
  input: Omit<MatchLogRow, 'id' | 'career_id'>,
): Promise<void> {
  check(
    await supabase
      .from('match_log')
      .upsert({ ...input, career_id: careerId }, { onConflict: 'career_id,match_key' }),
  )
}
