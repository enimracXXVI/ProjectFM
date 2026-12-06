import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PickList } from '../../components/PickList'
import { SettingsSection } from '../../components/SettingsSection'
import { SettingsShell } from '../../components/SettingsShell'
import { TextInput } from '../../components/TextInput'
import { Segmented } from '../../components/filters/FilterBar'
import { seasonText } from '../../data/seasons'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import { SOURCE_NAMES, topLeagueIds, type BenchmarkSettings } from '../../world/benchmarks'
import { useBenchmarks, useStatsSeasons, useTopLeagues, useWorld } from '../../world/hooks'
import { leagueName } from '../../world/leagues'
import { METRICS, formatMetric } from '../../world/stats'
import { saveTopLeagues } from '../../world/storage'
import { WORLD_POSITIONS } from '../../world/world'

const input =
  'min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
const small =
  'min-h-9 w-20 rounded-lg border border-border bg-surface-2 px-2 text-right text-base tabular-nums md:text-sm'
const label = (key: string) => METRICS.find((m) => m.key === key)?.label ?? key

/**
 * Benchmarks: where the average and elite lines come from (the guide's numbers or your own
 * world), how your world's are worked out, the guide's numbers, and each season's top leagues.
 */
export function BenchmarksSettings() {
  const config = useConfig()
  const career = useCurrentCareer()
  const { save, reset } = useSaveConfig('benchmarks')
  const stored = JSON.stringify(config.benchmarks)
  const [form, setForm] = useState<BenchmarkSettings>(config.benchmarks)
  const [prev, setPrev] = useState(stored)
  const [version, setVersion] = useState(0)
  if (prev !== stored) {
    setPrev(stored)
    setForm(config.benchmarks)
    setVersion(version + 1)
  }
  const [groupId, setGroupId] = useState(config.benchmarks.groups[0]?.id ?? '')
  const group = form.groups.find((g) => g.id === groupId) ?? form.groups[0]
  const { world, loading } = useBenchmarks(career.id)
  const valid = form.topLeagues >= 1 && form.rating >= 1 && form.rating <= 20

  const num = (v: string, fallback: number) => {
    const n = Number(v.replace(',', '.'))
    return v.trim() !== '' && Number.isFinite(n) ? n : fallback
  }
  const setPdf = (g: string, key: string, at: 0 | 1, value: number) => {
    const row = form.pdf[g]?.[key] ?? [0, 0]
    const next: [number, number] = at === 0 ? [value, row[1]] : [row[0], value]
    setForm({ ...form, pdf: { ...form.pdf, [g]: { ...form.pdf[g], [key]: next } } })
  }

  return (
    <SettingsShell
      title="Benchmarks"
      subtitle="What average (50th percentile) and elite (80th percentile) look like for each figure, by position group. The pizzas draw both lines, show how far a value is beyond its line, and World can list only the players reaching a profile's targets (Settings › Stat profiles)."
      dirty={valid && JSON.stringify(form) !== stored}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => valid && save.mutate(form)}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="benchmarks/source" title="Lines from" className="mb-4">
        <div className="grid gap-2 text-sm">
          <Segmented
            label="Lines from"
            value={form.source}
            onChange={(source) => setForm({ ...form, source })}
            options={[
              ['pdf', SOURCE_NAMES.pdf],
              ['world', SOURCE_NAMES.world],
            ]}
          />
          <p className="text-muted">
            {form.source === 'pdf'
              ? 'MustermannFM’s “What good looks like in FM27” (1 December 2026): fixed numbers from players with 1,000+ minutes in top-reputation leagues. Edit them below if a new version comes out.'
              : 'Worked out from your save: every stored season, the regulars of that season’s top leagues, by position group. More seasons make them steadier.'}
          </p>
          {form.scope === 'level' && (
            <p className="text-amber-300">
              World › Compare with is set to your league&apos;s level: the lines are worked out from
              your save, from the leagues closest to yours.
            </p>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        id="benchmarks/world"
        title="ProjectFM: how it is worked out"
        className="mb-4"
      >
        <p className="mb-3 text-sm text-muted">
          From the regulars of each season&apos;s top leagues (who counts as a regular: Settings ›
          Comparing players).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">
              How many leagues: the strongest, or with World › Compare with › Your league&apos;s
              level, the closest to yours
            </span>
            <TextInput
              key={`t${version}`}
              inputMode="numeric"
              defaultValue={String(form.topLeagues)}
              onBlur={(e) =>
                setForm({ ...form, topLeagues: Math.round(num(e.target.value, form.topLeagues)) })
              }
              className={input}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Position rating to be in a group (1–20)</span>
            <TextInput
              key={`r${version}`}
              inputMode="numeric"
              defaultValue={String(form.rating)}
              onBlur={(e) =>
                setForm({ ...form, rating: Math.round(num(e.target.value, form.rating)) })
              }
              className={input}
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">
          A player counts in a season when his league games in that season&apos;s top leagues add up
          to the minutes (a move between two top leagues adds up; minutes elsewhere do not count).
          He counts in every group where he is rated this much in a position. The number of top
          leagues applies to seasons stored from now on; each season keeps the leagues it was given
          (below).
        </p>
        {form.source === 'world' && (
          <p className="mt-2 text-xs text-muted">
            {loading
              ? 'Working out your world’s lines…'
              : world
                ? `Seasons used: ${world.seasons.map(seasonText).join(', ') || 'none'}.${world.skipped.length ? ` Left out: ${world.skipped.map((s) => `${seasonText(s.season)} (${s.why})`).join('; ')}.` : ''}`
                : ''}
          </p>
        )}
      </SettingsSection>

      <SeasonLeagues count={form.topLeagues} />

      <SettingsSection id="benchmarks/groups" title="Position groups" className="mb-4">
        <ul className="grid gap-2">
          {form.groups.map((g, i) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2">
              <TextInput
                aria-label="Group name"
                value={g.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    groups: form.groups.map((x, j) =>
                      j === i ? { ...x, name: e.target.value } : x,
                    ),
                  })
                }
                className={`${input} sm:max-w-56`}
              />
              <TextInput
                aria-label={`Positions of ${g.name}`}
                title={`Position codes, separated by commas: ${WORLD_POSITIONS.join(', ')}`}
                value={g.positions.join(', ')}
                onChange={(e) =>
                  setForm({
                    ...form,
                    groups: form.groups.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            positions: e.target.value
                              .split(',')
                              .map((p) => p.trim().toUpperCase())
                              .filter(Boolean),
                          }
                        : x,
                    ),
                  })
                }
                className={`${input} sm:max-w-xs`}
              />
              {world && (
                <span className="text-xs text-muted tabular-nums">
                  {(world.samples[g.id] ?? 0).toLocaleString()} player-seasons
                </span>
              )}
              <button
                type="button"
                aria-label={`Delete ${g.name}`}
                onClick={() => setForm({ ...form, groups: form.groups.filter((_, j) => j !== i) })}
                className="ml-auto grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-red-400"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() =>
            setForm({
              ...form,
              groups: [
                ...form.groups,
                { id: `own-${Date.now()}`, name: 'New group', positions: [] },
              ],
            })
          }
          className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent"
        >
          <Plus className="size-4" aria-hidden /> Add a group
        </button>
        <p className="mt-2 text-xs text-muted">
          Codes: {WORLD_POSITIONS.join(', ')}. A stat profile is measured against the group most of
          its positions are in, unless one is picked in Settings › Stat profiles.
        </p>
      </SettingsSection>

      {group && (
        <SettingsSection id="benchmarks/lines" title="Lines by group">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {form.groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupId(g.id)}
                className={clsx(
                  'min-h-9 rounded-full border px-3 text-sm',
                  g.id === group.id
                    ? 'border-accent bg-accent/15 text-text'
                    : 'border-border text-muted hover:text-text',
                )}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-[11px] tracking-wide text-muted uppercase">
                  <th className="pb-1.5 text-left font-semibold">Figure</th>
                  <th className="pb-1.5 text-right font-semibold" colSpan={2}>
                    Mustermann: average · elite
                  </th>
                  <th className="pb-1.5 pl-3 text-right font-semibold" colSpan={2}>
                    ProjectFM: average · elite
                  </th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {Object.entries(form.pdf[group.id] ?? {}).map(([key, [avg, elite]]) => {
                  const low = elite < avg
                  const w = world?.lines[group.id]?.[key]
                  return (
                    <tr key={key} className="border-t border-border/40">
                      <td className="py-1 pr-2 text-muted">
                        {label(key)}
                        {low && (
                          <span className="ml-1 text-xs text-amber-400">(lower is better)</span>
                        )}
                      </td>
                      <td className="py-1 text-right">
                        <input
                          key={`${group.id}${key}a${version}`}
                          aria-label={`${label(key)} average`}
                          inputMode="decimal"
                          defaultValue={String(avg)}
                          onBlur={(e) => setPdf(group.id, key, 0, num(e.target.value, avg))}
                          className={small}
                        />
                      </td>
                      <td className="py-1 pl-1 text-right">
                        <input
                          key={`${group.id}${key}e${version}`}
                          aria-label={`${label(key)} elite`}
                          inputMode="decimal"
                          defaultValue={String(elite)}
                          onBlur={(e) => setPdf(group.id, key, 1, num(e.target.value, elite))}
                          className={small}
                        />
                      </td>
                      <td className="py-1 pl-3 text-right text-muted">
                        {w ? formatMetric(key, w.p50) : '–'}
                      </td>
                      <td className="py-1 pl-2 text-right text-muted">
                        {w ? formatMetric(key, low ? w.p20 : w.p80) : '–'}
                      </td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${label(key)}`}
                          onClick={() => {
                            const rest = { ...form.pdf[group.id] }
                            delete rest[key]
                            setForm({ ...form, pdf: { ...form.pdf, [group.id]: rest } })
                          }}
                          className="grid size-8 place-items-center rounded-full text-muted hover:text-red-400"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 w-64">
            <PickList
              value=""
              placeholder="Add a figure to the guide's"
              onChange={(key) =>
                key &&
                !form.pdf[group.id]?.[key] &&
                setForm({
                  ...form,
                  pdf: { ...form.pdf, [group.id]: { ...form.pdf[group.id], [key]: [0, 0] } },
                })
              }
              options={METRICS.map((x) => ({ value: x.key, label: x.label, group: x.group }))}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            Where the elite value is lower than the average one, lower is better (goals conceded,
            possession lost…). ProjectFM&apos;s elite for those is the 20th percentile.
            {world
              ? ''
              : ' The ProjectFM columns fill in once its lines are worked out (pick ProjectFM above, or open this page after an import).'}
          </p>
        </SettingsSection>
      )}
    </SettingsShell>
  )
}

/** Each stored season's top leagues: set at import from the levels of the day, editable here. */
function SeasonLeagues({ count }: { count: number }) {
  const career = useCurrentCareer()
  const { competitions } = useConfig()
  const qc = useQueryClient()
  const { data: seasons } = useStatsSeasons(career.id)
  const { data: tops } = useTopLeagues(career.id)
  const { data: world } = useWorld(career.id)
  const leagues = world?.file.leagues
  const options = useMemo(
    () =>
      Object.entries(leagues ?? {})
        .filter(([, l]) => !l.notInSave)
        .sort(([, a], [, b]) => (b.level ?? 0) - (a.level ?? 0))
        .map(([id, l]) => ({
          value: id,
          label: `${leagueName(id, l, competitions)}${l.level != null ? ` (${l.level})` : ''}`,
        })),
    [leagues, competitions],
  )
  const store = useMutation({
    mutationFn: (next: Record<string, number[]>) => saveTopLeagues(career.id, next),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topLeagues', career.id] }),
  })
  const set = (season: number, ids: number[]) =>
    store.mutate({ ...(tops ?? {}), [String(season)]: ids })
  const name = (id: number) => leagueName(id, leagues?.[String(id)], competitions)
  return (
    <SettingsSection
      id="benchmarks/seasons"
      title="Top leagues by season"
      hint="Set when a season is first stored (the strongest leagues by level that day) and kept after. Changes here are saved at once."
      className="mb-4"
    >
      {!seasons?.length ? (
        <p className="text-sm text-muted">No seasons stored yet: import a save.</p>
      ) : (
        <ul className="grid gap-3">
          {seasons.map((season) => {
            const ids = tops?.[String(season)] ?? []
            return (
              <li key={season} className="grid gap-1.5">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{seasonText(season)}</span>
                  <span className="text-muted">{ids.length} leagues</span>
                  <button
                    type="button"
                    disabled={!leagues || store.isPending}
                    onClick={() => set(season, topLeagueIds(leagues, count))}
                    className="ml-auto min-h-9 rounded-lg border border-border px-3 text-sm hover:bg-surface-2 disabled:opacity-50"
                  >
                    Set to today&apos;s top {count}
                  </button>
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {ids.map((id) => (
                    <li
                      key={id}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border pr-1 pl-3 text-sm"
                    >
                      {name(id)}
                      <button
                        type="button"
                        aria-label={`Remove ${name(id)}`}
                        onClick={() =>
                          set(
                            season,
                            ids.filter((x) => x !== id),
                          )
                        }
                        className="grid size-7 place-items-center rounded-full text-muted hover:text-red-400"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                  <li className="w-64">
                    <PickList
                      value=""
                      placeholder="Add a league"
                      onChange={(v) =>
                        v && !ids.includes(Number(v)) && set(season, [...ids, Number(v)])
                      }
                      options={options}
                    />
                  </li>
                </ul>
              </li>
            )
          })}
        </ul>
      )}
      {store.error && <p className="mt-2 text-sm text-red-400">{store.error.message}</p>}
    </SettingsSection>
  )
}
