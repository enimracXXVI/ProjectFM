/**
 * Every player's season stats, as the save import stores them (one file per season, replaced
 * at each import, so a season's file ends up holding the whole season). Per-90 figures and
 * percentages are worked out here from the totals.
 */

export interface SeasonStatsFile {
  /** Competition kinds, by index: overall, league, cup, continental. */
  kinds: string[]
  /** Stat names, in the order of each row's values. */
  fields: string[]
  /** [player Unique ID, kind index, ...values]. */
  rows: number[][]
  /** League lines (reader 47): each player's league (FM database id) when all were in one. */
  league?: Record<string, number>
  /** League lines of players in several leagues: [Unique ID, league, ...values]. */
  split?: number[][]
  /** Reader 50: "Unique ID:league" → [club Unique ID (crest), club name] he played for there. */
  clubs?: Record<string, [number | null, string]>
  /** The reader version that wrote the file (reader 50 on). */
  reader?: number
}

/**
 * The reader version that last added something to the season stats files (clubs, reader 50).
 * A stored copy written by an older reader is replaced when a save gives a newer one.
 */
export const STATS_FORMAT = 50

/**
 * The stored copy has everything the current format holds. A copy whose league lines are all
 * missing (FM 27.2 saves: fmsave could not read the league tables) is not: a later reading
 * replaces it.
 */
export const isCurrentStats = (file: SeasonStatsFile | null | undefined) =>
  hasLeagueLines(file) && (file?.reader ?? 0) >= STATS_FORMAT

/** The file says which league players' games were in (not an empty league list). */
export const hasLeagueLines = (file: SeasonStatsFile | null | undefined) =>
  !!file?.league && (Object.keys(file.league).length > 0 || (file.split?.length ?? 0) > 0)

export type StatKind = 'overall' | 'league' | 'cup' | 'continental'
export const STAT_KINDS: [StatKind, string][] = [
  ['overall', 'All competitions'],
  ['league', 'League'],
  ['cup', 'Cups'],
  ['continental', 'Continental'],
]

export type PlayerStats = Record<string, number>

/** Each player's stats for one competition kind, by Unique ID. */
export function statsIndex(file: SeasonStatsFile, kind: StatKind): Map<number, PlayerStats> {
  const k = file.kinds.indexOf(kind)
  const out = new Map<number, PlayerStats>()
  if (k < 0) return out
  for (const r of file.rows) {
    if (r[1] !== k) continue
    const s: PlayerStats = {}
    file.fields.forEach((f, i) => (s[f] = r[i + 2]))
    out.set(r[0], s)
  }
  return out
}

