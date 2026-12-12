import { DEFAULT_LEVEL, type LevelSettings } from '../world/leagues'
import type { HistoryYear } from '../world/history'
import { DEFAULT_PLANS, type PlanSettings } from '../lib/plans'
import { DEFAULT_CSV, type CsvSettings } from '../lib/csv'
import { DEFAULT_PIZZA, type PizzaSettings } from '../world/pizza'
import { DEFAULT_BENCHMARKS, type BenchmarkSettings } from '../world/benchmarks'
import { DEFAULT_POSITION_ORDER } from '../lib/positionOrder'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_TRAINING_ROLE_CODES,
  isTrainingRoleCodes,
  type TrainingRoleCodes,
} from '../training/individual'
import { DEFAULT_ROLE_COLORS } from '../lib/roleMarks'
import { DEFAULT_POSITION_COLORS, type PositionColors } from '../components/positionTone'
import {
  DEFAULT_MEDIA_THRESHOLDS,
  isMediaThresholds,
  type MediaThresholds,
} from '../lib/mediaHandling'
import { DEFAULT_STAT_PROFILES, type StatProfile } from '../world/profiles'
import {
  ATTRIBUTE_INFO,
  HIDDEN_INFO,
  HIDDEN_NAMES,
  PROFILE_COLUMNS,
  type AttributeInfo,
  type AttributeSection,
  type Role,
} from './attributeInfo'
import type { CompetitionInfo } from '../competitions/types'
import { DEFAULT_VIEWS, type ExtraView, type ExtraViewKey } from './columns'
import { DEFAULT_ROLE_WEIGHTS, type RoleWeights } from '../lib/roleFit'
import { DEFAULT_REGIONS, type Region } from './regions'
import { DEFAULT_ROLES, withFmCodes, type RoleDef } from './roles'
import {
  DEFAULT_KNOWLEDGE_LEVELS,
  DEFAULT_STAFF_SCALE,
  DEFAULT_STAFF_SCALE_MIN,
  KEY_ATTRIBUTES_BY_JOB,
  STAFF_TABS,
  type StaffSection,
  type StaffTab,
} from './staffInfo'
import { DEFAULT_PERSONALITY_RULES, type PersonalityRule } from '../lib/personality'
import { DEFAULT_FOOT_MINS, DEFAULT_FOOT_WORDS } from '../import/dump'
import { DEFAULT_JOB_GROUPS, DEFAULT_STAFF_SHORT, type StaffGroup } from './staffJobs'
import {
  DEFAULT_FM_CODES,
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  fillAbout,
  inFmOrder,
  isInstructionList,
  type FmCodes,
  type FmInstruction,
} from '../tactics/fm'
import { DEFAULT_ROLE_WARNINGS, type RoleWarning } from '../tactics/warnings'
import { DEFAULT_TACTICAL_STYLES, type TacticalStyle } from '../tactics/styles'
import { DEFAULT_MATCH_DATA, type MatchData } from '../tactics/matchData'
import { DEFAULT_GAME_IDEAS, fixIdeaNames, type GameIdea } from '../tactics/ideas'
import { DEFAULT_OLDER_ROLES, shownOlderRoles, type OlderRole } from './olderRoles'
import { DEFAULT_TRAIT_NAMES } from './traits'
import { DEFAULT_TRAIT_GUIDE, type TraitGuideEntry } from './traitGuide'
import {
  DEFAULT_TRAINING_SESSIONS,
  type TrainingSchedule,
  type TrainingSession,
} from '../training/schedule'
import {
  DEFAULT_FOCUS_WEIGHTS,
  DEFAULT_TRAINING_FOCUSES,
  type FocusWeights,
  type TrainingFocus,
  withWho,
} from '../training/focus'
import { DEFAULT_NOTE_CATEGORIES, type NoteCategory } from './notes'
import { DEFAULT_STATUSES, normalizeStatus, type StatusInfo } from './statusInfo'

export interface Pictures {
  enabled: boolean
  /** Address the paths below are added to. */
  base: string
  /** Paths with {id} for the FM Unique ID. */
  face: string
  club: string
  flag: string
  /** Competition logos. */
  comp: string
}

/** sortitoutsi's free picture database (faces, crests and flags by FM Unique ID). */
export const DEFAULT_PICTURES: Pictures = {
  enabled: true,
  base: 'https://sortitoutsi.b-cdn.net/uploads/',
  face: 'face/face_{id}.png',
  club: 'team/club_{id}.png',
  flag: 'flags/flag_{id}.png',
  // As the user found on sortitoutsi
  comp: 'comp/comp_{id}.png',
}

