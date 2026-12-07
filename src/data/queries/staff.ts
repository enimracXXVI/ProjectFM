import { supabase } from '../../lib/supabase'
import { byLastName } from '../../lib/names'
import type { Career, ScoutingNetwork, StaffRow } from '../db'
import { check } from './client'

export type StaffInput = Omit<StaffRow, 'id' | 'career_id' | 'created_at' | 'fm_uid'>

export async function listStaff(careerId: string): Promise<StaffRow[]> {
  const rows = check(
    await supabase.from('staff').select('*').eq('career_id', careerId),
  ) as StaffRow[]
  return rows.sort(byLastName)
}

export async function saveStaff(
  careerId: string,
  id: string | null,
  input: StaffInput,
): Promise<StaffRow> {
  const query = id
    ? supabase.from('staff').update(input).eq('id', id)
    : supabase.from('staff').insert({ ...input, career_id: careerId })
  return check(await query.select().single())
}

/** Deletes a staff member and removes them from the career's scouting network. */
export async function deleteStaff(career: Career, id: string): Promise<void> {
  const net = career.scouting ?? {}
  const heads = Object.fromEntries(Object.entries(net.heads ?? {}).filter(([, s]) => s !== id))
  const scouts = Object.fromEntries(Object.entries(net.scouts ?? {}).filter(([s]) => s !== id))
  await saveScouting(career.id, { ...net, heads, scouts })
  check(await supabase.from('staff').delete().eq('id', id))
}

export async function saveScouting(careerId: string, scouting: ScoutingNetwork): Promise<void> {
  check(await supabase.from('careers').update({ scouting }).eq('id', careerId))
}
