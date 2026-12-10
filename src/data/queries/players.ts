import type { DevSnapshot } from '../../lib/development'
import { supabase } from '../../lib/supabase'
import { byLastName } from '../../lib/names'
import type { ImportRow, PlayerRow, SnapshotRow } from '../db'
import { FOCUS_KEY } from '../../training/focus'
import { check } from './client'
import { stableJson } from './saveImport'

export async function listPlayers(careerId: string): Promise<PlayerRow[]> {
  const rows = check(
    await supabase.from('players').select('*').eq('career_id', careerId),
  ) as PlayerRow[]
  // Every list starts sorted by last name (or nickname)
  return rows.map(ownNumberOnly).sort(byLastName)
}

/**
 * A player joining the club has no squad number here yet: the save gives his current club's,
 * kept as "Current squad number" for his contract box.
 */
const ownNumberOnly = (p: PlayerRow): PlayerRow =>
  p.extra?.Joining && p.squad_number != null
    ? {
        ...p,
        squad_number: null,
        extra: { ...p.extra, 'Current squad number': String(p.squad_number) },
      }
    : p

export async function getPlayer(id: string): Promise<PlayerRow> {
  return ownNumberOnly(check(await supabase.from('players').select('*').eq('id', id).single()))
}

export async function listSnapshots(playerId: string): Promise<SnapshotRow[]> {
  return check(
    await supabase
      .from('player_snapshots')
      .select('id, player_id, season, age, attributes, extra, created_at')
      .eq('player_id', playerId)
      .order('created_at'),
  )
}

/**
 * Older save imports were logged twice (a squad line named "FM save", then the contracts and
 * stats line with the file name, seconds apart). This folds each pair into the second line:
 * each player's two development copies become one, and the extra line goes.
 */
export async function mergeImportPairs(careerId: string): Promise<number> {
  const rows = (
    check(
      await supabase
        .from('imports')
        .select('*')
        .eq('career_id', careerId)
        .eq('view_type', 'FM save')
        .order('created_at'),
    ) as ImportRow[]
  ).map((r) => ({ ...r, t: Date.parse(r.created_at) }))
  let merged = 0
  for (let i = 0; i < rows.length - 1; i++) {
    const squad = rows[i]
    const rest = rows[i + 1]
    if (squad.file_name !== 'FM save' || rest.file_name === 'FM save') continue
    if (rest.t - squad.t > 120_000) continue
    const snaps = check(
      await supabase
        .from('player_snapshots')
        .select('id, player_id, import_id, extra')
        .in('import_id', [squad.id, rest.id]),
    ) as { id: string; player_id: string; import_id: string; extra: Record<string, string> }[]
    const statsOf = new Map(
      snaps.filter((x) => x.import_id === rest.id).map((x) => [x.player_id, x]),
    )
    // The squad copy keeps the attributes and takes the stats; the stats-only copy goes
    for (const x of snaps.filter((y) => y.import_id === squad.id)) {
      const stats = statsOf.get(x.player_id)
      check(
        await supabase
          .from('player_snapshots')
          .update({ import_id: rest.id, extra: { ...x.extra, ...stats?.extra } })
          .eq('id', x.id),
      )
    }
    const statsOnly = snaps.filter((x) => x.import_id === rest.id).map((x) => x.id)
    if (statsOnly.length)
      check(await supabase.from('player_snapshots').delete().in('id', statsOnly))
    check(await supabase.from('imports').update({ row_count: squad.row_count }).eq('id', rest.id))
    check(await supabase.from('imports').delete().eq('id', squad.id))
    merged++
    i++
  }
  return merged
}

