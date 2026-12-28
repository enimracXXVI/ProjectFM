import { step } from '../../lib/step'
import { TRAINING_KEYS } from '../../training/individual'
import { supabase } from '../../lib/supabase'
import { jobTitle, STAFF_ATTRS } from '../staffJobs'
import { personalityName } from '../../lib/personality'
import { scaleWord } from '../staffInfo'
import { relabel } from '../../lib/learned'
import { knowledgeMins, labelKnowledge } from '../../lib/knowledge'
import { withValue } from '../../lib/valueWord'
import { loadStoredConfig, mergeConfig } from '../config'
import { closeSeasonIfNew, recordLeavers, saveSeasonOf } from '../seasons'
import { applyImportWords, DUMP_PRESENT, type DumpSummary } from '../../import/dump'
import type { CoreField } from '../../import/fields'
import type { ImportColumns, ImportedPlayer } from '../../import/types'
import {
  SAVE_CONTRACT_KEYS,
  SAVE_STATS_KEYS,
  fmNation,
  mergeKnowledge,
  saveScouts,
  saveUpdates,
  type SaveData,
} from '../../import/save'
import type { Career, PlayerRow } from '../db'
import { check, isMissingColumn } from './client'
import { listPlayers } from './players'
import { listStaff, saveScouting } from './staff'

interface ImportSummary {
  added: number
  updated: number
  left: number
}

const CORE_FIELDS = [
  'fm_uid',
  'name',
  'positions',
  'squad_number',
  'age',
  'nation',
  'second_nation',
  'height_cm',
  'left_foot',
  'right_foot',
  'personality',
] as const satisfies readonly (keyof ImportedPlayer)[]

type ExistingPlayer = Pick<
  PlayerRow,
  (typeof CORE_FIELDS)[number] | 'id' | 'attributes' | 'extra' | 'in_squad'
>

/**
 * Combines an imported row with what is already stored, so importing a different FM view
 * (e.g. stats or contracts) never wipes data that view doesn't contain.
 * Columns present in the file win, even when empty (e.g. an injury that has healed).
 */
export function mergePlayer(
  existing: ExistingPlayer | undefined,
  incoming: ImportedPlayer,
  present: { core: Set<string>; attributes: Set<string>; extra: Set<string> },
): Omit<ImportedPlayer, never> {
  if (!existing) return incoming
  const merged = { ...incoming } as Record<string, unknown>
  for (const f of CORE_FIELDS) {
    if (!present.core.has(f)) merged[f] = existing[f]
  }
  // A personality the app could not work out never wipes one already known (or set by hand)
  if (merged.personality == null) merged.personality = existing.personality
  const attributes = { ...existing.attributes }
  for (const a of present.attributes) delete attributes[a]
  const extra = { ...existing.extra }
  for (const e of present.extra) delete extra[e]
  return {
    ...(merged as unknown as ImportedPlayer),
    attributes: { ...attributes, ...incoming.attributes },
    extra: { ...extra, ...incoming.extra },
  }
}

export const stableJson = (o: Record<string, unknown>) =>
  JSON.stringify(
    Object.keys(o ?? {})
      .sort()
      .map((k) => [k, o[k]]),
  )

/** Each player's most recent development copy (read newest first, page by page). */
async function lastCopies(careerId: string, wanted: Set<string>) {
  type Copy = {
    player_id: string
    age: number | null
    attributes: Record<string, unknown>
    extra: Record<string, string> | null
  }
  const last = new Map<string, Copy>()
  const page = 1000
  for (let from = 0; last.size < wanted.size; from += page) {
    const rows = check(
      await supabase
        .from('player_snapshots')
        .select('player_id, age, attributes, extra, created_at')
        .eq('career_id', careerId)
        .order('created_at', { ascending: false })
        .range(from, from + page - 1),
    ) as Copy[]
    for (const r of rows) if (!last.has(r.player_id)) last.set(r.player_id, r)
    if (rows.length < page) break
  }
  return last
}

type Named = { fm_uid: number | null; name: string }

