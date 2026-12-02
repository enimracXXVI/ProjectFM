/**
 * World database: every player from an FMSuperScout dump in a compact, compressed file
 * (one row per player, attributes in a fixed order) stored in Supabase Storage and cached
 * on each device.
 */
import { ATTRIBUTE_INFO } from '../data/attributeInfo'
import type { Region } from '../data/regions'
import {
  HIDDEN_PLAYER_ATTRS,
  PERSONALITY_KEYS,
  playerFromDump,
  type Dump,
  type DumpMeta,
  type DumpPerson,
  type LeagueInfo,
} from '../import/dump'
import type { AttributeValue } from '../import/types'

export const WORLD_VERSION = 1

/** Attribute order of each row's `attrs` array. */
export const WORLD_ATTRS = Object.keys(ATTRIBUTE_INFO)
/** Hidden values kept per player (files saved before personality was added hold only the first five). */
export const WORLD_HIDDEN = [...HIDDEN_PLAYER_ATTRS, ...PERSONALITY_KEYS.map(([, label]) => label)]
/** Order of each row's position ratings. */
export const WORLD_POSITIONS = [
  'GK',
  'SW',
  'DL',
  'DC',
  'DR',
  'WBL',
  'DM',
  'WBR',
  'ML',
  'MC',
  'MR',
  'AML',
  'AMC',
  'AMR',
  'ST',
]

// Row layout (positions in the array)
export type WorldRow = [
  id: number,
  name: string,
  age: number | null,
  nation: string | null,
  secondNation: string | null,
  club: string | null,
  division: string | null,
  positions: string | null,
  height: number | null,
  ca: number | null,
  pa: number | null,
  /** In the dump's currency (GBP). */
  value: number | null,
  /** Weekly, in the dump's currency (GBP). */
  wage: number | null,
  expires: string | null,
  listed: 0 | 1,
  attrs: number[],
  hidden: number[],
  /** Personality name (absent in files saved before it was added). */
  personality?: string | null,
  /** Last name and nickname from the FM save (absent in older files). */
  lastName?: string | null,
  commonName?: string | null,
  /** Trait numbers from the FM save (absent in older files). */
  traits?: number[] | null,
  /** Foot strengths 1–20 (absent in older files). */
  footLeft?: number | null,
  footRight?: number | null,
  /** Club Unique ID, position ratings (WORLD_POSITIONS order), squad number, birth date. */
  clubId?: number | null,
  ratings?: number[] | null,
  squadNo?: number | null,
  dob?: string | null,
  /** Club reputation (0–10000) and league (FM competition database id). */
  clubRep?: number | null,
  league?: number | null,
  /** Nation the club is from: "Based in" (reader 23). */
  basedIn?: string | null,
  /** 1 for a player at a women's club (reader 26). */
  women?: 1 | null,
  /** The club team he is in: 0 or null first team, 1+ a reserve or youth team. */
  team?: number | null,
]

export interface WorldFile {
  version: number
  meta: DumpMeta
  attrs: string[]
  hidden: string[]
  rows: WorldRow[]
  /** Leagues by FM competition database id (files built from saves, reader 20). */
  leagues?: Record<string, LeagueInfo>
  /** Worked out by the app: each club's level (0–100) by its Unique ID (Settings > Leagues). */
  clubLevels?: Record<string, number>
}

/** FM's "not set" marker for reputation. */
const UNSET_REP = 0xffff

/**
 * Leaves out people FM has generated but not brought into the game yet: no club and an
 * unset reputation (their names are not readable, the dump shows "?"). FMSuperScout's own
 * app hides the same players.
 */
export function isActivePlayer(p: DumpPerson): boolean {
  const rep = (p as unknown as { worldRep?: number }).worldRep
  if (!p.club && rep === UNSET_REP) return false
  return p.name !== '?'
}

/** A position rating from the reader's keys (strikers are "STC" there). */
const ratingOf = (r: Record<string, number>, k: string) =>
  r[k] ?? (k === 'ST' ? r.STC : undefined) ?? 0