/** Which copies the clean-up deletes, and which keep only their positions (see below). */
export function planTidy(
  all: {
    id: string
    player_id: string
    age: number | null
    attributes: Record<string, unknown>
    extra: Record<string, string> | null
  }[],
) {
  type Copy = (typeof all)[number]
  const byPlayer = new Map<string, Copy[]>()
  for (const c of all) byPlayer.set(c.player_id, [...(byPlayer.get(c.player_id) ?? []), c])
  const drop: string[] = []
  const slim: { id: string; extra: Record<string, string> }[] = []
  for (const copies of byPlayer.values()) {
    let kept: Copy | null = null
    for (const c of copies) {
      // Copies with no attributes held only stats: nothing for Development
      const empty = !Object.keys(c.attributes ?? {}).length
      const same =
        kept &&
        kept.age === c.age &&
        (kept.extra?.positions ?? null) === (c.extra?.positions ?? null) &&
        stableJson(kept.attributes) === stableJson(c.attributes)
      if (empty || same) {
        drop.push(c.id)
        continue
      }
      kept = c
      const extra: Record<string, string> = c.extra?.positions
        ? { positions: c.extra.positions }
        : {}
      if (Object.keys(c.extra ?? {}).length !== Object.keys(extra).length)
        slim.push({ id: c.id, extra })
    }
  }
  return { drop, slim }
}

/**
 * One-time clean-up of development copies made before copies were kept only on change:
 * a copy identical to the player's previous one (attributes, age, positions) is deleted,
 * and season stats are taken out of the copies that stay. Returns the copies removed.
 */
export async function tidyDevelopmentCopies(careerId: string): Promise<number> {
  type Copy = {
    id: string
    player_id: string
    age: number | null
    attributes: Record<string, unknown>
    extra: Record<string, string> | null
    created_at: string
  }
  const all: Copy[] = []
  for (let from = 0; ; from += 1000) {
    const rows = check(
      await supabase
        .from('player_snapshots')
        .select('id, player_id, age, attributes, extra, created_at')
        .eq('career_id', careerId)
        .order('created_at')
        .range(from, from + 999),
    ) as Copy[]
    all.push(...rows)
    if (rows.length < 1000) break
  }
  const { drop, slim } = planTidy(all)
  for (let i = 0; i < drop.length; i += 200)
    check(
      await supabase
        .from('player_snapshots')
        .delete()
        .in('id', drop.slice(i, i + 200)),
    )
  for (const x of slim)
    check(await supabase.from('player_snapshots').update({ extra: x.extra }).eq('id', x.id))
  return drop.length
}

export async function listImports(careerId: string): Promise<ImportRow[]> {
  return check(
    await supabase
      .from('imports')
      .select('*')
      .eq('career_id', careerId)
      .order('created_at', { ascending: false })
      .limit(20),
  )
}

/** All attribute snapshots of a career (for the development page). */
export async function listCareerSnapshots(careerId: string): Promise<DevSnapshot[]> {
  return check(
    await supabase
      .from('player_snapshots')
      .select('player_id, created_at, season, attributes')
      .eq('career_id', careerId)
      .neq('attributes', '{}')
      .order('created_at'),
  )
}

/** Sets or clears (null) some of a player's extra fields, keeping the rest. */
export async function setPlayerExtra(
  player: PlayerRow,
  patch: Record<string, string | null>,
): Promise<void> {
  const extra = { ...player.extra }
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete extra[k]
    else extra[k] = v
  }
  check(await supabase.from('players').update({ extra }).eq('id', player.id))
}

/** Sets a player's individual training focus by name (kept in extra, untouched by imports). */
export async function setPlayerFocus(player: PlayerRow, focus: string | null): Promise<void> {
  const extra = { ...player.extra }
  if (focus) extra[FOCUS_KEY] = focus
  else delete extra[FOCUS_KEY]
  check(await supabase.from('players').update({ extra }).eq('id', player.id))
}

/** Sets a player's personality by hand (kept by later imports that cannot work it out). */
export async function setPlayerPersonality(id: string, personality: string): Promise<void> {
  check(await supabase.from('players').update({ personality }).eq('id', id))
}
