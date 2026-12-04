import { clsx } from 'clsx'
import { CopyName } from '../components/CopyName'
import { Flag } from '../components/Pictures'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { DbUpdateNotice } from '../components/DbUpdateNotice'
import { PageHeader, Placeholder } from '../components/ui'
import type { StaffRow } from '../data/db'
import { useStaff } from '../data/hooks'
import { STAFF_GROUPS, groupOf, jobOrder, type StaffGroup } from '../data/staffJobs'
import { ATTRIBUTE_GROUPS, ratingColor } from '../data/staffInfo'
import { TEAMS, type Team } from '../data/teams'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { byLastName } from '../lib/names'
import { valueOf, wordOf } from '../lib/valueWord'
import { FilterChips } from '../components/filters/FilterBar'
import { Chip } from '../components/PositionChips'

const teamOfStaff = (s: StaffRow): Team => (s.team === 'u21' || s.team === 'u18' ? s.team : 'first')

/** All staff, first team and youth teams, grouped like FM's staff screen. */
export function Staff() {
  const career = useCurrentCareer()
  const { data, isPending, error } = useStaff(career.id)
  // Filters and sort live in the URL, so going back to this page keeps them
  const [params, setParams] = useSearchParams()
  const team = (params.get('team') ?? 'all') as Team | 'all'
  const category = (params.get('category') ?? 'all') as StaffGroup | 'all'
  const sort: Sort = { col: params.get('sort') ?? '', asc: params.get('dir') !== 'desc' }
  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const onSort = (col: string) => {
    // Names and text sort A–Z first; numbers highest first
    const firstAsc = col === 'name' || col === 'job' || col === 'personality' || col === 'team'
    const asc = sort.col === col ? !sort.asc : firstAsc
    setParam({ sort: col, dir: asc ? 'asc' : 'desc' })
  }
  const all = data ?? []
  // Staff imported before migration 0007 have no team or job code
  const needsUpdate = all.length > 0 && all.every((s) => s.job_code === undefined)
  const { staffGroups } = useConfig()
  const list = all.filter((s) => team === 'all' || teamOfStaff(s) === team)
  const groups = STAFF_GROUPS.filter(([g]) => category === 'all' || g === category).map(
    ([g, label]) =>
      [g, label, list.filter((s) => groupOf(s.role, staffGroups) === g)] as [
        StaffGroup,
        string,
        StaffRow[],
      ],
  )

  return (
    <>
      <PageHeader
        title="Staff"
        count={data ? all.length : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/world-staff"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline"
            >
              World Staff
            </Link>
            <Link
              to="/staff/new"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-accent px-4 text-sm font-semibold text-bg hover:bg-accent-strong"
            >
              <Plus className="size-4" aria-hidden /> Add staff
            </Link>
          </div>
        }
      />
      {needsUpdate && (
        <div className="mb-4">
          <DbUpdateNotice update="0007" />
          <p className="mt-2 text-sm text-muted">
            Then import your save again: every member of staff comes in, not only the scouts.
          </p>
        </div>
      )}
      {error && <Placeholder>{error.message}</Placeholder>}
      {!isPending && all.length === 0 && (
        <Placeholder>No staff yet. Import your FM save to bring in all your staff.</Placeholder>
      )}
      {all.length > 0 && (
        <div className="mb-3">
          <FilterChips
            filters={[
              {
                id: 'team',
                label: 'Team',
                active: team !== 'all',
                summary: TEAMS.find(([t]) => t === team)?.[1] ?? team,
                clear: () => setParam({ team: null }),
                editor: (
                  <div className="flex flex-wrap gap-1">
                    {[
                      ['all', `All (${all.length})`] as [string, string],
                      // Staff are never youth candidates
                      ...TEAMS.filter(([t]) => t !== 'yc' && t !== 'loan').map(
                        ([t, label]) =>
                          [t, `${label} (${all.filter((s) => teamOfStaff(s) === t).length})`] as [
                            string,
                            string,
                          ],
                      ),
                    ].map(([t, label]) => (
                      <Chip
                        key={t}
                        on={team === t}
                        onClick={() => setParam({ team: t === 'all' ? null : t })}
                      >
                        {label}
                      </Chip>
                    ))}
                  </div>
                ),
              },
              {
                id: 'job',
                label: 'Jobs',
                active: category !== 'all',
                summary:
                  STAFF_GROUPS.find(([g]) => g === category)?.[1].replace(/ Staff$/, '') ??
                  category,
                clear: () => setParam({ category: null }),
                editor: (
                  <div className="flex flex-wrap gap-1">
                    {[
                      ['all', 'All jobs'] as [string, string],
                      ...STAFF_GROUPS.map(
                        ([g, label]) =>
                          [
                            g,
                            `${label.replace(/ Staff$/, '')} (${list.filter((s) => groupOf(s.role, staffGroups) === g).length})`,
                          ] as [string, string],
                      ),
                    ].map(([g, label]) => (
                      <Chip
                        key={g}
                        on={category === g}
                        onClick={() => setParam({ category: g === 'all' ? null : g })}
                      >
                        {label}
                      </Chip>
                    ))}
                  </div>
                ),
                wide: true,
              },
            ]}
          />
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {groups.map(([g, label, rows]) =>
          rows.length ? (
            <StaffTable
              key={g}
              label={label}
              rows={rows}
              showTeam={team === 'all'}
              sort={sort}
              onSort={onSort}
            />
          ) : null,
        )}
      </div>
    </>
  )
}

interface Sort {
  col: string
  asc: boolean
}

/** Every staff attribute, in Settings' order (Coaching, Scouting, Medical, Mental, Knowledge). */
const ALL_ATTRS = ATTRIBUTE_GROUPS.flatMap((g) => g.attributes)

const teamOrder = (s: StaffRow) => TEAMS.findIndex(([t]) => t === teamOfStaff(s))

function sortValue(s: StaffRow, col: string): number | string | null {
  if (col === 'name') return null
  if (col === 'job') return jobOrder(s.role)
  if (col === 'team') return teamOrder(s)
  if (col === 'age') return s.age
  if (col === 'personality') return s.personality ?? null
  const v = s.attributes[col]
  return v ? valueOf(v) : null
}

function StaffTable({
  label,
  rows,
  showTeam,
  sort,
  onSort,
}: {
  label: string
  rows: StaffRow[]
  showTeam: boolean
  sort: Sort
  onSort: (col: string) => void
}) {
  const { staffScale, staffShort } = useConfig()
  const sorted = [...rows].sort((a, b) => {
    if (sort.col === 'name') return sort.asc ? byLastName(a, b) : byLastName(b, a)
    if (sort.col) {
      const x = sortValue(a, sort.col)
      const y = sortValue(b, sort.col)
      // Empty values always last
      if (x === null && y !== null) return 1
      if (y === null && x !== null) return -1
      if (x !== null && y !== null && x !== y) {
        const c =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y))
        if (c) return sort.asc ? c : -c
      }
    }
    return jobOrder(a.role) - jobOrder(b.role) || byLastName(a, b)
  })
  const teamLabel = (s: StaffRow) => TEAMS.find(([t]) => t === teamOfStaff(s))?.[1]
  const head = (col: string, text: string, title: string, className?: string) => {
    const active = sort.col === col
    const Icon = sort.asc ? ChevronUp : ChevronDown
    return (
      <th
        key={col}
        className={clsx('px-2 py-1', className)}
        aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          title={title}
          onClick={() => onSort(col)}
          className={clsx(
            'inline-flex min-h-9 items-center gap-0.5 whitespace-nowrap uppercase',
            active && 'text-text',
          )}
        >
          {text}
          {active && <Icon className="size-3.5" aria-hidden />}
        </button>
      </th>
    )
  }
  return (
    <section>
      <h2 className="mb-2 font-semibold">
        {rows.length} {label}
      </h2>
      <div className="overflow-x-auto card">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs text-muted">
            <tr>
              {head('name', 'Name', 'Name', 'sticky left-0 z-[1] bg-surface-2 pl-3')}
              {head('job', 'Job', 'Job')}
              {showTeam && head('team', 'Team', 'Team')}
              {head('age', 'Age', 'Age', 'text-right')}
              {head('personality', 'Personality', 'Personality')}
              {ALL_ATTRS.map((c) => head(c, staffShort[c] ?? c, c, 'text-center'))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => (
              <tr key={s.id} className="border-t border-white/5">
                <td className="sticky left-0 z-[1] bg-surface px-3 py-2 whitespace-nowrap">
                  <span className="inline-flex items-center gap-2.5 align-middle">
                    <span
                      className={clsx(
                        'grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-bold',
                        jobTone(s.role),
                      )}
                      aria-hidden
                    >
                      {initials(s.name)}
                    </span>
                    <span className="flex flex-col">
                      <span className="inline-flex items-center gap-1">
                        <Link to={`/staff/${s.id}`} className="font-medium hover:text-accent">
                          {s.name}
                        </Link>
                        <CopyName name={s.name} />
                      </span>
                      {s.nation && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <Flag nation={s.nation} />
                          {s.nation}
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-2 py-2 whitespace-nowrap">
                  {s.role ? (
                    <span
                      className={clsx(
                        'rounded-md px-1.5 py-0.5 text-xs font-semibold',
                        jobTone(s.role),
                      )}
                    >
                      {s.role}
                    </span>
                  ) : (
                    '–'
                  )}
                </td>
                {showTeam && (
                  <td className="px-2 py-2 whitespace-nowrap text-muted">{teamLabel(s)}</td>
                )}
                <td className="px-2 py-2 text-right tabular-nums">{s.age ?? '–'}</td>
                <td className="px-2 py-2 whitespace-nowrap text-muted">{s.personality ?? '–'}</td>
                {ALL_ATTRS.map((c) => {
                  const v = s.attributes[c]
                  return (
                    <td
                      key={c}
                      title={v ? `${c}: ${wordOf(v)}` : c}
                      className={clsx(
                        'px-2 py-2 text-center font-semibold tabular-nums',
                        ratingColor(v, staffScale),
                      )}
                    >
                      {v ? (valueOf(v) ?? wordOf(v)) : <span className="text-muted/40">–</span>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Two letters for a name's avatar: "Test Scout A" → "TA". */
function initials(name: string) {
  const w = name.split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

/** A colour per kind of job, for the avatar and the job pill. */
function jobTone(role: string | null | undefined) {
  const r = (role ?? '').toLowerCase()
  if (r.includes('scout') || r.includes('recruit')) return 'bg-cyan-400/15 text-cyan-300'
  if (r.includes('goalkeeping')) return 'bg-amber-400/15 text-amber-300'
  if (r.includes('coach')) return 'bg-rose-400/15 text-rose-300'
  if (r.includes('physio') || r.includes('doctor') || r.includes('scien'))
    return 'bg-red-400/15 text-red-300'
  if (r.includes('analyst')) return 'bg-violet-400/15 text-violet-300'
  if (r.includes('manager') || r.includes('director') || r.includes('chairman'))
    return 'bg-indigo-400/15 text-indigo-300'
  return 'bg-slate-400/15 text-slate-300'
}
