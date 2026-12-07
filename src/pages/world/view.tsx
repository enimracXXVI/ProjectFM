import { worldFilterDefs } from './filters'
import { profileFitsRole } from '../../world/profiles'
import { leagueName, levelOf } from '../../world/leagues'
import { seasonText } from '../../data/seasons'
import { METRICS, metricValue, statsIndex } from '../../world/stats'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { downloadCsv, toCsv } from '../../lib/csv'
import { loadSeasonStats } from '../../world/storage'
import { positionCode } from '../../lib/positionOrder'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { useWorld } from '../../world/hooks'
import { EUR_PER_GBP } from '../../lib/money'
import { type WorldRow } from '../../world/world'
import { type SortCol, defaultSort } from './shared'

import type { WorldResults, WorldUrlState } from './hooks'
import type { PlayerRow } from '../../data/db'

/** The World page's handlers and cell helpers, worked out once the world database is open. */
export function worldView(
  urlState: WorldUrlState,
  worldResults: WorldResults,
  ctx: {
    career: ReturnType<typeof useCurrentCareer>
    config: ReturnType<typeof useConfig>
    data: NonNullable<ReturnType<typeof useWorld>['data']>
    mySquad: PlayerRow[]
  },
) {
  const {
    setPositions,
    setRoleId,
    profileId,
    setProfileId,
    like,
    sorts,
    setSorts,
    pick,
    setExporting,
    limit,
    setHiddenAuto,
  } = urlState
  const { filters, statsSeason, statsFile, metric, profile, role, results } = worldResults
  const { career, config, data, mySquad } = ctx
  const keys = sorts.length ? sorts : [defaultSort(profile, metric, role, like)]
  const toggleSort = (col: SortCol, shift = false) =>
    setSorts(
      pick(
        `sort:${col}`,
        shift,
        keys,
        (base) =>
          base.length === 1 && base[0].col === col
            ? [{ col, asc: !base[0].asc }]
            : [{ col, asc: col === 'name' }],
        (base) =>
          base.some((k) => k.col === col)
            ? base.map((k) => (k.col === col ? { col, asc: !k.asc } : k))
            : [...base, { col, asc: col === 'name' }],
      ),
    )
  const sortIcon = (col: SortCol) => {
    const i = keys.findIndex((k) => k.col === col)
    return i < 0
      ? null
      : { Icon: keys[i].asc ? ChevronUp : ChevronDown, order: keys.length > 1 ? i + 1 : null }
  }

  // Every matching player (not only the ones shown) with all season stats, for Excel
  const exportCsv = async () => {
    setExporting(true)
    try {
      const file =
        statsFile ?? (statsSeason !== null ? await loadSeasonStats(career.id, statsSeason) : null)
      const index = file ? statsIndex(file, filters.statKind) : null
      const header = [
        'Name',
        'Age',
        'Nation',
        'Club',
        'League',
        'Positions',
        'Women',
        'Youth/reserve team',
        ...(config.showHidden ? ['CA', 'PA'] : []),
        'Value (€)',
        'Wage (€ p/a)',
        'Expires',
        'Overall',
        ...(role ? [role.name] : []),
        ...(profile ? [profile.name] : []),
        ...(metric ? [`${metric.label} (ranked)`] : []),
        ...(index ? METRICS.map((m) => m.label) : []),
      ]
      const rows = results.map((o) => {
        const r = o.row
        const s = index?.get(r[0])
        return [
          r[1],
          r[2],
          r[3],
          r[5],
          leagueText(r),
          r[7],
          r[30] === 1 ? 'Yes' : '',
          (r[31] ?? 0) > 0 ? 'Yes' : '',
          ...(config.showHidden ? [r[9], r[10]] : []),
          r[11] != null ? Math.round(r[11] * EUR_PER_GBP) : null,
          r[12] != null ? Math.round(r[12] * 52 * EUR_PER_GBP) : null,
          r[13],
          o.ovr,
          ...(role ? [o.score] : []),
          ...(profile ? [o.prof] : []),
          ...(metric ? [o.stat] : []),
          ...(index ? METRICS.map((m) => (s ? metricValue(s, m.key) : null)) : []),
        ]
      })
      const season =
        file && statsSeason !== null ? `-${seasonText(statsSeason).replace('/', '-')}` : ''
      downloadCsv(`world${season}.csv`, toCsv(header, rows, config.csv))
    } finally {
      setExporting(false)
    }
  }

  // Picking a role: its positions become the Position filter, and its stat profile (when one
  // fits and none is picked) the profile ranked by
  const pickRole = (id: string) => {
    setRoleId(id)
    setSorts([])
    setHiddenAuto([])
    const r = config.roles.find((x) => x.id === id)
    if (!r) return
    if (r.positions.length) setPositions(r.positions.map(positionCode))
    if (!profileId) {
      const fit = config.statProfiles.find((p) => profileFitsRole(p, r.name))
      if (fit) setProfileId(fit.id)
    }
  }

  const filterDefs = worldFilterDefs(urlState, worldResults, { config, data, mySquad })

  const shown = results.slice(0, limit)
  const leagueText = (row: WorldRow) =>
    row[28] != null
      ? leagueName(row[28], data.file.leagues?.[String(row[28])], config.competitions)
      : null
  const leagueCell = (row: WorldRow, level: ReturnType<typeof levelOf>) => (
    <span
      className="inline-flex max-w-56 items-center gap-1.5"
      title={(() => {
        const l = row[28] != null ? data.file.leagues?.[String(row[28])] : undefined
        const how = `${config.leagueLevel.strength}% squad strength (best ${config.leagueLevel.best}), ${100 - config.leagueLevel.strength}% reputation`
        if (level?.from === 'club')
          return `The save gives this club no league: its own level ${level.level} (${how})`
        return `League level ${level?.level ?? '–'} (${how}) · squad strength ${l?.strength ?? '–'} · reputation ${l?.rep != null ? Math.round(l.rep / 100) : '–'}`
      })()}
    >
      <span className="truncate">{leagueText(row) ?? '–'}</span>
      {row[30] === 1 && (
        <span className="shrink-0 rounded bg-pink-500/15 px-1 text-[10px] font-semibold text-pink-300">
          Women
        </span>
      )}
      {(row[31] ?? 0) > 0 && (
        <span className="shrink-0 rounded bg-sky-500/15 px-1 text-[10px] font-semibold text-sky-300">
          Youth/res.
        </span>
      )}
      {level && (
        <span className="shrink-0 tabular-nums">
          {level.from === 'club' ? '≈' : ''}
          {level.level}
        </span>
      )}
    </span>
  )
  return {
    keys,
    toggleSort,
    sortIcon,
    exportCsv,
    pickRole,
    filterDefs,
    shown,
    leagueText,
    leagueCell,
    config,
    data,
    mySquad,
  }
}

export type WorldView = ReturnType<typeof worldView>
