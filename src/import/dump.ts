/**
 * Reads an FMSuperScout dump.json (written by FMSuperScout's reader when you press F9 in FM).
 * Format reference: FMSuperScout core/Dumper.cs (MIT). Staff attribute keys in the dump are
 * Dutch; the mapping below was checked value by value against FM27's staff screen for 10 scouts.
 */
import { UNKNOWN_WORD, valueOf, withValue } from '../lib/valueWord'
import { personalityName, type PersonalityRule } from '../lib/personality'
import { scaleWord } from '../data/staffInfo'
import type { Team } from '../data/teams'
import type { ImportedPlayer } from './types'

export interface DumpMeta {
  game?: string
  gameVersion?: string
  gameDate?: string
  manager?: string
  myClub?: string
  currency?: string
  source?: string
  /** The ProjectFM save reader that made it (reader 26 on). */
  reader?: number
}

export interface DumpPerson {
  id: number
  name: string
  age?: number
  nat?: string[]
  club?: string
  ownerClub?: string
  ca?: number
  pa?: number
  height?: number
  posArr?: string[]
  teamType?: number
  attrs?: Record<string, number>
  // ProjectFM Reader additions (absent in FMSuperScout dumps)
  footLeft?: number
  footRight?: number
  squadNo?: number
  condition?: number
  morale?: number
  posRatings?: Record<string, number>
  // FM save additions
  /** Club Unique ID (reader 17 and later). */
  clubId?: number | null
  /** Date of birth, yyyy-mm-dd (reader 17 and later). */
  dob?: string | null
  /** Transfer value in the dump's currency (GBP). */
  value?: number | null
  /** Club reputation and the club's league (FM competition database id), reader 20. */
  clubRep?: number | null
  league?: number | null
  /** Nation the club is from ("Based in"), reader 23. */
  basedIn?: string | null
  /** At a women's club (reader 26). */
  women?: boolean
  /** Owned by the managed club and out on loan elsewhere (reader 27). */
  loanedOut?: boolean
  /** Joining the club: the agreed move's start date (yyyy-mm-dd, reader 52). */
  joining?: string
  lastName?: string | null
  commonName?: string | null
  job?: string
  jobId?: number
  adaptability?: number
  ambition?: number
  loyalty?: number
  professionalism?: number
  pressure?: number
  sportsmanship?: number
  temperament?: number
  controversy?: number
  staffAttrs?: Record<string, number>
}

/** A league's size and strength (average reputation of its clubs, 0–10000). */
export interface LeagueInfo {
  name: string | null
  /** FM database id of the league's nation. */
  nation?: number | null
  clubs: number
  rep: number | null
  /** Clubs the save gives no league, grouped by nation (reader 43). */
  notInSave?: boolean
  /** Worked out by the app: squad strength (0–100) and the level shown (Settings > Leagues). */
  strength?: number | null
  level?: number | null
}

export interface Dump {
  meta: DumpMeta
  players: DumpPerson[]
  staff: DumpPerson[]
  /** Leagues by FM competition database id (save imports, reader 20). */
  leagues?: Record<string, LeagueInfo>
}

/** Dump attribute key → ProjectFM attribute name (only where they differ by more than spacing). */
const PLAYER_ATTR: Record<string, string> = {
  LongShots: 'Long Shots',
  OffTheBall: 'Off The Ball',
  PenaltyTaking: 'Penalty Taking',
  AerialReach: 'Aerial Reach',
  CommandOfArea: 'Command Of Area',
  OneOnOnes: 'One On Ones',
  FirstTouch: 'First Touch',
  Teamwork: 'Team Work',
  WorkRate: 'Work Rate',
  LongThrows: 'Long Throws',
  RushingOut: 'Rushing Out (Tendency)',
  Punching: 'Punching (Tendency)',
  FreeKicks: 'Free Kick Taking',
  JumpingReach: 'Jumping Reach',
  NaturalFitness: 'Natural Fitness',
}

/** FM's hidden player attributes, kept apart (shown only with Settings → hidden values on). */
export const HIDDEN_PLAYER_ATTRS = [
  'Consistency',
  'Dirtiness',
  'Important Matches',
  'Injury Proneness',
  'Versatility',
]
const HIDDEN_KEY: Record<string, string> = {
  Consistency: 'Consistency',
  Dirtiness: 'Dirtiness',
  ImportantMatches: 'Important Matches',
  InjuryProneness: 'Injury Proneness',
  Versatility: 'Versatility',
}

