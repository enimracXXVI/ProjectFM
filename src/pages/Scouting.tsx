import { TextInput } from '../components/TextInput'
import { clsx } from 'clsx'
import { ChevronRight, Crown, Globe } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorText } from '../components/form'
import { Card, PageHeader, Placeholder } from '../components/ui'
import { useStaff } from '../data/hooks'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { headedRegions, isScout, useSaveScouting } from '../lib/scouting'

export function Scouting() {
  const career = useCurrentCareer()
  const { regions } = useConfig()
  const { data: staff, isPending } = useStaff(career.id)
  const save = useSaveScouting(career)
  const net = career.scouting ?? {}
  const season = career.current_season ?? 'current'
  const limit = net.limits?.[season]

  const scouts = (staff ?? []).filter(isScout)
  const byId = new Map((staff ?? []).map((s) => [s.id, s]))
  const unassigned = scouts.filter(
    (s) => !net.scouts?.[s.id] && headedRegions(net, s.id).length === 0,
  )
  const over = limit != null && scouts.length > limit

  const setLimit = (value: string) => {
    const n = value === '' ? undefined : Math.max(0, Number(value) || 0)
    const limits = { ...net.limits }
    if (n === undefined) delete limits[season]
    else limits[season] = n
    save.mutate({ ...net, limits })
  }

  return (
    <>
      <PageHeader
        title="Scouting network"
        actions={
          <Link
            to="/world"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-2"
          >
            <Globe className="size-4 text-accent" aria-hidden />
            World search
          </Link>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Scouts allowed by the board</span>
            <TextInput
              type="number"
              min={0}
              inputMode="numeric"
              defaultValue={limit ?? ''}
              key={`${season}-${limit}`}
              onBlur={(e) => e.target.value !== String(limit ?? '') && setLimit(e.target.value)}
              className="min-h-11 w-28 rounded-lg border border-border bg-surface-2 px-3 text-base"
            />
          </label>
          <div className="min-w-48 flex-1">
            <p className="text-sm">
              <span className={clsx('text-2xl font-semibold tabular-nums', over && 'text-red-400')}>
                {scouts.length}
              </span>
              <span className="text-muted"> / {limit ?? '–'} scouts employed</span>
            </p>
            {limit != null && limit > 0 && (
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className={clsx('h-full rounded-full', over ? 'bg-red-500' : 'bg-accent')}
                  style={{ width: `${Math.min(100, (scouts.length / limit) * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
        <ErrorText error={save.error} />
      </Card>

      {!isPending && scouts.length === 0 && (
        <Placeholder>
          No scouts yet.{' '}
          <Link to="/staff/new" className="text-accent underline">
            Add a scout
          </Link>{' '}
          to start building the network.
        </Placeholder>
      )}

      {unassigned.length > 0 && (
        <Card className="mb-5 border-amber-500/40">
          <p className="text-sm font-semibold">Not assigned ({unassigned.length})</p>
          <p className="mt-1 text-sm text-muted">{unassigned.map((s) => s.name).join(', ')}</p>
        </Card>
      )}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {/* Regions with a head or a scout first, then the rest, each in the usual order */}
        {[...regions]
          .map((r, i) => ({
            r,
            i,
            staffed:
              !!net.heads?.[r.id] || Object.values(net.scouts ?? {}).some((a) => a.region === r.id),
          }))
          .sort((a, b) => Number(b.staffed) - Number(a.staffed) || a.i - b.i)
          .map(({ r }) => {
            const head = byId.get(net.heads?.[r.id] ?? '')
            const regionScouts = Object.entries(net.scouts ?? {}).filter(
              ([, a]) => a.region === r.id,
            )
            const covered = new Set(regionScouts.flatMap(([, a]) => a.countries))
            return (
              <li key={r.id}>
                <Link
                  to={`/scouting/${r.id}`}
                  className={clsx(
                    'group relative flex h-full flex-col overflow-hidden card p-4 transition-colors hover:border-accent/40',
                    !head && !regionScouts.length && 'opacity-75 hover:opacity-100',
                  )}
                >
                  {(head || regionScouts.length > 0) && (
                    <span
                      className="pointer-events-none absolute -top-12 -right-12 size-36 rounded-full bg-accent/10 blur-3xl"
                      aria-hidden
                    />
                  )}
                  <div className="relative flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-bold">{r.name}</p>
                      <p
                        className={clsx(
                          'mt-1 flex items-center gap-1 text-sm',
                          head ? 'text-text' : 'text-amber-400',
                        )}
                      >
                        <Crown className="size-3.5 shrink-0" aria-hidden />
                        {head ? head.name : 'No head of region'}
                      </p>
                    </div>
                    <span className="text-right">
                      <span className="block text-2xl leading-none font-black tabular-nums">
                        {regionScouts.length}
                      </span>
                      <span className="text-[11px] text-muted">
                        scout{regionScouts.length === 1 ? '' : 's'}
                      </span>
                    </span>
                    <ChevronRight
                      className="mt-1 size-4 text-muted transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </div>
                  {/* Countries covered by the region's scouts */}
                  <div className="relative mt-auto pt-3">
                    <div className="flex justify-between text-xs text-muted tabular-nums">
                      <span>Countries covered</span>
                      <span>
                        {covered.size} / {r.countries.length}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{
                          width: `${(covered.size / Math.max(1, r.countries.length)) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
      </ul>
    </>
  )
}