export type Layout = Record<Role, AttributeSection[][]>

/** Everything the user can customise in Settings. */
/** How Squad marks players on loan at the club. */
export interface LoanColors {
  mode: 'name' | 'row' | 'off'
  color: string
}
export const DEFAULT_LOAN_COLORS: LoanColors = { mode: 'name', color: '#7dd3fc' }

export const DEFAULT_JOINING_COLORS: LoanColors = { mode: 'row', color: '#c4b5fd' }

/** Players at another club with an agreed move to the club (from the save, reader 52). */
export const isJoining = (p: { extra: Record<string, string> }) => !!p.extra.Joining

/** Players at the club on loan from another (not the club's own players out on loan). */
export const isLoanedIn = (p: { extra: Record<string, string> }) =>
  !!p.extra['Loan from'] && p.extra.team !== 'loan'

export interface AppConfig {
  statuses: Record<string, StatusInfo>
  attributes: Record<string, AttributeInfo>
  layout: Layout
  views: Record<ExtraViewKey, ExtraView>
  regions: Region[]
  /** Staff rating words, worst to best. */
  staffScale: string[]
  /** Lowest 1–20 value of each staff rating word (same order as staffScale). */
  staffScaleMin: number[]
  /** FM's staff profile tabs: the attribute sections of each tab. */
  staffTabs: Record<StaffTab, StaffSection[]>
  /** FM's Key Attributes for each staff job. */
  staffKeyAttrs: Record<string, string[]>
  /** Staff category of each job title. */
  staffGroups: Record<string, StaffGroup>
  /** Short column header of each staff attribute. */
  staffShort: Record<string, string>
  /** Scouting knowledge levels, lowest to highest. */
  knowledgeLevels: string[]
  /** Lowest save value (0–100) of each knowledge level; empty: worked out from values seen in FM. */
  knowledgeMins: (number | null)[]
  roles: RoleDef[]
  roleWeights: RoleWeights
  /** Show values FM keeps hidden (CA/PA, hidden attributes, personality values). */
  showHidden: boolean
  /** Faces, club crests and flags from an online picture database, by FM Unique ID. */
  pictures: Pictures
  /** Rules that give FM's media handling style from the hidden personality values. */
  mediaHandling: MediaThresholds
  /** Figures that matter for each role and position (World stat profiles). */
  statProfiles: StatProfile[]
  /** Comparing players: who is a regular (every comparison), the pizza pool, slice colours. */
  pizza: PizzaSettings
  /** Average and elite lines: from the guide (PDF) or the user's own world, and how. */
  benchmarks: BenchmarkSettings
  /** CSV exports: field separator and decimal mark. */
  csv: CsvSettings
  /** Squad plans (sell, loan out, move to, competing with): names and colours. */
  plans: PlanSettings
  /** World's saved column sets (name and columns). */
  columnSets: { name: string; cols: string[] }[]
  /** Tactic assistant: rules of thumb switched on (true) or off (false), by id. */
  tacticRules: Record<string, boolean>
  /** Tactic assistant: game ideas (needs, roles, team instructions). */
  gameIdeas: GameIdea[]
  /** FM words the user taught for values the app could not name (value → word). */
  learned: Learned
  /** Competitions by FM database id: name and type. */
  competitions: Record<string, CompetitionInfo>
  /** Sections in the phone bottom bar (paths, up to 5, in order). */
  mobileBar: string[]
  /** Personality ranges and overlap rules, used to name personalities at import. */
  personalityRules: PersonalityRule[]
  /** Foot strength words, weakest to strongest. */
  footWords: string[]
  /** Lowest 1–20 value of each foot word (same order as footWords). */
  footMins: number[]
  /** FM's team instructions, their options and the code FM stores for each. */
  teamInstructions: FmInstruction[]
  /** FM's player instructions, their options and codes. */
  playerInstructions: FmInstruction[]
  /** FM's codes for mentalities and positions (save and tactic files). */
  fmCodes: FmCodes
  /** Best XI: the match rating a player must beat to add to his score. */
  bestXiBaseline: number
  /** Squad's Position sort: FM position codes, first to last. */
  positionOrder: string[]
  /** Squad's Playing Time sort: FM's squad statuses, highest first. */
  playingTimeOrder: string[]
  /** How a league's level is worked out: squad strength and reputation (Settings > Leagues). */
  leagueLevel: LevelSettings
  /** Removed (clubs placed by hand): emptied once at load, nothing reads it. */
  clubLeagues: Record<string, number>
  /** What the year of an archived season in the save's history is: auto, start or end year. */
  historyYear: HistoryYear
  /** Month (1–12) a new season starts: a save dated on or after it is the next season. */
  seasonStartMonth: number
  /** Tactic briefing: a player's fit for his roles below this is flagged (0–100). */
  briefingLowFit: number
  /** Colours marking a role's key and preferred attributes. */
  roleColors: { key: string; preferred: string }
  /** Box and text colour of positions per line of the pitch (GK, D, WB, DM, M, AM, ST). */
  positionColors: PositionColors
  /** How Squad marks players on loan at the club: their name, the whole row, or nothing. */
  loanColors: LoanColors
  /** How Squad marks players joining the club. */
  joiningColors: LoanColors
  /** How the save numbers the roles players train (Squad > Training). */
  trainingRoleCodes: TrainingRoleCodes
  /** Picking a player for a tactic slot: FM position rating (1–20) that counts as able to play there. */
  positionMin: number
  /** FM's role-combination warnings the briefing checks (text, on/off, limits). */
  roleWarnings: RoleWarning[]
  /** FM's training sessions: names, codes, descriptions, whether FM schedules accept them. */
  trainingSessions: TrainingSession[]
  /** FM's tactical styles: mentality and team instructions each sets, and its code. */
  tacticalStyles: TacticalStyle[]
  /** Roles from older FMs that FM27 still defines but no longer offers (hidden unless shown). */
  olderRoles: OlderRole[]
  /** What suits each player trait (FM's staff advice rules). */
  traitGuide: TraitGuideEntry[]
  /** Names of FM's player traits by the bit the save stores them under. */
  traitNames: Record<string, string>
  /** FM's match data: how FM rates players by role, how tactical training adds up. */
  matchData: MatchData
  /** FM's individual training focuses and the attributes each works on. */
  trainingFocuses: TrainingFocus[]
  /** How the training focus suggestion weighs role attributes. */
  focusWeights: FocusWeights
  /** Your weekly training schedules (shared by all careers). */
  trainingSchedules: TrainingSchedule[]
  /** Categories for Dashboard notes, in order. */
  noteCategories: NoteCategory[]
}