/**
 * Pairs each imported player with his stored row: by FM Unique ID, else by name, but a name
 * only pairs players without a Unique ID on one side (a newgen named like a former player is a
 * new player). The save can list a player twice: he counts once. Each stored row is taken
 * once, so one write never touches a row twice.
 */
export function matchPlayers<P extends Named, E extends Named>(
  players: P[],
  existing: E[],
): { incoming: P; match: E | undefined }[] {
  const byUid = new Map(existing.filter((p) => p.fm_uid != null).map((p) => [p.fm_uid, p]))
  const byName = new Map<string, E>()
  for (const p of existing)
    if (!byName.has(p.name.toLowerCase())) byName.set(p.name.toLowerCase(), p)
  const seenUid = new Set<number>()
  const taken = new Set<E>()
  const out: { incoming: P; match: E | undefined }[] = []
  for (const p of players) {
    if (p.fm_uid != null) {
      if (seenUid.has(p.fm_uid)) continue
      seenUid.add(p.fm_uid)
    }
    let match = p.fm_uid != null ? byUid.get(p.fm_uid) : undefined
    if (!match) {
      const named = byName.get(p.name.toLowerCase())
      if (named && (named.fm_uid == null || p.fm_uid == null)) match = named
    }
    if (match && taken.has(match)) match = undefined
    if (match) taken.add(match)
    out.push({ incoming: p, match })
  }
  return out
}

/** Stored players paired with more than one imported player, as "Name (FM ID): A (ID 1), B (ID 2)". */
export function duplicatePairs<P extends Named, E extends Named & { id: string }>(
  matched: { incoming: P; match: E | undefined }[],
): string[] {
  const by = new Map<string, { match: E; incoming: P[] }>()
  for (const { incoming, match } of matched)
    if (match) {
      const g = by.get(match.id) ?? { match, incoming: [] }
      g.incoming.push(incoming)
      by.set(match.id, g)
    }
  const id = (p: Named) => `${p.name} (FM ID ${p.fm_uid ?? 'none'})`
  return [...by.values()]
    .filter((g) => g.incoming.length > 1)
    .map((g) => `${g.incoming.map(id).join(' and ')} were all paired with stored ${id(g.match)}`)
}

/**
 * Saves parsed players into a career.
 * Matches on FM Unique ID (falls back to name), merges with stored data, records a
 * snapshot per player for development history, and for full-squad imports marks
 * players missing from the file as gone.
 */