/** Builds the world file from a parsed dump. */
export function buildWorld(dump: Dump): WorldFile {
  // One row per player: the save can list a player twice (World showed Bremer twice)
  const seen = new Set<number>()
  const unique = dump.players.filter(isActivePlayer).filter((p) => {
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
  const rows: WorldRow[] = unique.map((p) => {
    const ip = playerFromDump(p)
    const num = (v: AttributeValue | undefined) => (typeof v === 'number' ? v : 0)
    const raw = p as unknown as Record<string, unknown>
    return [
      p.id,
      p.name,
      p.age ?? null,
      ip.nation,
      ip.second_nation,
      p.club || null,
      (raw.div as string) || null,
      ip.positions,
      p.height ?? null,
      p.ca ?? null,
      p.pa ?? null,
      typeof raw.value === 'number' ? raw.value : null,
      typeof raw.wage === 'number' ? raw.wage : null,
      (raw.expires as string) || null,
      raw.listed ? 1 : 0,
      WORLD_ATTRS.map((a) => num(ip.attributes[a])),
      WORLD_HIDDEN.map((h) => Number(ip.extra[h] ?? 0)),
      ip.personality,
      ip.extra['Last name'] ?? null,
      ip.extra['Common name'] ?? null,
      Array.isArray(raw.traits) && raw.traits.length ? (raw.traits as number[]) : null,
      p.footLeft || null,
      p.footRight || null,
      p.clubId || null,
      p.posRatings ? WORLD_POSITIONS.map((k) => ratingOf(p.posRatings!, k)) : null,
      p.squadNo || null,
      p.dob || null,
      p.clubRep || null,
      p.league || null,
      p.basedIn || null,
      p.women ? 1 : null,
      p.teamType || null,
    ]
  })
  return {
    version: WORLD_VERSION,
    meta: dump.meta,
    attrs: WORLD_ATTRS,
    hidden: WORLD_HIDDEN,
    rows,
    leagues: dump.leagues,
  }
}

export interface WorldPlayer {
  id: number
  name: string
  age: number | null
  nation: string | null
  secondNation: string | null
  club: string | null
  division: string | null
  positions: string | null
  height: number | null
  ca: number | null
  pa: number | null
  value: number | null
  wage: number | null
  expires: string | null
  listed: boolean
  attributes: Record<string, AttributeValue>
  hidden: Record<string, number>
  personality: string | null
  lastName: string | null
  commonName: string | null
  /** FM's player traits by the number the save stores them under. */
  traits: number[]
  /** Foot strengths 1–20, null when the file has none. */
  footLeft: number | null
  footRight: number | null
  clubId: number | null
  /** Position ratings 1–20 by spot (empty in older files). */
  ratings: Record<string, number>
  squadNo: number | null
  dob: string | null
  clubRep: number | null
  league: number | null
  basedIn: string | null
  /** At a women's club. */
  women: boolean
}

/** Expands a row into a player object (done on demand: the file holds tens of thousands). */
export function rowToPlayer(file: WorldFile, r: WorldRow): WorldPlayer {
  const attributes: Record<string, AttributeValue> = {}
  file.attrs.forEach((a, i) => {
    if (r[15][i]) attributes[a] = r[15][i]
  })
  const hidden: Record<string, number> = {}
  file.hidden.forEach((h, i) => {
    if (r[16][i]) hidden[h] = r[16][i]
  })
  return {
    personality: r[17] ?? null,
    lastName: r[18] ?? null,
    commonName: r[19] ?? null,
    traits: r[20] ?? [],
    footLeft: r[21] ?? null,
    footRight: r[22] ?? null,
    clubId: r[23] ?? null,
    ratings: Object.fromEntries(
      (r[24] ?? []).map((v, i) => [WORLD_POSITIONS[i], v] as const).filter(([, v]) => v > 0),
    ),
    squadNo: r[25] ?? null,
    dob: r[26] ?? null,
    clubRep: r[27] ?? null,
    league: r[28] ?? null,
    basedIn: r[29] ?? null,
    women: r[30] === 1,
    id: r[0],
    name: r[1],
    age: r[2],
    nation: r[3],
    secondNation: r[4],
    club: r[5],
    division: r[6],
    positions: r[7],
    height: r[8],
    ca: r[9],
    pa: r[10],
    value: r[11],
    wage: r[12],
    expires: r[13],
    listed: r[14] === 1,
    attributes,
    hidden,
  }
}

// --- Nations ↔ regions ---

const ALIASES: Record<string, string> = {
  ireland: 'republic of ireland',
  uae: 'united arab emirates',
  'timor leste': 'east timor',
}

/** Loose key so "Bosnia & Herzegovina", "St. Barthélemy" and "The Bahamas" match the region lists. */
export function nationKey(name: string): string {
  const k = name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/^st\.?\s/, 'saint ')
    .replace(/^the\s/, '')
    .replace(/[-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return ALIASES[k] ?? k
}

/** Nation (any spelling) → region id. */
export function regionLookup(regions: Region[]): (nation: string | null) => string | null {
  const map = new Map<string, string>()
  for (const r of regions) for (const c of r.countries) map.set(nationKey(c), r.id)
  return (nation) => (nation ? (map.get(nationKey(nation)) ?? null) : null)
}

/** Lower-case text without accents, for searching names. */
export function searchKey(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}
