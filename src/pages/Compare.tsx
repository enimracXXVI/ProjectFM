import { clsx } from 'clsx'
import { FLOOR_MINUTES, regulars } from '../world/regulars'
import {
  KEY_LABEL,
  KEY_ROW,
  KEY_SWATCH,
  PREFERRED_LABEL,
  PREFERRED_ROW,
  PREFERRED_SWATCH,
} from '../lib/roleMarks'
import { X } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { TipText, Tooltip } from '../components/Tooltip'
import { InfoTip } from '../components/ChartFrame'
import { nationId, pictureUrl, type PictureKind } from '../lib/pictures'
import { ATTRIBUTE_INFO } from '../data/attributeInfo'
import { TEXT, useUrlState } from '../lib/urlState'
import { PizzaChart } from '../components/PizzaChart'
import { ChartCard } from '../components/ChartFrame'
import { ProfileSelect } from '../components/ProfileSelect'
import { pizzaParts, pizzaScore, pizzaSlices } from '../world/pizza'
import { fitsProfile, profileFitsRole } from '../world/profiles'
import { useProfileBench, useSeasonStats, useStatsSeasons } from '../world/hooks'
import { STAT_KINDS, statsIndex, type StatKind } from '../world/stats'
import { seasonText } from '../data/seasons'
import { Link, useSearchParams } from 'react-router-dom'
import { PlayerSearch } from '../components/PlayerSearch'
import { searchItems } from '../lib/search'
import { rowToPlayer, type WorldFile } from '../world/world'
import { useWorld } from '../world/hooks'
import { Radar } from '../components/Radar'
import { AttributeGrid } from '../components/AttributeGrid'
import { PageHeader, Placeholder } from '../components/ui'
import { isGoalkeeper } from '../data/attributeInfo'
import { attributeLabel, tableSections, type AppConfig } from '../data/config'
import { roleShort, type RoleDef } from '../data/roles'
import { HIDDEN_PLAYER_ATTRS, PERSONALITY_KEYS } from '../import/dump'
import type { PlayerRow } from '../data/db'
import { usePlayers } from '../data/hooks'
import {
  HIGH_IS_BAD,
  attrColor,
  attrNumber,
  parsePositionRatings,
  scoreTextColor,
  valueColor,
} from '../lib/attributes'
import { useCurrentCareer } from '../lib/career'
import { saveCompareIds } from '../lib/compare'
import { useConfig } from '../lib/config'
import { allRoleFits, roleScore } from '../lib/roleFit'
import { SERIES_COLORS } from '../lib/seriesColors'
import { byLastName } from '../lib/names'
import { footLevel, footText } from '../lib/profile'
import { eur, eurWagePerYear } from '../lib/money'

const MAX_PLAYERS = 5