async function importPlayers(opts: {
  careerId: string
  season: string | null
  importId: string
  players: ImportedPlayer[]
  columns: ImportColumns
  markMissingAsLeft: boolean
}): Promise<ImportSummary> {
  const { careerId, season, importId, players, columns, markMissingAsLeft } = opts

  const present = {
    core: new Set<string>(),
    attributes: new Set<string>(),
    extra: new Set<string>(),
  }
  for (const { target } of columns) {
    if (target.kind === 'core') present.core.add(target.field)
    else if (target.kind === 'attribute') present.attributes.add(target.name)
    else present.extra.add(target.key)
  }

  const existing = check(
    await supabase
      .from('players')
      .select(['id', 'attributes', 'extra', 'in_squad', ...CORE_FIELDS].join(', '))
      .eq('career_id', careerId),
  ) as unknown as ExistingPlayer[]
  const matched = matchPlayers(players, existing)
  const updates = matched
    .filter((m) => m.match)
    .map(({ incoming, match }) => ({
      id: match!.id,
      career_id: careerId,
      ...mergePlayer(match, incoming, present),
      in_squad: true,
    }))
  const inserts = matched
    .filter((m) => !m.match)
    .map(({ incoming }) => ({ career_id: careerId, ...incoming, in_squad: true }))

  // Separate batches: PostgREST bulk writes need the same columns in every row
  const saved: Pick<PlayerRow, 'id' | 'fm_uid' | 'name'>[] = []
  // One write can't touch a stored player twice: say who, rather than the database's riddle
  const twice = duplicatePairs(matched)
  if (twice.length) throw new Error(`Saving players failed: ${twice.join('; ')}`)
  if (updates.length) {
    await step('Updating players', async () =>
      saved.push(
        ...check(await supabase.from('players').upsert(updates).select('id, fm_uid, name')),
      ),
    )
  }
  if (inserts.length) {
    await step('Adding new players', async () =>
      saved.push(
        ...check(await supabase.from('players').insert(inserts).select('id, fm_uid, name')),
      ),
    )
  }

  const savedId = (p: ImportedPlayer) =>
    saved.find((s) => (p.fm_uid != null ? s.fm_uid === p.fm_uid : s.name === p.name))?.id
  // Development copies: attributes, age and positions only, and only when one of them changed
  // since the player's last copy (FM moves attributes slowly; most imports change nothing)
  const last = await lastCopies(careerId, new Set(saved.map((x) => x.id)))
  const snapshots = matched
    .map((m) => m.incoming)
    .map((p) => ({
      player_id: savedId(p),
      career_id: careerId,
      import_id: importId,
      season,
      age: p.age,
      attributes: p.attributes,
      extra: p.positions ? { positions: p.positions } : {},
    }))
    .filter((x) => {
      if (!x.player_id) return false
      const before = last.get(x.player_id)
      return (
        !before ||
        before.age !== x.age ||
        (before.extra?.positions ?? null) !== (x.extra.positions ?? null) ||
        stableJson(before.attributes) !== stableJson(x.attributes)
      )
    })
  if (snapshots.length)
    await step('Saving development copies', async () =>
      check(await supabase.from('player_snapshots').insert(snapshots)),
    )

  let left = 0
  if (markMissingAsLeft) {
    const keep = new Set(saved.map((s) => s.id))
    const gone = existing.filter((p) => p.in_squad && !keep.has(p.id)).map((p) => p.id)
    if (gone.length) {
      await step('Marking players who left', async () => {
        const rows = check(
          await supabase.from('players').update({ in_squad: false }).in('id', gone).select('*'),
        ) as PlayerRow[]
        await recordLeavers(careerId, rows)
      })
      left = gone.length
    }
  }

  return { added: inserts.length, updated: updates.length, left }
}

/** What one FM save import changed. */
interface FmImportResult {
  season: string | null
  players: ImportSummary
  staffAdded: number
  staffUpdated: number
  staffRemoved: number
  staffNeedsUpdate: boolean
}

/**
 * Imports an FM save into a career in one go. The save is the truth: every player at the club
 * (all teams) is added or updated (attributes, profile, contract, season stats, feet, number,
 * team) with one development copy each, players no longer at the club leave the squad, and the
 * staff list becomes the save's. A save from a new season first closes the old one.
 */