export interface Learned {
  morale: Record<string, string>
  knowledge: Record<string, string>
  /** Cup round names by FM round code. */
  rounds?: Record<string, string>
  /** Path / phase names by "competition ID:phase" (e.g. Champions Path). */
  phases?: Record<string, string>
  /** Staff job titles by the save's job code. */
  jobs?: Record<string, string>
}

export type ConfigKey = keyof AppConfig

export const DEFAULT_CONFIG: AppConfig = {
  statuses: DEFAULT_STATUSES,
  attributes: { ...ATTRIBUTE_INFO, ...HIDDEN_INFO },
  layout: PROFILE_COLUMNS,
  views: DEFAULT_VIEWS,
  regions: DEFAULT_REGIONS,
  staffScale: DEFAULT_STAFF_SCALE,
  staffScaleMin: DEFAULT_STAFF_SCALE_MIN,
  staffTabs: Object.fromEntries(STAFF_TABS.map(([t, , sections]) => [t, sections])) as Record<
    StaffTab,
    StaffSection[]
  >,
  staffKeyAttrs: KEY_ATTRIBUTES_BY_JOB,
  staffGroups: DEFAULT_JOB_GROUPS,
  staffShort: DEFAULT_STAFF_SHORT,
  knowledgeLevels: DEFAULT_KNOWLEDGE_LEVELS,
  knowledgeMins: [],
  roles: DEFAULT_ROLES,
  roleWeights: DEFAULT_ROLE_WEIGHTS,
  showHidden: false,
  pictures: DEFAULT_PICTURES,
  mediaHandling: DEFAULT_MEDIA_THRESHOLDS,
  statProfiles: DEFAULT_STAT_PROFILES,
  pizza: DEFAULT_PIZZA,
  benchmarks: DEFAULT_BENCHMARKS,
  csv: DEFAULT_CSV,
  plans: DEFAULT_PLANS,
  columnSets: [],
  tacticRules: {},
  gameIdeas: DEFAULT_GAME_IDEAS,
  learned: { morale: {}, knowledge: {}, rounds: {} },
  // Confirmed by the user from FM
  competitions: {
    '32': { name: 'Serie A', kind: 'league' },
    '1301412': { name: 'Coppa Italia', kind: 'cup' },
    '104551': { name: 'Friendlies', kind: 'friendlies' },
  },
  mobileBar: ['/', '/squad', '/development', '/scouting', '/world'],
  personalityRules: DEFAULT_PERSONALITY_RULES,
  footWords: DEFAULT_FOOT_WORDS,
  footMins: DEFAULT_FOOT_MINS,
  teamInstructions: DEFAULT_TEAM_INSTRUCTIONS,
  playerInstructions: DEFAULT_PLAYER_INSTRUCTIONS,
  fmCodes: DEFAULT_FM_CODES,
  bestXiBaseline: 6,
  briefingLowFit: 55,
  // Confirmed by the user: a save dated 1 July 2027 is the start of 2027/28
  seasonStartMonth: 7,
  // FM27's history year is the season's start year (Brescianini: FM's 2026/27 = year 2026)
  historyYear: 'start',
  clubLeagues: {},
  leagueLevel: DEFAULT_LEVEL,
  positionOrder: DEFAULT_POSITION_ORDER,
  // fmsave's squad status codes, the goalkeeper statuses beside their outfield level (?)
  playingTimeOrder: [
    'Star Player',
    'Important Player',
    'First Choice Goalkeeper',
    'Regular Starter',
    'Cup Goalkeeper',
    'Domestic Cup Goalkeeper',
    'Continental Cup Goalkeeper',
    'Squad Player',
    'Impact Sub',
    'Backup',
    'Fringe Player',
    'Emergency Backup',
    'Goalkeeper Emergency Backup',
    'B Team Regular',
    'Breakthrough Prospect',
    'Future Prospect',
    'Youngster',
    'Surplus To Requirements',
  ],
  positionMin: 15,
  roleColors: DEFAULT_ROLE_COLORS,
  positionColors: DEFAULT_POSITION_COLORS,
  loanColors: DEFAULT_LOAN_COLORS,
  joiningColors: DEFAULT_JOINING_COLORS,
  trainingRoleCodes: DEFAULT_TRAINING_ROLE_CODES,
  roleWarnings: DEFAULT_ROLE_WARNINGS,
  trainingSessions: DEFAULT_TRAINING_SESSIONS,
  tacticalStyles: DEFAULT_TACTICAL_STYLES,
  matchData: DEFAULT_MATCH_DATA,
  olderRoles: DEFAULT_OLDER_ROLES,
  traitNames: DEFAULT_TRAIT_NAMES,
  traitGuide: DEFAULT_TRAIT_GUIDE,
  trainingFocuses: DEFAULT_TRAINING_FOCUSES,
  focusWeights: DEFAULT_FOCUS_WEIGHTS,
  trainingSchedules: [],
  noteCategories: DEFAULT_NOTE_CATEGORIES,
}