/** The save's totals: name and box. Counts also get a per-90 figure. */
export const STAT_INFO: Record<string, { label: string; group: string; per90?: boolean }> = {
  starts: { label: 'Starts', group: 'General' },
  substitute_appearances: { label: 'Sub appearances', group: 'General' },
  minutes: { label: 'Minutes', group: 'General' },
  rated_appearances: { label: 'Rated appearances', group: 'General' },
  average_rating: { label: 'Average rating', group: 'General' },
  player_of_the_match: { label: 'Player of the Match', group: 'General' },
  games_won: { label: 'Games won', group: 'General' },
  games_drawn: { label: 'Games drawn', group: 'General' },
  games_lost: { label: 'Games lost', group: 'General' },
  team_goals: { label: 'Team goals (on the pitch)', group: 'General', per90: true },
  team_goals_conceded: {
    label: 'Team goals conceded (on the pitch)',
    group: 'General',
    per90: true,
  },
  goals: { label: 'Goals', group: 'Shooting', per90: true },
  expected_goals: { label: 'xG', group: 'Shooting', per90: true },
  non_penalty_expected_goals: { label: 'Non-penalty xG', group: 'Shooting', per90: true },
  shots: { label: 'Shots', group: 'Shooting', per90: true },
  shots_on_target: { label: 'Shots on target', group: 'Shooting', per90: true },
  shots_outside_box: { label: 'Shots from outside the box', group: 'Shooting', per90: true },
  goals_outside_box: { label: 'Goals from outside the box', group: 'Shooting', per90: true },
  free_kick_shots: { label: 'Free kick shots', group: 'Shooting', per90: true },
  penalties_taken: { label: 'Penalties taken', group: 'Shooting' },
  penalties_scored: { label: 'Penalties scored', group: 'Shooting' },
  assists: { label: 'Assists', group: 'Creating', per90: true },
  expected_assists: { label: 'xA', group: 'Creating', per90: true },
  key_passes: { label: 'Key passes', group: 'Creating', per90: true },
  open_play_key_passes: { label: 'Open play key passes', group: 'Creating', per90: true },
  clear_cut_chances_created: { label: 'Clear-cut chances created', group: 'Creating', per90: true },
  passes_attempted: { label: 'Passes attempted', group: 'Passing', per90: true },
  passes_completed: { label: 'Passes completed', group: 'Passing', per90: true },
  progressive_passes: { label: 'Progressive passes', group: 'Passing', per90: true },
  short_passes_attempted: { label: 'Short passes attempted', group: 'Passing', per90: true },
  short_passes_completed: { label: 'Short passes completed', group: 'Passing', per90: true },
  medium_passes_attempted: { label: 'Medium passes attempted', group: 'Passing', per90: true },
  medium_passes_completed: { label: 'Medium passes completed', group: 'Passing', per90: true },
  long_passes_attempted: { label: 'Long passes attempted', group: 'Passing', per90: true },
  long_passes_completed: { label: 'Long passes completed', group: 'Passing', per90: true },
  switches_attempted: { label: 'Switches of play attempted', group: 'Passing', per90: true },
  switches_completed: { label: 'Switches of play completed', group: 'Passing', per90: true },
  crosses_attempted: { label: 'Crosses attempted', group: 'Passing', per90: true },
  crosses_completed: { label: 'Crosses completed', group: 'Passing', per90: true },
  open_play_crosses_attempted: {
    label: 'Open play crosses attempted',
    group: 'Passing',
    per90: true,
  },
  open_play_crosses_completed: {
    label: 'Open play crosses completed',
    group: 'Passing',
    per90: true,
  },
  dribbles: { label: 'Dribbles', group: 'Ball carrying', per90: true },
  possession_lost: { label: 'Possession lost', group: 'Ball carrying', per90: true },
  offsides: { label: 'Offsides', group: 'Ball carrying', per90: true },
  fouls_against: { label: 'Fouls won', group: 'Ball carrying', per90: true },
  tackles_attempted: { label: 'Tackles attempted', group: 'Defending', per90: true },
  tackles_completed: { label: 'Tackles won', group: 'Defending', per90: true },
  key_tackles: { label: 'Key tackles', group: 'Defending', per90: true },
  interceptions: { label: 'Interceptions', group: 'Defending', per90: true },
  possession_won: { label: 'Possession won', group: 'Defending', per90: true },
  pressures_attempted: { label: 'Pressures attempted', group: 'Defending', per90: true },
  pressures_completed: { label: 'Pressures completed', group: 'Defending', per90: true },
  blocks: { label: 'Blocks', group: 'Defending', per90: true },
  shots_blocked: { label: 'Shots blocked', group: 'Defending', per90: true },
  clearances: { label: 'Clearances', group: 'Defending', per90: true },
  mistakes_leading_to_goal: { label: 'Mistakes leading to goal', group: 'Defending', per90: true },
  aerial_challenges_attempted: { label: 'Aerial challenges', group: 'Aerial', per90: true },
  headers_won: { label: 'Headers won', group: 'Aerial', per90: true },
  key_headers: { label: 'Key headers', group: 'Aerial', per90: true },
  distance_km: { label: 'Distance (km)', group: 'Physical', per90: true },
  high_intensity_sprints: { label: 'High intensity sprints', group: 'Physical', per90: true },
  fouls_made: { label: 'Fouls made', group: 'Discipline', per90: true },
  yellow_cards: { label: 'Yellow cards', group: 'Discipline', per90: true },
  red_cards: { label: 'Red cards', group: 'Discipline' },
  clean_sheets: { label: 'Clean sheets', group: 'Goalkeeping', per90: true },
  goals_allowed: { label: 'Goals conceded', group: 'Goalkeeping', per90: true },
  shots_on_target_faced: { label: 'Shots on target faced', group: 'Goalkeeping', per90: true },
  saves_held: { label: 'Saves held', group: 'Goalkeeping', per90: true },
  saves_parried: { label: 'Saves parried', group: 'Goalkeeping', per90: true },
  saves_tipped: { label: 'Saves tipped', group: 'Goalkeeping', per90: true },
  expected_goals_prevented: { label: 'xG prevented', group: 'Goalkeeping', per90: true },
}

/** Shares worked out from two totals: [label, box, part, whole]. */
const RATIOS: Record<string, [string, string, string, string]> = {
  pass_pct: ['Pass completion %', 'Passing', 'passes_completed', 'passes_attempted'],
  cross_pct: ['Cross completion %', 'Passing', 'crosses_completed', 'crosses_attempted'],
  short_pass_pct: [
    'Short pass completion %',
    'Passing',
    'short_passes_completed',
    'short_passes_attempted',
  ],
  medium_pass_pct: [
    'Medium pass completion %',
    'Passing',
    'medium_passes_completed',
    'medium_passes_attempted',
  ],
  long_pass_pct: [
    'Long pass completion %',
    'Passing',
    'long_passes_completed',
    'long_passes_attempted',
  ],
  switch_pct: ['Switch completion %', 'Passing', 'switches_completed', 'switches_attempted'],
  on_target_pct: ['Shots on target %', 'Shooting', 'shots_on_target', 'shots'],
  conversion_pct: ['Conversion %', 'Shooting', 'goals', 'shots'],
  tackle_pct: ['Tackles won %', 'Defending', 'tackles_completed', 'tackles_attempted'],
  pressure_pct: [
    'Pressures completed %',
    'Defending',
    'pressures_completed',
    'pressures_attempted',
  ],
  header_pct: ['Headers won %', 'Aerial', 'headers_won', 'aerial_challenges_attempted'],
}
const XG_PER_SHOT = 'xg_per_shot'