export async function importFmSave(opts: {
  career: Career
  data: SaveData
  summary: DumpSummary
  fileName: string
}): Promise<FmImportResult> {
  const { career, data, summary, fileName } = opts
  const config = mergeConfig(await loadStoredConfig())
  const season = await step('Closing the last season', async () =>
    closeSeasonIfNew(
      career,
      saveSeasonOf(data.competitions?.season, data.gameDate, config.seasonStartMonth),
      await listPlayers(career.id),
    ),
  )
  const importRow = await step(
    'Recording the import',
    async () =>
      check(
        await supabase
          .from('imports')
          .insert({
            career_id: career.id,
            view_type: 'FM save',
            file_name: fileName,
            season,
            row_count: summary.players.length,
          })
          .select('id')
          .single(),
      ) as { id: string },
  )

  // Contract, season stats (all competitive matches) and feet, by Unique ID
  const fromSave = new Map(saveUpdates(data, 'overall', config).map((u) => [u.uniqueId, u]))
  const chosen = summary.players.map(({ player, team, squadNo }) => {
    let p = team && team !== 'first' ? { ...player, extra: { ...player.extra, team } } : player
    if (p.extra.Morale)
      p = { ...p, extra: { ...p.extra, Morale: relabel(p.extra.Morale, config.learned.morale) } }
    p = applyImportWords(p, config)
    const u = p.fm_uid != null ? fromSave.get(p.fm_uid) : undefined
    return {
      ...p,
      squad_number: squadNo,
      left_foot: u?.leftFoot ?? p.left_foot,
      right_foot: u?.rightFoot ?? p.right_foot,
      extra: {
        ...p.extra,
        ...u?.contract,
        ...u?.stats,
        ...(u?.traits != null ? { Traits: u.traits } : {}),
        ...u?.training,
        ...u?.names,
      },
    }
  })

  // Every field the save provides replaces what was stored (a blank clears it)
  const attributeNames = new Set(chosen.flatMap((p) => Object.keys(p.attributes)))
  const columns: ImportColumns = [
    ...[...DUMP_PRESENT.core, 'squad_number', 'left_foot', 'right_foot'].map((field) => ({
      header: field,
      target: { kind: 'core' as const, field: field as CoreField },
    })),
    ...[...attributeNames].map((name) => ({
      header: name,
      target: { kind: 'attribute' as const, name },
    })),
    ...[
      ...DUMP_PRESENT.extra,
      'team',
      // Cleared once the player has joined (or the move fell through)
      'Joining',
      'Traits',
      ...SAVE_CONTRACT_KEYS,
      'Full name',
      ...SAVE_STATS_KEYS,
      // Only the game date: training roles, focus, intensity and rest are set in the app, an
      // import keeps them
      TRAINING_KEYS.asOf,
    ].map((key) => ({
      header: key,
      target: { kind: 'extra' as const, key },
    })),
  ]
  const players = await importPlayers({
    careerId: career.id,
    season,
    importId: importRow.id,
    players: chosen,
    columns,
    markMissingAsLeft: true,
  })

  // Staff: everyone on FM's staff screen (needs migration 0007), else the scouts only
  let staff: { added: number; updated: number; removed?: number; needsUpdate: boolean }
  try {
    staff = {
      ...(await step('Saving staff', () => importAllStaff(career, data))),
      needsUpdate: false,
    }
  } catch (e) {
    if (!isMissingColumn(e)) throw e
    staff = {
      ...(await step('Saving scouts', () => importScoutsOnly(career, data))),
      needsUpdate: true,
    }
  }
  return {
    season,
    players,
    staffAdded: staff.added,
    staffUpdated: staff.updated,
    staffRemoved: staff.removed ?? 0,
    staffNeedsUpdate: staff.needsUpdate,
  }
}

async function importScoutsOnly(career: Career, data: SaveData) {
  const staff = await listStaff(career.id)
  const {
    learned,
    personalityRules,
    knowledgeLevels,
    knowledgeMins: savedMins,
  } = mergeConfig(await loadStoredConfig())
  const mins = knowledgeMins(knowledgeLevels, savedMins, learned.knowledge)
  let scoutsAdded = 0
  let scoutsUpdated = 0
  for (const raw of saveScouts(data, personalityRules)) {
    const s = {
      ...raw,
      knowledge: raw.knowledge.map((k) => ({
        ...k,
        level: labelKnowledge(k.level, knowledgeLevels, mins),
      })),
    }
    const match =
      staff.find((x) => x.fm_uid === s.fm_uid) ??
      staff.find((x) => x.name.toLowerCase() === s.name.toLowerCase())
    if (match) {
      check(
        await supabase
          .from('staff')
          .update({
            fm_uid: s.fm_uid,
            role: s.role,
            age: s.age ?? match.age,
            personality: s.personality ?? match.personality,
            attributes: { ...match.attributes, ...s.attributes },
            knowledge: mergeKnowledge(s.knowledge, match.knowledge),
          })
          .eq('id', match.id),
      )
      scoutsUpdated++
    } else {
      check(
        await supabase.from('staff').insert({
          career_id: career.id,
          fm_uid: s.fm_uid,
          name: s.name,
          role: s.role,
          age: s.age,
          personality: s.personality,
          attributes: s.attributes,
          knowledge: s.knowledge,
        }),
      )
      scoutsAdded++
    }
  }
  return { added: scoutsAdded, updated: scoutsUpdated }
}

