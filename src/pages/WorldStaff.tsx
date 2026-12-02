import { SearchInput } from '../components/TextInput'
import { FilterChips, MenuToggle } from '../components/filters/FilterBar'
import { clsx } from 'clsx'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader, Placeholder } from '../components/ui'
import { STAFF_GROUPS, groupOf, JOB_TITLES, type StaffGroup } from '../data/staffJobs'
import { ATTRIBUTE_GROUPS, ratingColor, scaleWord } from '../data/staffInfo'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { eurWagePerYear } from '../lib/money'
import { useWorldStaff } from '../world/hooks'
import { worldStaffPeople, type WorldStaffPerson } from '../world/staff'
import { Tabs } from './competitionParts'

const input = 'min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-base md:text-sm'
const PAGE = 200
/** Every staff attribute, in Settings' order (Coaching, Scouting, Medical, Mental, Knowledge). */
const ALL_ATTRS = ATTRIBUTE_GROUPS.flatMap((g) => g.attributes)

type Status = 'all' | 'free' | 'employed'

/**
 * Every staff member in the save, to plan who to sign: filter by job, free agents, age and
 * name; sort by any attribute or by the average of the job's Key Attributes. Filters and sort
 * live in the URL, so going back keeps them.
 */
export function WorldStaff() {
  const career = useCurrentCareer()
  const { data, isPending, error } = useWorldStaff(career.id)
  const config = useConfig()
  const { staffScale, staffScaleMin, staffShort, staffGroups, staffKeyAttrs } = config
  const [params, setParams] = useSearchParams()
  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const group = (params.get('group') ?? 'all') as StaffGroup | 'all'
  const job = params.get('job') ?? ''
  const status = (params.get('status') ?? 'all') as Status
  const mine = params.get('mine') === '1'
  const maxAge = Number(params.get('maxAge') ?? '') || null
  const q = params.get('q') ?? ''
  const [qInput, setQInput] = useState(q)
  const query = useDeferredValue(qInput.trim().toLowerCase())
  const [limit, setLimit] = useState(PAGE)

  const people = useMemo(
    () => (data ? worldStaffPeople(data, config.learned.jobs, config.personalityRules) : []),
    [data, config.learned.jobs, config.personalityRules],
  )
  // Key Attributes of the chosen job (editable in Settings): an average column to rank by
  const keys = job ? (staffKeyAttrs[job] ?? []) : []
  const defaultSort = keys.length ? 'key' : 'name'
  const sortCol = params.get('sort') ?? defaultSort
  const asc = params.get('dir')
    ? params.get('dir') === 'asc'
    : sortCol === 'name' || sortCol === 'job' || sortCol === 'club'
  const keyAvg = (p: WorldStaffPerson) => {
    const vals = keys.map((k) => p.attributes[k]).filter((v): v is number => typeof v === 'number')
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
  }

  const filtered = useMemo(() => {
    const list = people.filter(
      (p) =>
        (mine || !p.mine) &&
        (group === 'all' || groupOf(p.job, staffGroups) === group) &&
        // Free agents keep no job in the save: they show under every job, ranked by its Key Attributes
        (!job || p.job === job || (p.job === null && p.status !== 'employed')) &&
        (status === 'all' || (status === 'free' ? p.status === 'free' : p.status === 'employed')) &&
        (maxAge === null || (p.age !== null && p.age <= maxAge)) &&
        (!query ||
          p.name.toLowerCase().includes(query) ||
          (p.club ?? '').toLowerCase().includes(query)),
    )
    const value = (p: WorldStaffPerson): number | string | null => {
      if (sortCol === 'name') return p.name
      if (sortCol === 'job') return p.job
      if (sortCol === 'club') return p.club
      if (sortCol === 'age') return p.age
      if (sortCol === 'wage') return p.wage
      if (sortCol === 'personality') return p.personality
      if (sortCol === 'key') return keyAvg(p)
      return p.attributes[sortCol] ?? null
    }
    return list.sort((a, b) => {
      const x = value(a)
      const y = value(b)
      // Empty values always last
      if (x === null && y !== null) return 1
      if (y === null && x !== null) return -1
      if (x === null || y === null || x === y) return a.name.localeCompare(b.name)
      const c =
        typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return asc ? c : -c
    })
    // keyAvg depends on keys, which follow job
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, mine, group, job, status, maxAge, query, sortCol, asc, staffGroups])

  const onSort = (col: string) => {
    const firstAsc = col === 'name' || col === 'job' || col === 'club' || col === 'personality'
    const nextAsc = sortCol === col ? !asc : firstAsc
    setParam({ sort: col, dir: nextAsc ? 'asc' : 'desc' })
  }
  const head = (col: string, text: string, title: string, className?: string) => {
    const active = sortCol === col
    const Icon = asc ? ChevronUp : ChevronDown
    return (
      <th
        key={col}
        className={clsx('px-2 py-1', className)}
        aria-sort={active ? (asc ? 'ascending' : 'descending') : 'none'}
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
  // Key Attributes first when a job is chosen
  const cols = keys.length ? [...keys, ...ALL_ATTRS.filter((a) => !keys.includes(a))] : ALL_ATTRS
  const jobs = JOB_TITLES.map(([t]) => t).filter(
    (t) => group === 'all' || groupOf(t, staffGroups) === group,
  )

  return (
    <>
      <PageHeader
        title="World Staff"
        subtitle={
          data
            ? `${filtered.length.toLocaleString()} of ${people.length.toLocaleString()} people · in-game ${data.gameDate ?? '?'}`
            : isPending
              ? 'Loading…'
              : undefined
        }
        actions={
          <Link
            to="/staff"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline"
          >
            Your staff
          </Link>
        }
      />
      {error && <Placeholder>{error.message}</Placeholder>}
      {!isPending && !error && !data && (
        <Placeholder>
          No World Staff yet. Import your save (Import page) with this version of the app: every
          staff member in the save comes in.
        </Placeholder>
      )}
      {data && (
        <>
          <Tabs
            value={group}
            onChange={(v) => setParam({ group: v === 'all' ? null : v, job: null })}
            options={[
              ['all', 'All jobs'],
              ...STAFF_GROUPS.map(
                ([g, label]) => [g, label.replace(/ Staff$/, '')] as [StaffGroup, string],
              ),
            ]}
          />
          <section className="mb-3 grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                placeholder="Search name or club, then Enter"
                aria-label="Search name or club"
                value={qInput}
                onSearch={(v) => (setQInput(v), setLimit(PAGE), setParam({ q: v.trim() || null }))}
                className="min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-base sm:w-64 md:text-sm"
              />
            </div>
            <FilterChips
              filters={[
                {
                  id: 'job',
                  label: 'Job',
                  active: !!job,
                  summary: job,
                  clear: () => setParam({ job: null, sort: null, dir: null }),
                  editor: (
                    <select
                      aria-label="Job"
                      value={job}
                      onChange={(e) => (
                        setParam({ job: e.target.value || null, sort: null, dir: null }),
                        setLimit(PAGE)
                      )}
                      className={input}
                    >
                      <option value="">Every job</option>
                      {jobs.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  ),
                },
                {
                  id: 'status',
                  label: 'Contract',
                  active: status !== 'all',
                  summary: status === 'free' ? 'free agents' : 'employed',
                  clear: () => setParam({ status: null }),
                  editor: (
                    <select
                      aria-label="Contract"
                      value={status}
                      onChange={(e) =>
                        setParam({ status: e.target.value === 'all' ? null : e.target.value })
                      }
                      className={input}
                    >
                      <option value="all">Employed and free</option>
                      <option value="free">Free agents only</option>
                      <option value="employed">Employed only</option>
                    </select>
                  ),
                },
                {
                  id: 'age',
                  label: 'Age',
                  active: maxAge !== null,
                  summary: `up to ${maxAge}`,
                  clear: () => setParam({ maxAge: null }),
                  editor: (
                    <SearchInput
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="max"
                      aria-label="Maximum age"
                      value={maxAge !== null ? String(maxAge) : ''}
                      onSearch={(v) => setParam({ maxAge: v.trim() || null })}
                      className="min-h-10 w-20 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm"
                    />
                  ),
                },
                {
                  id: 'mine',
                  label: 'Your staff',
                  active: mine,
                  summary: 'included',
                  clear: () => setParam({ mine: null }),
                  editor: (
                    <MenuToggle checked={mine} onChange={(v) => setParam({ mine: v ? '1' : null })}>
                      Include your own staff
                    </MenuToggle>
                  ),
                },
              ]}
            />
          </section>
          {keys.length > 0 && (
            <p className="mb-2 text-sm text-muted">
              Key Attributes of a {job}: {keys.join(', ')}. KEY is their average (editable in
              Settings › Staff attributes). Free agents have no job in the save, so they show under
              every job.
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs text-muted">
                <tr>
                  {head('name', 'Name', 'Name', 'sticky left-0 z-[1] bg-surface-2 pl-3')}
                  {head('job', 'Job', 'Job')}
                  {head('club', 'Club', 'Club')}
                  {head('age', 'Age', 'Age', 'text-right')}
                  {keys.length > 0 &&
                    head('key', 'Key', 'Average of the Key Attributes', 'text-center')}
                  {head('personality', 'Personality', 'Personality')}
                  {head('wage', 'Wage', 'Wage (yearly)', 'text-right')}
                  {cols.map((c) =>
                    head(
                      c,
                      staffShort[c] ?? c,
                      c,
                      clsx('text-center', keys.includes(c) && 'text-accent'),
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="bg-surface">
                {filtered.slice(0, limit).map((p) => {
                  const avg = keyAvg(p)
                  return (
                    <tr key={p.id} className="border-t border-border">
                      <td className="sticky left-0 z-[1] bg-surface px-3 py-2 whitespace-nowrap">
                        <span className="font-medium">{p.name}</span>
                        <span className="ml-1 hidden text-xs text-muted sm:inline">{p.nation}</span>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-accent">
                        {p.job ?? (p.jobCode != null ? `Job ${p.jobCode}` : '–')}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {p.status === 'free' ? (
                          <span className="font-semibold text-emerald-400">Free agent</span>
                        ) : (
                          <span className={p.mine ? 'text-accent' : ''}>{p.club ?? '–'}</span>
                        )}
                        {p.contractEnd && p.status !== 'free' && (
                          <span className="ml-1 text-xs text-muted">to {p.contractEnd}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{p.age ?? '–'}</td>
                      {keys.length > 0 && (
                        <td
                          className={clsx(
                            'px-2 py-2 text-center font-semibold tabular-nums',
                            avg === null
                              ? 'text-muted'
                              : ratingColor(
                                  scaleWord(Math.round(avg), staffScale, staffScaleMin),
                                  staffScale,
                                ),
                          )}
                        >
                          {avg === null ? '–' : avg.toFixed(1)}
                        </td>
                      )}
                      <td className="px-2 py-2 whitespace-nowrap text-muted">
                        {p.personality ?? '–'}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap text-muted tabular-nums">
                        {p.wage ? eurWagePerYear(p.wage) : '–'}
                      </td>
                      {cols.map((c) => {
                        const v = p.attributes[c]
                        const word =
                          typeof v === 'number'
                            ? scaleWord(v, staffScale, staffScaleMin)
                            : undefined
                        return (
                          <td
                            key={c}
                            title={word ? `${c}: ${word}` : c}
                            className={clsx(
                              'px-2 py-2 text-center font-semibold tabular-nums',
                              ratingColor(word, staffScale),
                            )}
                          >
                            {v ?? '–'}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > limit && (
            <button
              type="button"
              onClick={() => setLimit(limit + PAGE)}
              className="mt-3 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:border-accent"
            >
              Show {Math.min(PAGE, filtered.length - limit)} more
            </button>
          )}
        </>
      )}
    </>
  )
}
