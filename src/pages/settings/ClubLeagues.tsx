import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { SettingsSection } from '../../components/SettingsSection'
import { SettingsShell } from '../../components/SettingsShell'
import { saveConfig } from '../../data/config'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { leagueName } from '../../world/leagues'
import { useRawWorld } from '../../world/hooks'

const field = 'min-h-11 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
const SHOWN = 100

/**
 * Leagues for clubs the save gives none (a league whose new season's table and fixtures FM
 * has not made yet, as on 1 July). Leagues the save has no entry for at all can be added by
 * name; they are kept with the competitions (Settings > FM names and words).
 */
export function ClubLeaguesSettings() {
  const config = useConfig()
  const career = useCurrentCareer()
  const qc = useQueryClient()
  const { data, isPending } = useRawWorld(career.id)
  const stored = { clubs: config.clubLeagues, comps: config.competitions }
  const [form, setForm] = useState(stored)
  const [prev, setPrev] = useState(JSON.stringify(stored))
  if (prev !== JSON.stringify(stored)) {
    setPrev(JSON.stringify(stored))
    setForm(stored)
  }
  const [q, setQ] = useState('')
  const [newName, setNewName] = useState('')

  // Clubs with first-team players and no league in the save, strongest first
  const clubs = useMemo(() => {
    const m = new Map<
      number,
      { id: number; name: string; rep: number; players: number; league: number | null }
    >()
    for (const r of data?.file.rows ?? []) {
      if (r[23] == null || (r[31] ?? 0) > 0) continue
      const c = m.get(r[23]) ?? {
        id: r[23],
        name: r[5] ?? '?',
        rep: r[27] ?? 0,
        players: 0,
        league: r[28] ?? null,
      }
      c.players++
      m.set(r[23], c)
    }
    return [...m.values()].sort((a, b) => b.rep - a.rep)
  }, [data])
  const leagues = useMemo(() => {
    const out = new Map<string, string>()
    for (const [id, l] of Object.entries(data?.file.leagues ?? {}))
      out.set(id, leagueName(id, l, form.comps))
    for (const [id, c] of Object.entries(form.comps))
      if (c.kind === 'league' && !out.has(id)) out.set(id, c.name)
    return [...out].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data, form.comps])

  const query = q.trim().toLowerCase()
  const missing = clubs.filter((c) => c.league === null)
  const shown = (query ? clubs.filter((c) => c.name.toLowerCase().includes(query)) : missing)
    .filter((c) => c.league === null || form.clubs[String(c.id)] !== undefined)
    .slice(0, SHOWN)

  const save = useMutation({
    mutationFn: async () => {
      await saveConfig('competitions', form.comps)
      await saveConfig('clubLeagues', form.clubs)
    },
    onSuccess: () => qc.invalidateQueries(),
  })
  const reset = useMutation({
    mutationFn: () => saveConfig('clubLeagues', {}),
    onSuccess: () => qc.invalidateQueries(),
  })
  const setClub = (id: number, league: string) => {
    const clubsNext = { ...form.clubs }
    if (league) clubsNext[String(id)] = Number(league)
    else delete clubsNext[String(id)]
    setForm({ ...form, clubs: clubsNext })
  }
  const addLeague = () => {
    const name = newName.trim()
    if (!name) return
    // Leagues added by hand get ids below zero, never an FM id
    const id = Math.min(0, ...Object.keys(form.comps).map(Number).filter(Number.isFinite)) - 1
    setForm({ ...form, comps: { ...form.comps, [String(id)]: { name, kind: 'league' } } })
    setNewName('')
  }

  return (
    <SettingsShell
      title="Club leagues"
      subtitle="Clubs the save gives no league (FM has not made the new season's table and fixtures yet, as on 1 July): pick their league here. Your choice only applies while the save gives none."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate()}
      onReset={() => reset.mutate()}
    >
      <SettingsSection
        id="club-leagues/new"
        title="A league the save does not have"
        className="mb-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="League name"
            placeholder="Name, e.g. France – Ligue 1"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className={`${field} w-full max-w-xs`}
          />
          <button
            type="button"
            onClick={addLeague}
            className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface-2"
          >
            Add league
          </button>
        </div>
      </SettingsSection>
      <SettingsSection id="club-leagues/clubs" title="Clubs">
        {isPending ? (
          <p className="text-sm text-muted">Opening the world database…</p>
        ) : (
          <div className="grid gap-2">
            <p className="text-sm text-muted">
              {missing.length.toLocaleString()} clubs have no league in the save
              {missing.length > SHOWN && !query
                ? `; the ${SHOWN} strongest are listed, type to find others`
                : ''}
              .
            </p>
            <input
              type="search"
              aria-label="Find a club"
              placeholder="Find a club"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={`${field} w-full max-w-xs`}
            />
            <ul className="grid gap-1">
              {shown.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {c.name}
                    <span className="text-muted"> · {c.players} players</span>
                  </span>
                  <select
                    aria-label={`League of ${c.name}`}
                    value={form.clubs[String(c.id)] ?? ''}
                    onChange={(e) => setClub(c.id, e.target.value)}
                    className={`${field} w-full max-w-xs`}
                  >
                    <option value="">No league</option>
                    {leagues.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SettingsSection>
    </SettingsShell>
  )
}
