import { TextInput } from '../../components/TextInput'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { SettingsSection } from '../../components/SettingsSection'
import { SettingsShell } from '../../components/SettingsShell'
import { DEFAULT_CONFIG, saveConfig } from '../../data/config'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { leagueName } from '../../world/leagues'
import { useRawWorld } from '../../world/hooks'

const field = 'min-h-11 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'

/** Words of a league name in any order, nation prefix and punctuation aside. */
const words = (name: string) =>
  name
    .replace(/^[^–-]+\s[–-]\s/, '')
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .sort()
    .join(' ')

/**
 * Leagues: the app places every club in its league by itself (from the save). Leagues the
 * save gives no name are named here once; leagues of one nation named alike are listed.
 */
export function ClubLeaguesSettings() {
  const config = useConfig()
  const career = useCurrentCareer()
  const qc = useQueryClient()
  const { data, isPending } = useRawWorld(career.id)
  const stored = config.competitions
  const [form, setForm] = useState(stored)
  const [prev, setPrev] = useState(JSON.stringify(stored))
  // Level: share of squad strength (the rest reputation), and how many best players count
  const storedLevel = config.leagueLevel
  const [share, setShare] = useState(String(storedLevel.strength))
  const [best, setBest] = useState(String(storedLevel.best))
  const [prevLevel, setPrevLevel] = useState(JSON.stringify(storedLevel))
  if (prev !== JSON.stringify(stored)) {
    setPrev(JSON.stringify(stored))
    setForm(stored)
  }
  if (prevLevel !== JSON.stringify(storedLevel)) {
    setPrevLevel(JSON.stringify(storedLevel))
    setShare(String(storedLevel.strength))
    setBest(String(storedLevel.best))
  }
  const level = { strength: Number(share), best: Number(best) }
  const levelValid =
    share.trim() !== '' &&
    best.trim() !== '' &&
    level.strength >= 0 &&
    level.strength <= 100 &&
    level.best >= 1 &&
    level.best <= 40
  const levelDirty =
    levelValid && (level.strength !== storedLevel.strength || level.best !== storedLevel.best)

  // Each league's strongest clubs (first teams, no women's clubs)
  const topClubs = useMemo(() => {
    const best = new Map<number, { name: string; rep: number; league: number }>()
    for (const r of data?.file.rows ?? []) {
      if (r[23] == null || r[28] == null || (r[31] ?? 0) > 0 || r[30] === 1) continue
      if (!best.has(r[23])) best.set(r[23], { name: r[5] ?? '?', rep: r[27] ?? 0, league: r[28] })
    }
    const top = new Map<string, string[]>()
    for (const c of [...best.values()].sort((a, b) => b.rep - a.rep)) {
      const list = top.get(String(c.league)) ?? []
      if (list.length < 4) list.push(c.name)
      top.set(String(c.league), list)
    }
    return top
  }, [data])

  // Leagues the save gives no name, strongest first
  const unnamed = useMemo(
    () =>
      Object.entries(data?.file.leagues ?? {})
        .filter(([id, l]) => !l.name && !config.competitions[id]?.name)
        .map(([id, l]) => ({ id, info: l, clubs: topClubs.get(id) ?? [] }))
        .sort((a, b) => (b.info.rep ?? 0) - (a.info.rep ?? 0)),
    [data, topClubs, config.competitions],
  )
  // Leagues of one nation whose names are alike (the app shows them as one league)
  const alike = useMemo(() => {
    const byWords = new Map<string, { id: string; label: string; clubs: number }[]>()
    for (const [id, l] of Object.entries(data?.file.leagues ?? {})) {
      const name = form[id]?.name || l.name
      if (!name) continue
      const key = `${l.nation ?? ''}|${words(name)}`
      byWords.set(key, [
        ...(byWords.get(key) ?? []),
        { id, label: leagueName(id, l, form), clubs: l.clubs },
      ])
    }
    return [...byWords.values()].filter((g) => g.length > 1)
  }, [data, form])

  const save = useMutation({
    mutationFn: async () => {
      await saveConfig('competitions', form)
      if (levelDirty) await saveConfig('leagueLevel', level)
    },
    onSuccess: () => qc.invalidateQueries(),
  })
  const reset = useMutation({
    mutationFn: async () => {
      await saveConfig('competitions', DEFAULT_CONFIG.competitions)
      await saveConfig('leagueLevel', DEFAULT_CONFIG.leagueLevel)
    },
    onSuccess: () => qc.invalidateQueries(),
  })
  const nameLeague = (id: string, name: string) =>
    setForm({ ...form, [id]: { name, kind: 'league' } })

  return (
    <SettingsShell
      title="Leagues"
      subtitle="The app places every club in its league by itself, from the save. Name each league the save gives no name once (Settings > FM names and words lists every name)."
      dirty={JSON.stringify(form) !== prev || levelDirty}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate()}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="club-leagues/level" title="Level" className="mb-4">
        <div className="grid gap-3 text-sm">
          <p className="text-muted">
            A league&apos;s level (0–100) is the average of its clubs&apos;. A club&apos;s is its
            squad strength (the average CA of its best first-team players, out of 100), mixed with
            its reputation as set here. Clubs the save gives no league show their own level (≈).
          </p>
          <label className="flex flex-wrap items-center gap-2">
            <TextInput
              inputMode="numeric"
              maxLength={3}
              aria-label="Squad strength share"
              value={share}
              onChange={(e) => setShare(e.target.value)}
              className={`${field} w-20`}
            />
            <span className="text-muted">
              % squad strength, {100 - (Number(share) || 0)}% reputation (100 = squad strength only)
            </span>
          </label>
          <label className="flex flex-wrap items-center gap-2">
            <TextInput
              inputMode="numeric"
              maxLength={2}
              aria-label="Best players counted"
              value={best}
              onChange={(e) => setBest(e.target.value)}
              className={`${field} w-20`}
            />
            <span className="text-muted">best first-team players count for squad strength</span>
          </label>
        </div>
      </SettingsSection>
      <SettingsSection id="club-leagues/names" title="Leagues to name" className="mb-4">
        {isPending ? (
          <p className="text-sm text-muted">Opening the world database…</p>
        ) : unnamed.length === 0 ? (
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
                  value={form[u.id]?.name ?? ''}
                  onChange={(e) => nameLeague(u.id, e.target.value)}
                  className={`${field} w-full max-w-xs`}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
      <SettingsSection id="club-leagues/duplicates" title="Same league twice?">
        {alike.length === 0 ? (
          <p className="text-sm text-muted">No two leagues of one nation have the same name.</p>
        ) : (
          <ul className="grid gap-1 text-sm text-muted">
            {alike.map((g) => (
              <li key={g.map((x) => x.id).join('|')}>
                {g.map((x) => `${x.label} (${x.clubs} clubs, #${x.id})`).join(' = ')}
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </SettingsShell>
  )
}
