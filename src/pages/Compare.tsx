import { clsx } from 'clsx'
import { KEY_SWATCH, PREFERRED_SWATCH } from '../lib/roleMarks'
import { X } from 'lucide-react'
import { useMemo } from 'react'
import { InfoTip } from '../components/ChartFrame'
import { useUrlState } from '../lib/urlState'
import { profileFitsRole } from '../world/profiles'
import { Link, useSearchParams } from 'react-router-dom'
import { PlayerSearch } from '../components/PlayerSearch'
import { searchItems } from '../lib/search'
import { useWorld } from '../world/hooks'
import { Radar } from '../components/Radar'
import { AttributeGrid } from '../components/AttributeGrid'
import { PageHeader, Placeholder } from '../components/ui'
import { isGoalkeeper } from '../data/attributeInfo'
import { attributeLabel, tableSections } from '../data/config'
import type { PlayerRow } from '../data/db'
import { usePlayers } from '../data/hooks'
import { attrNumber } from '../lib/attributes'
import { useCurrentCareer } from '../lib/career'
import { saveCompareIds } from '../lib/compare'
import { useConfig } from '../lib/config'
import { allRoleFits } from '../lib/roleFit'
import { SERIES_COLORS } from '../lib/seriesColors'
import { byLastName } from '../lib/names'
import { buildRows } from './compare/rows'
import { CompareRows } from './compare/CompareRows'
import { fromWorld } from './compare/fromWorld'
import { useComparePizza } from './compare/pizza'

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
  const lookup = (id: string) => {
    const row = world && id.startsWith('w') ? worldRows.get(id) : undefined
    return row ? fromWorld(world!, row, config) : byId.get(id)
  }
  const players = ids.map(lookup).filter((p): p is PlayerRow => !!p)
  // The comparison before this one (Compare on a player page starts afresh)
  const prev = (params.get('prev') ?? '')
    .split(',')
    .filter((id) => id && !ids.includes(id))
    .map((id) => ({ id, player: lookup(id) }))
    .filter((x): x is { id: string; player: PlayerRow } => !!x.player)

  const setIds = (next: string[], keepPrev = true) => {
    saveCompareIds(next)
    // Keep the role, pizza, season and competitions picked: only the players change
    const live = new URLSearchParams(window.location.search)
    if (next.length) live.set('ids', next.join(','))
    else live.delete('ids')
    if (!keepPrev) live.delete('prev')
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

      {prev.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="min-w-0 text-muted">
            Previous: {prev.map((x) => x.player.name).join(', ')}
          </span>
          <button
            type="button"
            onClick={() => setIds([...ids, ...prev.map((x) => x.id)].slice(0, MAX_PLAYERS), false)}
            className="min-h-9 rounded-lg border border-border px-3 font-semibold hover:bg-surface-2"
          >
            Add back
          </button>
          <button
            type="button"
            onClick={() => setIds(ids, false)}
            className="min-h-9 px-1 text-muted hover:text-text"
          >
            Dismiss
          </button>
        </div>
      )}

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