export function Compare() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data } = usePlayers(career.id)
  const [params, setParams] = useSearchParams()
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, MAX_PLAYERS)
  const byId = useMemo(() => new Map((data ?? []).map((p) => [p.id, p])), [data])
  // Anyone in the world database can be compared too (ids "w<FM id>")
  const world = useWorld(career.id).data?.file
  const worldRows = useMemo(() => new Map((world?.rows ?? []).map((r) => [`w${r[0]}`, r])), [world])
  const players = ids
    .map((id) => {
      const row = world && id.startsWith('w') ? worldRows.get(id) : undefined
      return row ? fromWorld(world!, row, config) : byId.get(id)
    })
    .filter((p): p is PlayerRow => !!p)

  const setIds = (next: string[]) => {
    saveCompareIds(next)
    // Keep the role, pizza, season and competitions picked: only the players change
    const live = new URLSearchParams(window.location.search)
    if (next.length) live.set('ids', next.join(','))
    else live.delete('ids')
    setParams(live, { replace: true })
  }

  // Keepers compare on the keeper layout only when everyone selected is a keeper
  const kind =
    players.length > 0 && players.every((p) => isGoalkeeper(p.positions))
      ? 'goalkeepers'
      : 'outfield'
  const sections = tableSections(config.layout, kind)
    .map((s) => ({
      ...s,
      attributes: s.attributes.filter((a) => players.some((p) => p.attributes[a] !== undefined)),
    }))
    .filter((s) => s.attributes.length > 0)

  // Default role: the first player's best natural role
  const firstBest = players[0]
    ? allRoleFits(
        players[0].attributes,
        players[0].positions,
        config.roles,
        config.roleWeights,
      ).find((f) => f.natural)?.role.id
    : undefined
  const [roleChoice, setRoleChoice] = useUrlState<string | null>('roleId', null)
  const role = config.roles.find((r) => r.id === (roleChoice ?? firstBest)) ?? config.roles[0]
  // A role also switches the pizza to the stat profile with that role (as World does);
  // the pizza can still be changed by hand afterwards.
  const [, setPizzaId] = useUrlState<string | null>('pizza', null)
  const pickRole = (id: string) => {
    setRoleChoice(id)
    const r = config.roles.find((x) => x.id === id)
    const fit = r && config.statProfiles.find((p) => profileFitsRole(p, r.name))
    if (fit) setPizzaId(fit.id)
  }

  const series = players.map((p, i) => ({ name: p.name, color: SERIES_COLORS[i], player: p }))
  const avg = (p: PlayerRow, names: string[]) => {
    const vals = names
      .map((a) => attrNumber(p.attributes[a]))
      .filter((v): v is number => v !== null)
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
  }

  const squad = useMemo(
    () =>
      searchItems(
        (data ?? [])
          .filter((p) => p.in_squad)
          .sort(byLastName)
          .map((p) => ({ id: p.id, name: p.name, detail: p.positions, group: 'Your squad' })),
      ),
    [data],
  )
  const others = useMemo(() => {
    const mine = new Set((data ?? []).map((p) => p.fm_uid))
    return searchItems(
      (world?.rows ?? [])
        .filter((r) => !mine.has(r[0]))
        .map((r) => ({
          id: `w${r[0]}`,
          name: r[1],
          detail: [r[5] ?? 'Free agent', r[7]].filter(Boolean).join(' · '),
          group: 'World',
        })),
    )
  }, [world, data])
  const pickable = [...squad, ...others].filter((p) => !ids.includes(p.id))

  const rows = buildRows(players, role, config)
  const pizza = useComparePizza(series)

  return (
    <>
      <PageHeader title="Compare" />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {series.map((s) => (
          <span
            key={s.player.id}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface pr-1 pl-3 text-sm"
          >
            <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            <Link
              to={
                s.player.id.startsWith('w')
                  ? `/world/${s.player.id.slice(1)}`
                  : `/squad/${s.player.id}`
              }
              className="font-medium hover:text-accent"
            >
              {s.name}
            </Link>
            <button
              type="button"
              aria-label={`Remove ${s.name}`}
              onClick={() => setIds(ids.filter((id) => id !== s.player.id))}
              className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
            >
              <X className="size-4" aria-hidden />
            </button>
          </span>
        ))}
        {ids.length < MAX_PLAYERS && (
          <PlayerSearch
            items={pickable}
            initial={squad.filter((p) => !ids.includes(p.id))}
            onPick={(p) => setIds([...ids, p.id])}
            placeholder={world ? 'Add player: your squad or anyone' : 'Add player: type a name'}
          />
        )}
      </div>

      {players.length === 0 ? (
        <Placeholder>Pick players above, or use “Compare” on a player's page.</Placeholder>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 card px-3 py-2 text-sm">
            <label className="flex min-w-0 items-center gap-2">
              <span className="text-muted">Role</span>
              <select
                aria-label="Role"
                value={role?.id ?? ''}
                onChange={(e) => pickRole(e.target.value)}
                className="min-h-9 max-w-full min-w-0 rounded-lg border border-border bg-surface-2 px-2 text-sm font-normal"
              >
                {(['ip', 'oop'] as const).map((phase) => (
                  <optgroup
                    key={phase}
                    label={phase === 'ip' ? 'In possession' : 'Out of possession'}
                  >
                    {config.roles
                      .filter((r) => r.phase === phase)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {pizza.controls && (
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-muted">Pizza</span>
                {pizza.controls}
              </span>
            )}
            <InfoTip
              label="How to read the comparison"
              text={
                <span className="grid gap-1">
                  {role && (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      Attributes for {role.name}:
                      <span className="inline-flex items-center gap-1">
                        <span className={clsx('size-2.5 rounded-sm', KEY_SWATCH)} /> Key
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className={clsx('size-2.5 rounded-sm', PREFERRED_SWATCH)} /> Preferred
                      </span>
                    </span>
                  )}
                  <span>▲ best · = all the same</span>
                  <span>Wages are per year. Hover or tap a short name for the full one.</span>
                </span>
              }
            />
          </div>
          {/* Attributes and the profile / positions / roles / hidden blocks */}
          <div
            className={clsx(
              'grid items-stretch gap-4',
              // Side by side on wide screens, whatever the number of players
              'min-[1760px]:grid-cols-[44rem_minmax(0,1fr)]',
            )}
          >
            <div className="min-w-0 card p-3">
              <AttributeGrid
                players={series.map((s) => ({ key: s.player.id, colour: s.color, p: s.player }))}
                goalkeepers={kind === 'goalkeepers'}
                role={role}
              />
            </div>
            <div className="min-w-0">
              <CompareRows rows={rows} series={series} />
            </div>
          </div>
          <div className="mt-4 grid items-stretch gap-4 lg:grid-cols-3">
            <Radar
              title="Attribute areas (average)"
              axes={sections.map((s) => s.label)}
              series={series.map((s) => ({
                name: s.name,
                color: s.color,
                values: sections.map((sec) => avg(s.player, sec.attributes)),
              }))}
            />
            <Radar
              title={`Key attributes${role ? ` · ${role.name}` : ''}`}
              axes={(role?.key ?? []).map((a) => attributeLabel(config, a))}
              series={series.map((s) => ({
                name: s.name,
                color: s.color,
                values: (role?.key ?? []).map((a) => attrNumber(s.player.attributes[a])),
              }))}
            />
            {pizza.chart}
          </div>
        </>
      )}
    </>
  )
}

type Cell = {
  text: string
  /** Shown instead of the text (a flag or crest); the text is then its name on hover / tap. */
  node?: ReactNode
  /** Hover text, e.g. a role's full name. */
  title?: string
  className?: string
  best?: boolean
  equal?: boolean
  /** Words: the font shrinks so a long word fits instead of breaking. */
  fit?: boolean
}
type Row =
  | { type: 'group'; label: string }
  | { type: 'row'; label: string; title?: string; cells: Cell[]; mark?: 'key' | 'preferred' }

const textCells = (values: (string | null | undefined)[]): Cell[] =>
  values.map((v) => ({ text: v ?? '–', fit: true }))

/** Number cells; the best value is marked. `color` colours each value. */
function numCells(
  values: (number | null)[],
  opts: {
    best?: 'high' | 'low' | 'none'
    color?: (v: number) => string
    format?: (v: number) => string
  } = {},
): Cell[] {
  const best = opts.best ?? 'high'
  const known = values.filter((v): v is number => v !== null)
  const top =
    known.length > 1 && best !== 'none'
      ? best === 'high'
        ? Math.max(...known)
        : Math.min(...known)
      : null
  // Everyone the same: an equal sign, not a "best" on each
  const equal =
    known.length > 1 && known.length === values.length && known.every((v) => v === known[0])
  return values.map((v) =>
    v === null
      ? { text: '–', className: 'text-muted' }
      : {
          text: opts.format ? opts.format(v) : String(v),
          className: opts.color?.(v),
          best: !equal && v === top,
          equal: equal && best !== 'none',
        },
  )
}

function buildRows(players: PlayerRow[], role: RoleDef | undefined, config: AppConfig): Row[] {
  const rows: Row[] = []
  const group = (label: string) => rows.push({ type: 'group', label })
  const row = (label: string, cells: Cell[], mark?: 'key' | 'preferred', title?: string) =>
    rows.push({ type: 'row', label, cells, mark, title })

  group('Profile')
  row(
    'Age',
    numCells(
      players.map((p) => p.age),
      { best: 'none' },
    ),
  )
  // Flag and crest; the name shows on hover / tap
  row(
    'Nation',
    players.map((p) =>
      p.nation
        ? { text: p.nation, node: <Pic kind="flag" id={nationId(p.nation)} name={p.nation} /> }
        : { text: '–' },
    ),
  )
  row(
    'Club',
    players.map((p) => {
      const name = p.extra.Club ?? 'Your squad'
      return { text: name, node: <Pic kind="club" id={p.extra['Club ID']} name={name} /> }
    }),
  )
  row(
    'Height (cm)',
    numCells(
      players.map((p) => p.height_cm),
      { best: 'none' },
    ),
  )
  // Both feet on one row as numbers (left/right); the words on hover
  row(
    'L/R foot',
    players.map((p) => {
      const feet = [p.left_foot, p.right_foot].map((f) =>
        footLevel(f, config.footWords, config.footMins),
      )
      const short = feet.map((f) => (f ? (f.value ?? f.word) : '–'))
      const long = [p.left_foot, p.right_foot].map(
        (f) => footText(f, config.footWords, config.footMins) ?? '–',
      )
      return { text: short.join('/'), title: `Left: ${long[0]} · Right: ${long[1]}` }
    }),
    undefined,
    'Left foot / right foot',
  )
  row('Personality', textCells(players.map((p) => p.personality)))
  for (const [label, key] of [
    ['Wage', 'Wage'],
    ['Transfer value', 'Transfer Value'],
    ['Contract expires', 'Expires'],
  ])
    if (players.some((p) => p.extra[key]))
      row(label, textCells(players.map((p) => shortMoneyOrDate(p.extra[key]))))

  const ratings = players.map((p) => parsePositionRatings(p.extra['Reader positions']))
  const positions = POSITION_ORDER.filter((pos) => ratings.some((r) => (r[pos] ?? 0) >= 10))
  if (positions.length) {
    group('Positions')
    for (const pos of positions)
      row(
        pos,
        numCells(
          ratings.map((r) => r[pos] ?? null),
          { color: (v) => attrColor(v) },
        ),
      )
  }

  group('Roles')
  if (role)
    row(
      roleShort(role),
      numCells(
        players.map((p) => roleScore(p.attributes, role, config.roleWeights)),
        { color: scoreTextColor },
      ),
      undefined,
      role.name,
    )
  for (const phase of ['ip', 'oop'] as const) {
    const fits = players.map(
      (p) =>
        allRoleFits(p.attributes, p.positions, config.roles, config.roleWeights).find(
          (x) => x.natural && x.role.phase === phase,
        ) ?? null,
    )
    row(
      phase === 'ip' ? 'Best IP role' : 'Best OOP role',
      fits.map((f) =>
        f
          ? {
              text: `${roleShort(f.role)} (${f.score})`,
              title: f.role.name,
              className: scoreTextColor(f.score),
            }
          : { text: '–' },
      ),
      undefined,
      phase === 'ip' ? 'Best role in possession' : 'Best role out of possession',
    )
  }

  if (config.showHidden) {
    const hidden = ['CA', 'PA', ...HIDDEN_PLAYER_ATTRS, ...PERSONALITY_KEYS.map(([, l]) => l)]
    const shown = hidden.filter((k) => players.some((p) => p.extra[k]))
    if (shown.length) {
      group('Hidden')
      for (const k of shown) {
        const nums = players.map((p) => (p.extra[k] ? Number(p.extra[k]) : null))
        const scale20 = k !== 'CA' && k !== 'PA'
        // Short name from Settings > Attributes, the full one on hover
        const short = config.attributes[k]?.abbr || ATTRIBUTE_INFO[k]?.abbr || k
        row(
          short,
          numCells(nums, {
            best: HIGH_IS_BAD.has(k) ? 'low' : 'high',
            color: scale20 ? (v) => valueColor(k, v) : (v) => attrColor(v / 10),
          }),
          undefined,
          short !== k ? attributeLabel(config, k) : undefined,
        )
      }
    }
  }
  return rows
}

const POSITION_ORDER = [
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

type Series = { name: string; color: string; player: PlayerRow }

/** A flag or crest with its name on hover, focus or tap; the name itself when there is no picture. */
function Pic({
  kind,
  id,
  name,
}: {
  kind: PictureKind
  id: string | number | null | undefined
  name: string
}) {
  const { pictures } = useConfig()
  const url = pictureUrl(pictures, kind, id ?? null)
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <>{name}</>
  return (
    <Tooltip text={name}>
      <button type="button" aria-label={name} className="inline-flex cursor-help">
        <img
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className={kind === 'flag' ? 'h-3 w-auto rounded-[2px]' : 'size-4 object-contain'}
        />
      </button>
    </Tooltip>
  )
}

/** A short name with its full name on hover, focus or tap. */
const Best = () => (
  <span className="ml-1 text-xs text-muted" aria-label="best">
    ▲
  </span>
)
const Equal = () => (
  <span className="ml-1 text-xs text-muted" aria-label="all the same">
    =
  </span>
)
/** Sticky first column: keeps its solid background, so only text and the side bar change. */
const MARK_LABEL = {
  key: KEY_LABEL,
  preferred: PREFERRED_LABEL,
}
const MARK = {
  key: `${KEY_ROW} text-text`,
  preferred: `${PREFERRED_ROW} text-text`,
}

/** Wide comparison: which blocks go in each column, and their order when stacked. */
const LEFT = ['Profile', 'Positions', 'Roles']
const RIGHT = ['Hidden']
const ORDER = ['Profile', 'Positions', 'Roles', 'Hidden']

/** Rows split at their group headings. */
function groupsOf(rows: Row[]) {
  const out: { label: string; rows: Extract<Row, { type: 'row' }>[] }[] = []
  for (const r of rows) {
    if (r.type === 'group') out.push({ label: r.label, rows: [] })
    else if (out.length) out[out.length - 1].rows.push(r)
    else out.push({ label: '', rows: [r] })
  }
  return out.filter((g) => g.rows.length)
}

/** Phones: names stay on top, every row shows all players side by side. Wider: a table. */
export function CompareRows({ rows, series }: { rows: Row[]; series: Series[] }) {
  const cols = { gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }
  const grid = {
    gridTemplateColumns: `minmax(6rem, 1fr) repeat(${series.length}, minmax(0, 1fr))`,
  }
  return (
    <>
      {/* Phone */}
      <div className="md:hidden">
        <div
          className="sticky -top-4 z-10 -mx-4 grid gap-1 border-b border-border bg-bg px-4 pt-3 pb-2"
          style={cols}
        >
          {series.map((s) => (
            <span
              key={s.player.id}
              className="flex min-w-0 items-center justify-center gap-1.5 text-xs font-semibold"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate">{s.player.name.split(' ').at(-1)}</span>
            </span>
          ))}
        </div>
        {rows.map((r, i) =>
          r.type === 'group' ? (
            <h3
              key={i}
              className="mt-3 mb-0.5 text-xs font-semibold tracking-wide text-muted uppercase"
            >
              {r.label}
            </h3>
          ) : (
            <div
              key={i}
              className={clsx('border-b border-border/60 px-1 py-0.5', r.mark && MARK[r.mark])}
            >
              <div className="text-xs text-muted">
                <TipText title={r.title}>{r.label}</TipText>
              </div>
              <div className="grid gap-1 text-center text-sm tabular-nums" style={cols}>
                {r.cells.map((c, j) => (
                  <span key={j} className={clsx('truncate', c.className, c.best && 'font-bold')}>
                    {/* The marker hangs off the right so the value stays centred */}
                    <span className="relative inline-block">
                      <TipText title={c.title}>{c.node ?? c.text}</TipText>
                      {(c.best || c.equal) && (
                        <span className="absolute top-0 left-full">
                          {c.best ? <Best /> : <Equal />}
                        </span>
                      )}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ),
        )}
      </div>

      {/* Tablet and desktop: one block per group (Profile, Positions, Roles, Hidden), styled like
          the attribute card, flowing into as many columns as fit */}
      <div className="@container hidden h-full card p-3 md:block">
        {/* One column: Profile, Positions, Roles, Hidden. Two: Profile, Positions and Roles on the
            left, Hidden on its own on the right. */}
        <div className="flex flex-col gap-3 @2xl:grid @2xl:grid-cols-2 @2xl:items-start @2xl:gap-x-4">
          {[LEFT, RIGHT].map((side, n) => (
            <div key={n} className="contents @2xl:flex @2xl:flex-col @2xl:gap-3">
              {groupsOf(rows)
                .filter(
                  (g) =>
                    side.includes(g.label) ||
                    (n === 0 && !LEFT.includes(g.label) && !RIGHT.includes(g.label)),
                )
                .map((g) => (
                  <section
                    key={g.label}
                    style={{ order: ORDER.indexOf(g.label) }}
                    className="grid content-start text-sm"
                  >
                    <div
                      className="grid items-end gap-x-2 border-b border-border pb-1 text-xs"
                      style={grid}
                    >
                      <span className="font-semibold tracking-wide text-muted uppercase">
                        {g.label}
                      </span>
                      {series.map((s) => (
                        <span key={s.player.id} className="flex justify-end" title={s.name}>
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                        </span>
                      ))}
                    </div>
                    {g.rows.map((r, i) => (
                      <div
                        key={i}
                        className={clsx(
                          'grid items-center gap-x-2 border-b border-border/30 py-0.5 pl-1.5',
                          r.mark === 'key' && KEY_ROW,
                          r.mark === 'preferred' && PREFERRED_ROW,
                        )}
                        style={grid}
                      >
                        <span
                          className={clsx('leading-tight text-muted', r.mark && MARK_LABEL[r.mark])}
                        >
                          <TipText title={r.title}>{r.label}</TipText>
                        </span>
                        {r.cells.map((c, j) => (
                          <span
                            key={j}
                            className={clsx(
                              'flex min-w-0 items-center justify-end text-right leading-tight tabular-nums',
                              c.className,
                              c.best && 'font-semibold',
                            )}
                          >
                            <span data-fit-cell className="min-w-0">
                              <TipText title={c.title}>
                                {c.fit && !c.node ? <FitText text={c.text} /> : (c.node ?? c.text)}
                              </TipText>
                            </span>
                            {/* Same fixed slot as the attribute card, so every value lines up */}
                            {series.length > 1 && (
                              <span
                                className="inline-block w-2.5 shrink-0 text-center text-[10px] font-normal text-muted"
                                aria-label={c.best ? 'best' : c.equal ? 'all the same' : undefined}
                              >
                                {c.best ? '▲' : c.equal ? '=' : ''}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    ))}
                  </section>
                ))}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/** A world database player in the squad's shape, for the comparison. */
function fromWorld(file: WorldFile, row: WorldFile['rows'][number], config: AppConfig): PlayerRow {
  const w = rowToPlayer(file, row)
  const extra: Record<string, string> = Object.fromEntries(
    Object.entries(w.hidden).map(([k, v]) => [k, String(v)]),
  )
  if (w.ca != null) extra.CA = String(w.ca)
  if (w.pa != null) extra.PA = String(w.pa)
  extra.Club = w.club ?? 'Free agent'
  if (w.clubId) extra['Club ID'] = String(w.clubId)
  // Contract and value as the squad import writes them, and FM's position ratings
  if (w.wage != null) extra.Wage = eurWagePerYear(w.wage)
  if (w.expires) {
    const [y, m, d] = w.expires.split('-').map(Number)
    extra.Expires = d ? `${d}/${m}/${y}` : w.expires
  }
  if (w.value != null) extra['Transfer Value'] = eur(w.value)
  const ratings = Object.entries(w.ratings)
  if (ratings.length) extra['Reader positions'] = ratings.map(([k, v]) => `${k}:${v}`).join(' ')
  return {
    id: `w${w.id}`,
    career_id: '',
    fm_uid: w.id,
    name: w.name,
    positions: w.positions,
    squad_number: null,
    age: w.age,
    nation: w.nation,
    second_nation: w.secondNation,
    height_cm: w.height,
    // Foot strengths (1–20) as the words the squad shows (Settings > Personality and feet)
    left_foot: footText(w.footLeft, config.footWords, config.footMins),
    right_foot: footText(w.footRight, config.footWords, config.footMins),
    personality: w.personality,
    attributes: w.attributes,
    extra,
    in_squad: false,
    updated_at: '',
  }
}

/**
 * Everyone on one pizza for one stat profile: the first player filled, the others as lines.
 * Season stats from the save imports, percentiles against the profile's pool.
 */
function useComparePizza(series: Series[]): { controls: ReactNode; chart: ReactNode } {
  const config = useConfig()
  const career = useCurrentCareer()
  const world = useWorld(career.id).data?.file
  const { data: seasons } = useStatsSeasons(career.id)
  const [picked, setPicked] = useUrlState<number | null>('stats-season', null)
  const season = picked ?? seasons?.[0] ?? null
  const [kind, setKind] = useUrlState<StatKind>('stats-kind', 'overall', TEXT as never)
  const { data: file, isPending } = useSeasonStats(career.id, season)
  const [pizzaId, setPizzaId] = useUrlState<string | null>('pizza', null)
  const first = series[0]?.player
  const profile =
    config.statProfiles.find((p) => p.id === pizzaId) ??
    config.statProfiles.find((p) => fitsProfile(p, first?.positions ?? null)) ??
    config.statProfiles[0] ??
    null
  const pool = useMemo(
    () =>
      world?.rows.map((r) => ({
        id: r[0],
        positions: r[7],
        league: r[28] ?? null,
        women: r[30] === 1,
      })) ?? [],
    [world],
  )
  const ids = series.map((s) => s.player.fm_uid)
  const league =
    config.pizza.pool === 'league' && first?.fm_uid != null
      ? (world?.rows.find((r) => r[0] === first.fm_uid)?.[28] ?? null)
      : null
  const bench = useProfileBench(career.id, profile)
  const reg = useMemo(() => {
    if (!file) return null
    const leagueNow = new Map(pool.map((p) => [p.id, p.league]))
    return regulars(
      statsIndex(file, kind),
      config.pizza.regularPct,
      file,
      (id) => leagueNow.get(id),
      bench.within,
    )
  }, [file, kind, pool, config.pizza.regularPct, bench.within])
  const result = useMemo(() => {
    if (!file || !profile || !reg) return null
    return pizzaParts(
      profile,
      ids.filter((x): x is number => x != null),
      pool,
      statsIndex(file, kind),
      reg,
      league,
      bench.lines,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, profile, ids.join(','), pool, kind, reg, league, bench.lines])
  const select = 'min-h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm font-normal'
  if (!seasons?.length)
    return {
      controls: null,
      chart: (
        <ChartCard title="Season stats">
          <p className="text-sm text-muted">
            No season stats yet. They are stored for every player from the next save import on.
          </p>
        </ChartCard>
      ),
    }
  if (!profile) return { controls: null, chart: null }
  const pizzaSeries = series.map((s) => {
    const found = s.player.fm_uid != null ? result?.parts.get(s.player.fm_uid) : undefined
    const parts = found ?? profile.metrics.map(() => ({ value: null, pct: null }))
    const none = !isPending && parts.every((x) => x.pct === null)
    return {
      name: none ? `${s.name} (no stats)` : s.name,
      color: s.color,
      parts,
      score: pizzaScore(parts),
    }
  })
  return {
    controls: (
      <>
        <ProfileSelect value={profile.id} onChange={setPizzaId} />
        <select
          aria-label="Season"
          value={season ?? ''}
          onChange={(e) => setPicked(Number(e.target.value))}
          className={select}
        >
          {seasons.map((y) => (
            <option key={y} value={y}>
              {seasonText(y)}
            </option>
          ))}
        </select>
        <select
          aria-label="Competitions"
          value={kind}
          onChange={(e) => setKind(e.target.value as StatKind)}
          className={select}
        >
          {STAT_KINDS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </>
    ),
    chart: (
      <PizzaChart
        title={profile.name}
        slices={pizzaSlices(profile)}
        series={pizzaSeries}
        colors={config.pizza.colors}
        bench={result ? { ...bench, marks: result.marks } : undefined}
        note={
          isPending
            ? 'Opening the season stats…'
            : `${seasonText(season!)}, ${STAT_KINDS.find(([k]) => k === kind)?.[1] ?? kind}. Percentiles against ${result?.poolSize ?? 0} regulars who play ${profile.name} positions${league ? ` in ${first?.name ?? 'the first player'}'s league` : ''} (${config.pizza.regularPct}% of their league's busiest player's minutes). A player with few minutes counts partly at the regulars' average; under ${FLOOR_MINUTES} minutes he has no slice.`
        }
      />
    ),
  }
}

/** Wage without "p/a" (the (i) says wages are per year) and dates as dd/mm/yy. */
function shortMoneyOrDate(v: string | undefined): string | undefined {
  if (!v) return v
  const date = v.match(/^(\d{1,2})\/(\d{1,2})\/\d{2}(\d{2})$/)
  if (date) return `${date[1].padStart(2, '0')}/${date[2].padStart(2, '0')}/${date[3]}`
  return v.replace(/\s*p\/a$/, '')
}

/**
 * Text that wraps only between words; when one word is still wider than its cell, the font
 * shrinks (down to 70%) until it fits, instead of breaking the word or cutting it with "…".
 */
function FitText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const span = ref.current
    const cell = span?.closest('[data-fit-cell]') as HTMLElement | null
    if (!span || !cell) return
    const fit = () => {
      let s = 1
      span.style.fontSize = '1em'
      while (s > 0.7 && span.scrollWidth > cell.clientWidth + 0.5) {
        s -= 0.05
        span.style.fontSize = `${s}em`
      }
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(cell)
    return () => ro.disconnect()
  }, [text])
  return (
    <span ref={ref} className="inline-block max-w-full [overflow-wrap:normal] break-keep">
      {text}
    </span>
  )
}