/** Every member of staff from the save: job, team, attributes, personality, names. */
async function importAllStaff(career: Career, data: SaveData) {
  const staff = await listStaff(career.id)
  const {
    learned,
    staffScale,
    staffScaleMin,
    personalityRules,
    knowledgeLevels,
    knowledgeMins: savedMins,
  } = mergeConfig(await loadStoredConfig())
  const mins = knowledgeMins(knowledgeLevels, savedMins, learned.knowledge)
  const scouts = new Map(saveScouts(data, personalityRules).map((s) => [s.fm_uid, s]))
  let added = 0
  let updated = 0
  const kept = new Set<string>()
  for (const raw of data.staff ?? []) {
    const title = jobTitle(raw.job, learned.jobs)
    const scout = scouts.get(raw.uniqueId)
    const attributes: Record<string, string> = {}
    for (const [key, label, scale] of STAFF_ATTRS) {
      const v = raw.attributes?.[key]
      if (typeof v === 'number' && v > 0) {
        const n = Math.floor(v / scale)
        attributes[label] = withValue(scaleWord(n, staffScale, staffScaleMin), n)
      }
    }
    const knowledge = (scout?.knowledge ?? []).map((k) => ({
      ...k,
      level: labelKnowledge(k.level, knowledgeLevels, mins),
    }))
    const extra: Record<string, string> = {}
    if (raw.lastName) extra['Last name'] = raw.lastName
    if (raw.commonName) extra['Common name'] = raw.commonName
    if (raw.contractEnd) extra['Contract expires'] = raw.contractEnd
    const row = {
      fm_uid: raw.uniqueId,
      name: raw.name,
      role: title ?? `Job ${raw.job}`,
      job_code: raw.job,
      team: (['first', 'u21', 'u18'] as const)[raw.team] ?? 'first',
      age: raw.age,
      nation: raw.nation != null ? fmNation(raw.nation) : null,
      personality: raw.personality
        ? personalityName(
            {
              ...raw.personality,
              determination:
                typeof raw.attributes?.determination === 'number'
                  ? Math.floor(raw.attributes.determination / 5)
                  : undefined,
            },
            personalityRules,
          )
        : null,
      attributes,
      extra,
    }
    const match =
      staff.find((x) => x.fm_uid === raw.uniqueId) ??
      staff.find((x) => x.name.toLowerCase() === raw.name.toLowerCase())
    if (match) {
      check(
        await supabase
          .from('staff')
          .update({
            ...row,
            personality: row.personality ?? match.personality,
            attributes: { ...match.attributes, ...attributes },
            extra: { ...match.extra, ...extra },
            ...(scout ? { knowledge: mergeKnowledge(knowledge, match.knowledge) } : {}),
          })
          .eq('id', match.id),
      )
      kept.add(match.id)
      updated++
    } else {
      const created = check(
        await supabase
          .from('staff')
          .insert({ ...row, career_id: career.id, knowledge })
          .select('id')
          .single(),
      ) as { id: string }
      kept.add(created.id)
      added++
    }
  }
  // The staff list is the save's: anyone no longer at the club (sacked, left, retired) goes,
  // and leaves the scouting network with them
  const removed = staff.filter((x) => !kept.has(x.id)).map((x) => x.id)
  if (removed.length && (data.staff ?? []).length) {
    const gone = new Set(removed)
    // Read fresh: the network may have changed since the page loaded
    const fresh = check(
      await supabase.from('careers').select('scouting').eq('id', career.id).single(),
    ) as { scouting: Career['scouting'] }
    const net = fresh.scouting ?? {}
    await saveScouting(career.id, {
      ...net,
      heads: Object.fromEntries(Object.entries(net.heads ?? {}).filter(([, id]) => !gone.has(id))),
      scouts: Object.fromEntries(Object.entries(net.scouts ?? {}).filter(([id]) => !gone.has(id))),
    })
    check(await supabase.from('staff').delete().in('id', removed))
  }
  return { added, updated, removed: removed.length }
}