/** Totals worked out from others: [label, box, value]. They also get a per-90 figure. */
const DERIVED: Record<string, [string, string, (s: PlayerStats) => number]> = {
  goals_minus_xg: ['Goals minus xG', 'Shooting', (s) => (s.goals ?? 0) - (s.expected_goals ?? 0)],
  saves: [
    'Saves',
    'Goalkeeping',
    (s) => (s.saves_held ?? 0) + (s.saves_parried ?? 0) + (s.saves_tipped ?? 0),
  ],
}
const SAVE_PCT = 'save_pct'
const WIN_PCT = 'win_pct'
const POINTS_PER_GAME = 'points_per_game'

/** Games with a result while he played (wins, draws, losses). */
function games(s: PlayerStats): number {
  return (s.games_won ?? 0) + (s.games_drawn ?? 0) + (s.games_lost ?? 0)
}

/**
 * Pass lengths and switches are kept only for lines of matches the game played in detail;
 * a line with passes but none of them split has no split (not zero of each).
 */
const SPLIT_KEYS = new Set(
  ['short', 'medium', 'long'].flatMap((l) => [`${l}_passes_attempted`, `${l}_passes_completed`]),
)
SPLIT_KEYS.add('switches_attempted').add('switches_completed')
function noSplit(s: PlayerStats): boolean {
  const split =
    (s.short_passes_attempted ?? 0) +
    (s.medium_passes_attempted ?? 0) +
    (s.long_passes_attempted ?? 0)
  return !split && (s.passes_attempted ?? 0) > 0
}
function splitKey(key: string): boolean {
  const base = key.endsWith('/90') ? key.slice(0, -3) : key
  return SPLIT_KEYS.has(base) || (RATIOS[base] !== undefined && SPLIT_KEYS.has(RATIOS[base][3]))
}

export const STAT_GROUPS = [
  'General',
  'Shooting',
  'Creating',
  'Passing',
  'Ball carrying',
  'Defending',
  'Aerial',
  'Physical',
  'Discipline',
  'Goalkeeping',
]

interface Metric {
  key: string
  label: string
  group: string
}

/** Every figure the app can show or sort by: totals, per 90 and shares. */
export const METRICS: Metric[] = [
  ...Object.entries(STAT_INFO).flatMap(([key, s]) => [
    { key, label: s.label, group: s.group },
    ...(s.per90 ? [{ key: `${key}/90`, label: `${s.label} per 90`, group: s.group }] : []),
  ]),
  ...Object.entries(RATIOS).map(([key, [label, group]]) => ({ key, label, group })),
  { key: XG_PER_SHOT, label: 'xG per shot', group: 'Shooting' },
  { key: SAVE_PCT, label: 'Save %', group: 'Goalkeeping' },
  { key: WIN_PCT, label: 'Win ratio %', group: 'General' },
  { key: POINTS_PER_GAME, label: 'Points per game', group: 'General' },
  ...Object.entries(DERIVED).flatMap(([key, [label, group]]) => [
    { key, label, group },
    { key: `${key}/90`, label: `${label} per 90`, group },
  ]),
].sort((a, b) => STAT_GROUPS.indexOf(a.group) - STAT_GROUPS.indexOf(b.group))

/** A figure for a player: a total, "<total>/90", or a share. Null when it cannot be worked out. */
export function metricValue(s: PlayerStats | undefined, key: string): number | null {
  if (!s) return null
  if (splitKey(key) && noSplit(s)) return null
  if (key === WIN_PCT) return games(s) ? ((s.games_won ?? 0) / games(s)) * 100 : null
  if (key === POINTS_PER_GAME)
    return games(s) ? (3 * (s.games_won ?? 0) + (s.games_drawn ?? 0)) / games(s) : null
  if (key.endsWith('/90')) {
    const base = key.slice(0, -3)
    const v = DERIVED[base] ? DERIVED[base][2](s) : s[base]
    return v === undefined || !s.minutes ? null : (v / s.minutes) * 90
  }
  if (DERIVED[key]) return DERIVED[key][2](s)
  if (key === XG_PER_SHOT) return s.shots ? s.expected_goals / s.shots : null
  if (key === SAVE_PCT)
    return s.shots_on_target_faced ? (DERIVED.saves[2](s) / s.shots_on_target_faced) * 100 : null
  const r = RATIOS[key]
  if (r) return s[r[3]] ? (s[r[2]] / s[r[3]]) * 100 : null
  return s[key] ?? null
}

/** A figure as text: whole numbers as they are, others to 2 decimals, shares with %. */
export function formatMetric(key: string, v: number | null): string {
  if (v === null) return '–'
  if (key in RATIOS || key === SAVE_PCT || key === WIN_PCT) return `${Math.round(v)}%`
  if (key === POINTS_PER_GAME) return v.toFixed(2)
  if (key.endsWith('/90')) return v.toFixed(2)
  return Number.isInteger(v) ? String(v) : v.toFixed(2)
}