/** Personality values (hidden in FM). */
export const PERSONALITY_KEYS = [
  ['ambition', 'Ambition'],
  ['loyalty', 'Loyalty'],
  ['professionalism', 'Professionalism'],
  ['adaptability', 'Adaptability'],
  ['pressure', 'Pressure'],
  ['sportsmanship', 'Sportsmanship'],
  ['temperament', 'Temperament'],
  ['controversy', 'Controversy'],
] as const

/** Values that FM keeps hidden; stored in `extra` and shown only when the user allows it. */
/** Raw values from the ProjectFM Reader, not shown until mapped to FM's display. */
export const READER_EXTRA_KEYS = [
  'Condition',
  'Morale',
  'Reader positions',
  'Last name',
  'Common name',
  'Club ID',
  'Date of birth',
  'Value',
]

export const HIDDEN_EXTRA_KEYS = new Set([
  'CA',
  'PA',
  ...HIDDEN_PLAYER_ATTRS,
  ...PERSONALITY_KEYS.map(([, label]) => label),
])

/**
 * Staff attributes on FM27's Scouting tab. Authority is missing on purpose: no value in the
 * dump matches FM's Authority (the dump's "KV_distributie" disagreed for all 10 scouts checked).
 */
const STAFF_ATTR: Record<string, string> = {
  Data_analyse: 'Analysing Data',
  Aanpassingsvermogen: 'Adaptability',
  Vastberadenheid: 'Determination',
  Motiveren: 'Motivating',
  'Man-management': 'People Management',
  Oordeel_vermogen: 'Judging Player Ability',
  Oordeel_potentie: 'Judging Player Potential',
  Oordeel_staf: 'Judging Staff Ability',
  Onderhandelen: 'Negotiating',
  Tactische_kennis: 'Tactical Knowledge',
}

/** FM job ids for scouting staff. */
const JOB_SCOUT = 14
const JOB_CHIEF_SCOUT = 44

/**
 * FM27 foot strength words and the lowest 1–20 value of each. Checked against the user's
 * squad export (Weak 5–8, Reasonable 9–11, Fairly Strong 12–13, Strong 16, Very Strong 20);
 * the gaps in between follow the same three-point steps. Editable in Settings.
 */
export const DEFAULT_FOOT_WORDS = [
  'Very Weak',
  'Weak',
  'Reasonable',
  'Fairly Strong',
  'Strong',
  'Very Strong',
]
export const DEFAULT_FOOT_MINS = [1, 5, 9, 12, 15, 18]

export function footWord(n: number, words = DEFAULT_FOOT_WORDS, mins = DEFAULT_FOOT_MINS): string {
  return scaleWord(n, words, mins)
}

/** Foot word with the value, as stored: "Very Strong (20)". */
export const footWithValue = (n: number, words?: string[], mins?: number[]) =>
  withValue(footWord(n, words, mins), n)

/** The words from Settings that the import applies on the main thread. */
export interface ImportWords {
  personalityRules: PersonalityRule[]
  footWords: string[]
  footMins: number[]
}

/** "Strong (16)" relabelled with the Settings words; other text is kept. */
function refoot(text: string | null, w: ImportWords): string | null {
  const n = text ? valueOf(text) : null
  return n == null ? text : footWithValue(n, w.footWords, w.footMins)
}

/** Re-applies the Settings personality rules and foot words to an imported player. */
export function applyImportWords(p: ImportedPlayer, w: ImportWords): ImportedPlayer {
  const num = (x: unknown) => {
    const n = typeof x === 'number' ? x : typeof x === 'string' ? Number(x) : NaN
    return Number.isFinite(n) && n > 0 ? n : undefined
  }
  const values = {
    professionalism: num(p.extra.Professionalism),
    pressure: num(p.extra.Pressure),
    ambition: num(p.extra.Ambition),
    temperament: num(p.extra.Temperament),
    loyalty: num(p.extra.Loyalty),
    sportsmanship: num(p.extra.Sportsmanship),
    determination: num(p.attributes.Determination),
    leadership: num(p.attributes.Leadership),
  }
  const known = values.professionalism !== undefined || values.ambition !== undefined
  return {
    ...p,
    left_foot: refoot(p.left_foot, w),
    right_foot: refoot(p.right_foot, w),
    personality: known ? personalityName(values, w.personalityRules) : p.personality,
  }
}

