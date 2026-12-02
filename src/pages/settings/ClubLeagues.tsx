import { SearchInput, TextInput } from '../../components/TextInput'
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

  // Clubs with first-team players and no league in the save, strongest first
  const clubs = useMemo(() => {
    const m = new Map<
      number,
      { id: number; name: string; rep: number; players: number; league: number | null }
    >()
    for (const r of data?.file.rows ?? []) {
      // First teams only, and no women's clubs (their leagues are not in the save's tables)
      if (r[23] == null || (r[31] ?? 0) > 0 || r[30] === 1) continue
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
    // One entry per name (the save can give one league two ids)
    const seen = new Set<string>()
    return [...out]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .filter(([, name]) => !seen.has(name) && (seen.add(name), true))
  }, [data, form.comps])

  // Duplicates: leagues you added by hand, and named leagues whose names look alike
  const words = (name: string) =>
    name
      .replace(/^[^–-]+\s[–-]\s/, '')
      .toLowerCase()
      .replace(/[^a-z0-9à-ÿ]+/g, ' ')
      .trim()
      .split(/\s+/)
      .sort()
      .join(' ')
  const handMade = Object.entries(form.comps)
    .filter(([id]) => Number(id) < 0)
    .map(([id, c]) => {
      const clubs = Object.values(form.clubs).filter((l) => String(l) === id).length
      const same = Object.entries(data?.file.leagues ?? {}).find(
        ([lid, l]) => words(form.comps[lid]?.name || l.name || '') === words(c.name),
      )
      return {
        id,
        name: c.name,
        clubs,
        same: same ? leagueName(same[0], same[1], form.comps) : null,
      }
    })
  const alike = useMemo(() => {
    const byWords = new Map<string, { id: string; label: string; clubs: number }[]>()
    for (const [id, l] of Object.entries(data?.file.leagues ?? {})) {
      const name = form.comps[id]?.name || l.name
      if (!name) continue
      const key = `${l.nation ?? ''}|${words(name)}`
      byWords.set(key, [
        ...(byWords.get(key) ?? []),
        { id, label: leagueName(id, l, form.comps), clubs: l.clubs },
      ])
    }
    return [...byWords.values()].filter((g) => g.length > 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, form.comps])
  const removeHandMade = (id: string) => {
    const comps = { ...form.comps }
    delete comps[id]
    const clubs = Object.fromEntries(Object.entries(form.clubs).filter(([, l]) => String(l) !== id))
    setForm({ ...form, comps, clubs })
  }

  // Leagues the save gives no name: their nation and strongest clubs, to name them once
  const unnamed = useMemo(() => {
    const top = new Map<string, string[]>()
    for (const c of clubs) {
      if (c.league === null) continue
      const list = top.get(String(c.league)) ?? []
      if (list.length < 4) list.push(c.name)
      top.set(String(c.league), list)
    }
    return Object.entries(data?.file.leagues ?? {})
      .filter(([id, l]) => !l.name && !config.competitions[id]?.name)
      .map(([id, l]) => ({ id, info: l, clubs: top.get(id) ?? [] }))
      .sort((a, b) => (b.info.rep ?? 0) - (a.info.rep ?? 0))
  }, [data, clubs, config.competitions])
  const nameLeague = (id: string, name: string) =>
    setForm({ ...form, comps: { ...form.comps, [id]: { name, kind: 'league' } } })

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

  return (
    <SettingsShell
      title="Leagues"
      subtitle="The app places every club in its league by itself. Name each league the save gives no name once; a club it could not place can still be given a league by hand."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate()}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="club-leagues/duplicates" title="Same league twice?" className="mb-4">
        <div className="grid gap-3 text-sm">
          {handMade.length === 0 && alike.length === 0 ? (
            <p className="text-muted">
              No duplicates: no leagues added by hand, and no two leagues of one nation with the
              same name.
            </p>
          ) : null}
          {handMade.length > 0 && (
            <div className="grid gap-1">
              <p className="text-muted">
                Leagues you added by hand (from the old settings). The app now places every club by
                itself, so these are not needed: remove them, then Save.
              </p>
              <ul className="grid gap-1">
                {handMade.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{h.name}</span>
                    <span className="text-muted">
                      {h.clubs} club{h.clubs === 1 ? '' : 's'} put in it
                      {h.same ? ` · already merged with ${h.same}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeHandMade(h.id)}
                      className="min-h-9 rounded-lg border border-border px-3 text-sm hover:text-red-400"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {alike.length > 0 && (
            <div className="grid gap-1">
              <p className="text-muted">
                Leagues of one nation with the same name (the app shows each as one league):
              </p>
              <ul className="grid gap-1">
                {alike.map((g) => (
                  <li key={g.map((x) => x.id).join('|')} className="text-muted">
                    {g.map((x) => `${x.label} (${x.clubs} clubs, #${x.id})`).join(' = ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </SettingsSection>
      <SettingsSection id="club-leagues/names" title="Leagues to name" className="mb-4">
        <p className="mb-2 text-sm text-muted">
          The app puts clubs in their league by itself: from the league tables, the season&apos;s
          fixtures, or (when FM has made neither yet) the league their players played in last
          season. Leagues the save gives no name are listed here with their strongest clubs: name
          each once.
        </p>
        {unnamed.length === 0 ? (
          <p className="text-sm text-muted">Every league has a name.</p>
        ) : (
          <ul className="grid gap-2">
            {unnamed.map((u) => (
              <li key={u.id} className="grid gap-1 text-sm">
                <span className="text-muted">
                  {leagueName(u.id, u.info, {})} · {u.info.clubs} clubs: {u.clubs.join(', ')}
                </span>
                <TextInput
                  aria-label={`Name of league ${u.id}`}
                  placeholder="League name, e.g. Ligue 1"
                  value={form.comps[u.id]?.name ?? ''}
                  onChange={(e) => nameLeague(u.id, e.target.value)}
                  className={`${field} w-full max-w-xs`}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
      <SettingsSection id="club-leagues/clubs" title="Clubs the app could not place (rare)">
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
            <SearchInput
              aria-label="Find a club"
              placeholder="Find a club"
              value={q}
              onSearch={setQ}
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