type Stored = Partial<{ [K in ConfigKey]: AppConfig[K] }>

/**
 * Lists saved before the fix had Cross from deep and Cross from byline the wrong way round:
 * FM27 stores Cross from byline as 7 and Cross from deep as 8 (an FM-saved tactic with Cross
 * from byline set, and the roles that already get to the byline offering only 8).
 */
function crossFromFixed(list: FmInstruction[]): FmInstruction[] {
  return list.map((d) =>
    d.name !== 'Cross from'
      ? d
      : {
          ...d,
          options: d.options.map((o) =>
            o.label === 'Cross from deep' && o.code === 8
              ? { ...o, code: 7 }
              : o.label === 'Cross from byline' && o.code === 7
                ? { ...o, code: 8 }
                : o,
          ),
        },
  )
}

/** Applies the user's saved settings on top of the defaults. */
export function mergeConfig(stored: Stored): AppConfig {
  return {
    statuses: Object.fromEntries(
      Object.entries(stored.statuses ?? DEFAULT_CONFIG.statuses).map(([k, v]) => [
        k,
        normalizeStatus(v),
      ]),
    ),
    // Per attribute, so new defaults (e.g. a new attribute) still appear
    attributes: Object.fromEntries(
      Object.entries(DEFAULT_CONFIG.attributes).map(([k, v]) => [
        k,
        { ...v, ...stored.attributes?.[k] },
      ]),
    ),
    layout: withHiddenColumn(stored.layout ?? DEFAULT_CONFIG.layout),
    views: { ...DEFAULT_CONFIG.views, ...stored.views },
    regions: stored.regions ?? DEFAULT_CONFIG.regions,
    staffScale: stored.staffScale ?? DEFAULT_CONFIG.staffScale,
    staffScaleMin: stored.staffScaleMin ?? DEFAULT_CONFIG.staffScaleMin,
    staffTabs: { ...DEFAULT_CONFIG.staffTabs, ...stored.staffTabs },
    staffKeyAttrs: stored.staffKeyAttrs ?? DEFAULT_CONFIG.staffKeyAttrs,
    staffGroups: { ...DEFAULT_CONFIG.staffGroups, ...stored.staffGroups },
    staffShort: { ...DEFAULT_CONFIG.staffShort, ...stored.staffShort },
    knowledgeLevels: withOutstanding(stored.knowledgeLevels) ?? DEFAULT_CONFIG.knowledgeLevels,
    knowledgeMins: stored.knowledgeMins ?? DEFAULT_CONFIG.knowledgeMins,
    // Older roles switched on in Settings join the roles the app uses
    roles: [
      ...(stored.roles ? withFmCodes(stored.roles) : DEFAULT_CONFIG.roles).filter(
        (r) => !r.id.startsWith('old-'),
      ),
      ...shownOlderRoles(stored.olderRoles ?? DEFAULT_CONFIG.olderRoles),
    ],
    olderRoles: stored.olderRoles ?? DEFAULT_CONFIG.olderRoles,
    traitNames: { ...DEFAULT_CONFIG.traitNames, ...stored.traitNames },
    traitGuide: stored.traitGuide ?? DEFAULT_CONFIG.traitGuide,
    roleWeights: { ...DEFAULT_CONFIG.roleWeights, ...stored.roleWeights },
    showHidden: stored.showHidden ?? DEFAULT_CONFIG.showHidden,
    pictures: { ...DEFAULT_CONFIG.pictures, ...stored.pictures },
    // Rule lists saved before the thresholds give way to them
    mediaHandling: isMediaThresholds(stored.mediaHandling)
      ? { ...DEFAULT_CONFIG.mediaHandling, ...stored.mediaHandling }
      : DEFAULT_CONFIG.mediaHandling,
    statProfiles: stored.statProfiles ?? DEFAULT_CONFIG.statProfiles,
    csv: { ...DEFAULT_CONFIG.csv, ...stored.csv },
    columnSets: stored.columnSets ?? DEFAULT_CONFIG.columnSets,
    plans: {
      labels: { ...DEFAULT_CONFIG.plans.labels, ...stored.plans?.labels },
      colors: { ...DEFAULT_CONFIG.plans.colors, ...stored.plans?.colors },
    },
    pizza: {
      ...DEFAULT_CONFIG.pizza,
      ...stored.pizza,
      colors: { ...DEFAULT_CONFIG.pizza.colors, ...stored.pizza?.colors },
    },
    benchmarks: {
      ...DEFAULT_CONFIG.benchmarks,
      ...stored.benchmarks,
      groups: stored.benchmarks?.groups ?? DEFAULT_CONFIG.benchmarks.groups,
      pdf: stored.benchmarks?.pdf ?? DEFAULT_CONFIG.benchmarks.pdf,
    },
    tacticRules: { ...DEFAULT_CONFIG.tacticRules, ...stored.tacticRules },
    gameIdeas: stored.gameIdeas ? fixIdeaNames(stored.gameIdeas) : DEFAULT_CONFIG.gameIdeas,
    learned: { ...DEFAULT_CONFIG.learned, ...stored.learned },
    competitions: { ...DEFAULT_CONFIG.competitions, ...stored.competitions },
    mobileBar: stored.mobileBar ?? DEFAULT_CONFIG.mobileBar,
    personalityRules: stored.personalityRules ?? DEFAULT_CONFIG.personalityRules,
    footWords: stored.footWords ?? DEFAULT_CONFIG.footWords,
    footMins: stored.footMins ?? DEFAULT_CONFIG.footMins,
    // Lists saved before instructions had codes are replaced by FM's full list
    teamInstructions: isInstructionList(stored.teamInstructions)
      ? fillAbout(stored.teamInstructions, DEFAULT_CONFIG.teamInstructions)
      : DEFAULT_CONFIG.teamInstructions,
    playerInstructions: isInstructionList(stored.playerInstructions)
      ? inFmOrder(
          fillAbout(crossFromFixed(stored.playerInstructions), DEFAULT_CONFIG.playerInstructions),
          DEFAULT_CONFIG.playerInstructions,
        )
      : DEFAULT_CONFIG.playerInstructions,
    fmCodes: { ...DEFAULT_CONFIG.fmCodes, ...stored.fmCodes },
    bestXiBaseline: stored.bestXiBaseline ?? DEFAULT_CONFIG.bestXiBaseline,
    briefingLowFit: stored.briefingLowFit ?? DEFAULT_CONFIG.briefingLowFit,
    seasonStartMonth: stored.seasonStartMonth ?? DEFAULT_CONFIG.seasonStartMonth,
    historyYear: stored.historyYear ?? DEFAULT_CONFIG.historyYear,
    clubLeagues: stored.clubLeagues ?? DEFAULT_CONFIG.clubLeagues,
    leagueLevel: { ...DEFAULT_CONFIG.leagueLevel, ...stored.leagueLevel },
    positionOrder: stored.positionOrder?.length
      ? stored.positionOrder
      : DEFAULT_CONFIG.positionOrder,
    playingTimeOrder: stored.playingTimeOrder?.length
      ? stored.playingTimeOrder
      : DEFAULT_CONFIG.playingTimeOrder,
    positionMin: stored.positionMin ?? DEFAULT_CONFIG.positionMin,
    roleColors: { ...DEFAULT_CONFIG.roleColors, ...stored.roleColors },
    positionColors: { ...DEFAULT_CONFIG.positionColors, ...stored.positionColors },
    loanColors: { ...DEFAULT_CONFIG.loanColors, ...stored.loanColors },
    joiningColors: { ...DEFAULT_CONFIG.joiningColors, ...stored.joiningColors },
    trainingRoleCodes: isTrainingRoleCodes(stored.trainingRoleCodes)
      ? stored.trainingRoleCodes
      : DEFAULT_TRAINING_ROLE_CODES,
    trainingSessions: stored.trainingSessions ?? DEFAULT_CONFIG.trainingSessions,
    tacticalStyles: stored.tacticalStyles ?? DEFAULT_CONFIG.tacticalStyles,
    matchData: stored.matchData ?? DEFAULT_CONFIG.matchData,
    trainingFocuses: stored.trainingFocuses
      ? withWho(stored.trainingFocuses)
      : DEFAULT_CONFIG.trainingFocuses,
    trainingSchedules: stored.trainingSchedules ?? DEFAULT_CONFIG.trainingSchedules,
    focusWeights: { ...DEFAULT_CONFIG.focusWeights, ...stored.focusWeights },
    // Saved warnings first; warnings added later appear with their defaults
    roleWarnings: [
      ...(stored.roleWarnings ?? []),
      ...DEFAULT_CONFIG.roleWarnings.filter(
        (w) => !stored.roleWarnings?.some((x) => x.id === w.id),
      ),
    ],
    noteCategories: stored.noteCategories ?? DEFAULT_CONFIG.noteCategories,
  }
}