/**
 * FM27 morale words for the reader's 1–20 value, as confirmed by the user for 10 players.
 * Stored with the value, "Excellent (17)"; values not seen yet show as "Unknown (n)".
 */
export const MORALE_WORDS: Record<number, string> = {
  9: 'Fairly Okay',
  13: 'Good',
  15: 'Very Good',
  16: 'Extremely Good',
  17: 'Excellent',
  20: 'Perfect',
}
const moraleWord = (n: number) => withValue(MORALE_WORDS[n] ?? UNKNOWN_WORD, n)

/** The reader's squad number when it found one (255 = not found). */
export const readerSquadNumber = (p: DumpPerson): number | null =>
  p.squadNo != null && p.squadNo > 0 && p.squadNo < 100 ? p.squadNo : null

/** FM27 staff rating word for a 1–20 value. */
export function staffWord(n: number): string {
  if (n <= 3) return 'Unsuited'
  if (n <= 6) return 'Reasonable'
  if (n <= 9) return 'Competent'
  if (n <= 11) return 'Average'
  if (n <= 14) return 'Good'
  if (n <= 17) return 'Very Good'
  if (n <= 19) return 'Outstanding'
  return 'Elite'
}

/** ["AMR", "AMC", "MC"] → "M (C), AM (RC)", in FM's own order and notation. */
export function formatPositions(codes: string[] | undefined): string | null {
  if (!codes?.length) return null
  const parse = (c: string): [string, string] => {
    if (c === 'GK' || c === 'DM' || c === 'SW') return [c, '']
    if (c === 'ST') return ['ST', 'C']
    const m = c.match(/^(AM|WB|D|M)([LRC])$/)
    return m ? [m[1], m[2]] : [c, '']
  }
  const order = ['GK', 'SW', 'D', 'WB', 'DM', 'M', 'AM', 'ST']
  const sides = new Map<string, Set<string>>()
  for (const c of codes) {
    const [base, side] = parse(c)
    if (!sides.has(base)) sides.set(base, new Set())
    if (side) sides.get(base)!.add(side)
  }
  return [...sides.entries()]
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([base, s]) => {
      const ordered = ['R', 'L', 'C'].filter((x) => s.has(x)).join('')
      return ordered ? `${base} (${ordered})` : base
    })
    .join(', ')
}

/** A dump player as a ProjectFM import row (attributes, profile, hidden values in extra). */
export function playerFromDump(p: DumpPerson): ImportedPlayer {
  const attributes: Record<string, number> = {}
  const extra: Record<string, string> = {}
  for (const [k, v] of Object.entries(p.attrs ?? {})) {
    if (HIDDEN_KEY[k]) extra[HIDDEN_KEY[k]] = String(v)
    else attributes[PLAYER_ATTR[k] ?? k] = v
  }
  // ProjectFM Reader values. Condition is stored ×100 (10000 = 100%).
  if (typeof p.condition === 'number' && p.condition >= 0)
    extra.Condition = `${Math.round(p.condition / 100)}%`
  if (typeof p.morale === 'number' && p.morale > 0) extra.Morale = moraleWord(p.morale)
  if (p.posRatings) {
    extra['Reader positions'] = Object.entries(p.posRatings)
      .map(([k, v]) => `${k}:${v}`)
      .join(' ')
  }
  if (p.lastName) extra['Last name'] = p.lastName
  if (p.commonName) extra['Common name'] = p.commonName
  if (p.clubId) extra['Club ID'] = String(p.clubId)
  if (p.dob) extra['Date of birth'] = p.dob
  if (typeof p.value === 'number' && p.value > 0) extra.Value = String(p.value)
  if (p.ca) extra.CA = String(p.ca)
  if (p.pa) extra.PA = String(p.pa)
  for (const [key, label] of PERSONALITY_KEYS) {
    const v = p[key]
    if (typeof v === 'number' && v > 0) extra[label] = String(v)
  }
  return {
    fm_uid: p.id,
    name: p.name,
    positions: formatPositions(p.posArr),
    squad_number: null,
    age: p.age ?? null,
    nation: p.nat?.[0] ?? null,
    second_nation: p.nat?.[1] ?? null,
    height_cm: p.height ?? null,
    left_foot: p.footLeft ? footWithValue(p.footLeft) : null,
    right_foot: p.footRight ? footWithValue(p.footRight) : null,
    personality: personalityName({
      professionalism: p.professionalism,
      pressure: p.pressure,
      ambition: p.ambition,
      temperament: p.temperament,
      loyalty: p.loyalty,
      sportsmanship: p.sportsmanship,
      determination: p.attrs?.Determination,
      leadership: p.attrs?.Leadership,
    }),
    attributes,
    extra,
  }
}

/** Fields a dump import provides; everything else on a player is left as it was. */
export const DUMP_PRESENT = {
  core: new Set([
    'fm_uid',
    'name',
    'positions',
    'age',
    'nation',
    'second_nation',
    'height_cm',
    'personality',
  ]),
  attributes: null as Set<string> | null, // all attributes in the dump
  extra: new Set([...HIDDEN_EXTRA_KEYS, ...READER_EXTRA_KEYS]),
}

interface DumpStaff {
  fm_uid: number
  name: string
  role: 'Scout' | 'Chief Scout'
  age: number | null
  nation: string | null
  attributes: Record<string, string>
}

function staffFromDump(s: DumpPerson): DumpStaff {
  const attributes: Record<string, string> = {}
  for (const [k, label] of Object.entries(STAFF_ATTR)) {
    const v = s.staffAttrs?.[k]
    if (typeof v === 'number') attributes[label] = withValue(staffWord(v), v)
  }
  return {
    fm_uid: s.id,
    name: s.name,
    role: s.jobId === JOB_CHIEF_SCOUT ? 'Chief Scout' : 'Scout',
    age: s.age ?? null,
    nation: s.nat?.[0] ?? null,
    attributes,
  }
}

type TeamLevel = 'first' | 'other'
const teamLevel = (p: DumpPerson): TeamLevel => ((p.teamType ?? 0) === 0 ? 'first' : 'other')

export interface DumpSummary {
  meta: DumpMeta
  totalPlayers: number
  totalStaff: number
  /** My club's players, first team and other teams (reserves / youth). */
  players: { player: ImportedPlayer; level: TeamLevel; squadNo: number | null; team: Team }[]
  scouts: DumpStaff[]
  /** Current club of each requested Unique ID (to spot players who left). */
  clubOf: Record<number, string | null>
}

const withJoining = <T extends { extra: Record<string, string> }>(p: T, date?: string): T =>
  date ? { ...p, extra: { ...p.extra, Joining: date } } : p

/** Picks out what ProjectFM imports from a parsed dump. */
export function summarizeDump(dump: Dump, knownUids: number[]): DumpSummary {
  const club = dump.meta.myClub
  if (!club) throw new Error('This dump does not say which club you manage.')
  // Players out on loan are the club's too (reader 27)
  // Players with an agreed move to the club are listed as joining (reader 52)
  const mine = dump.players.filter(
    (p) => (p.club === club || p.loanedOut || p.joining) && p.name !== '?',
  )
  const scouts = dump.staff.filter(
    (s) => s.club === club && (s.jobId === JOB_SCOUT || s.jobId === JOB_CHIEF_SCOUT),
  )
  const want = new Set(knownUids)
  const clubOf: Record<number, string | null> = {}
  for (const p of dump.players) if (want.has(p.id)) clubOf[p.id] = p.club ?? null
  return {
    meta: dump.meta,
    totalPlayers: dump.players.length,
    totalStaff: dump.staff.length,
    players: mine.map((p) => ({
      player: withJoining(playerFromDump(p), p.joining),
      level: teamLevel(p),
      // A player joining has his current club's number, not one here
      squadNo: p.joining ? null : readerSquadNumber(p),
      // FM team slot from the save: 0 first team, 1 U20, 2 U18, 3 youth candidates (seen after
      // the user's 2027 youth intake)
      team: p.loanedOut
        ? ('loan' as const)
        : p.joining
          ? ('first' as const)
          : ((['first', 'u21', 'u18', 'yc'] as const)[p.teamType ?? 0] ?? 'first'),
    })),
    scouts: scouts.map(staffFromDump),
    clubOf,
  }
}