export async function loadStoredConfig(): Promise<Stored> {
  const { data, error } = await supabase.from('app_settings').select('key, value')
  if (error) throw new Error(error.message)
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as Stored
}

export async function saveConfig<K extends ConfigKey>(key: K, value: AppConfig[K]): Promise<void> {
  const { error } = await supabase
    .from('app_settings')
    .upsert({ key, value }, { onConflict: 'user_id,key' })
  if (error) throw new Error(error.message)
}

export async function resetConfig(key: ConfigKey): Promise<void> {
  const { error } = await supabase.from('app_settings').delete().eq('key', key)
  if (error) throw new Error(error.message)
}

/** Layouts saved before hidden values had a column get the default Hidden column. */
export function withHiddenColumn(layout: Layout): Layout {
  const out = { ...layout }
  for (const role of Object.keys(out) as Role[]) {
    const used = out[role].flat().some((s) => s.attributes.some((a) => HIDDEN_NAMES.has(a)))
    if (!used) out[role] = [...out[role], [{ label: 'Hidden', attributes: [...HIDDEN_NAMES] }]]
  }
  return out
}

/** Table columns: the layout's sections, left to right. */
export function tableSections(layout: Layout, role: Role): AttributeSection[] {
  return layout[role].flat()
}

export function attributeLabel(config: AppConfig, name: string): string {
  return config.attributes[name]?.label || name
}

/** FM27 has "Outstanding" between Exceptional and Complete (seen on Tomás Amaral's screen). */
function withOutstanding(levels: string[] | undefined) {
  if (!levels || levels.includes('Outstanding')) return levels
  const i = levels.indexOf('Complete')
  return i < 0 ? levels : [...levels.slice(0, i), 'Outstanding', ...levels.slice(i)]
}
