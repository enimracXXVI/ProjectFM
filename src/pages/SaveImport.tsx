import { step } from '../lib/step'
import { caOfRows, latestGameDate, saveCaSeason } from '../world/caHistory'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, ErrorText } from '../components/form'
import { Card } from '../components/ui'
import type { CompetitionsFile } from '../competitions/types'
import { uploadCompetitions } from '../competitions/storage'
import { pastSeasonParts, splitBySeason } from '../competitions/split'
import {
  createCareer,
  importFmSave,
  importSaveTactics,
  isMissingTable,
  updateCareer,
} from '../data/api'
import type { Career } from '../data/db'
import { usePlayers, useStaff } from '../data/hooks'
import { saveSeasonOf, seasonText, seasonYear } from '../data/seasons'
import type { DumpSummary } from '../import/dump'
import { READER_VERSION, type SaveData } from '../import/save'
import { useCareer, useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { isTransient } from '../lib/transient'
import { saveConfig } from '../data/config'
import {
  loadTopLeagues,
  loadWorld,
  saveTopLeagues,
  uploadSeasonStats,
  readWorldBlob,
  saveLastImport,
  uploadWorld,
  uploadWorldStaff,
} from '../world/storage'
import { topLeagueIds } from '../world/benchmarks'
import { mergeSameLeagues, withLevels } from '../world/leagues'
import type { ReadSaveResult } from '../import/readSave'
import { storeHistory, storeOlderSeasonStats } from '../world/history'

const sameClub = (a: string, b: string) =>
  a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase())

/**
 * Imports an FM save in one step: squad, staff, competitions, tactics and the world database.
 * A save from another club than the career's offers a new career instead.
 */
export function SaveImport({
  data,
  summary,
  world,
  stats,
  statsPlayers,
  history,
  staffWorld,
  staffCount,
  reader,
  fileName,
  onDone,
  onBusy,
}: {
  data: SaveData
  summary: DumpSummary
  world: Blob
  /** Every player's season stats (gzipped), stored per season. */
  stats: Blob | null
  statsPlayers: number
  /** Archived seasons from the save's history, to fill past seasons' stats. */
  history?: ReadSaveResult['history']
  /** Every staff profile in the save (gzipped), for World Staff. */
  staffWorld: Blob | null
  staffCount: number
  /** The fmsave version that read the save (and why the newest was not used). */
  reader?: ReadSaveResult['reader']
  fileName: string
  onDone: () => void
  /** True while the save is being written into the app (the page shows the progress). */
  onBusy?: (busy: boolean) => void
}) {
  const career = useCurrentCareer()
  const { setCurrentId } = useCareer()
  const {
    seasonStartMonth,
    historyYear,
    competitions: leagueNames,
    leagueLevel,
    benchmarks,
  } = useConfig()
  const qc = useQueryClient()
  const [into, setInto] = useState<Career | null>(null)
  // In-game date of the last import, to tell an older save
  const latest = useQuery({
    queryKey: ['latestGameDate', career.id],
    queryFn: () => latestGameDate(career.id),
    retry: 1,
  })
  const olderSave = !!(data.gameDate && latest.data && data.gameDate < latest.data)

  const mutation = useMutation({
    // A Supabase hiccup (502, dropped connection) is tried again on its own, a few seconds
    // apart; saving again is the same as importing the same save twice
    retry: (count, e) => count < 3 && isTransient(e),
    retryDelay: (n) => 4000 * 2 ** n,
    mutationFn: async (target: Career) => {
      // Seconds each saving step took (shown with the reading's)
      const saving: Record<string, number> = {}
      const began = performance.now()
      let last = began
      const mark = (name: string) => {
        const now = performance.now()
        saving[name] = Math.round((now - last) / 100) / 10
        last = now
      }
      // A save older than the last import: only the matches of seasons before the last import's,
      // which FM drops from later saves; the squad and everything else stay as they are
      if (olderSave && target.id === career.id) {
        const parts = data.competitions
          ? pastSeasonParts({ version: 1, ...data.competitions }, latest.data, seasonStartMonth)
          : []
        for (const part of parts)
          await step('Uploading past matches', () => uploadCompetitions(target.id, part))
        // The save's own season, when finished since: its season stats too (they say which
        // league each player's games were in)
        const own = saveSeasonOf(data.competitions?.season, data.gameDate, seasonStartMonth)
        const current = saveSeasonOf(null, latest.data, seasonStartMonth)
        let seasonStats: { season: number; done: 'stored' | 'kept' } | null = null
        if (stats && own !== null && current !== null && own < current) {
          seasonStats = { season: own, done: await storeOlderSeasonStats(target.id, own, stats) }
          await qc.invalidateQueries({ queryKey: ['statsSeasons', target.id] })
          await qc.invalidateQueries({ queryKey: ['seasonStats', target.id] })
        }
        return { olderOnly: true as const, seasons: parts.map(seasonMatches), seasonStats }
      }
      // A career with nothing in it yet takes the save's club name
      if (!sameClub(target.club, data.club))
        target = await step('Saving the club name', () =>
          updateCareer(target.id, { club: data.club }),
        )
      const result = await importFmSave({ career: target, data, summary, fileName })
      mark('squad and staff')
      // The rest does not depend on each other: all at once (each step's own seconds)
      const timed = async <T,>(name: string, run: () => Promise<T>): Promise<T> => {
        const t = performance.now()
        try {
          return await step(name[0].toUpperCase() + name.slice(1), run)
        } finally {
          saving[name] = Math.round((performance.now() - t) / 100) / 10
        }
      }
      const season = saveSeasonOf(data.competitions?.season, data.gameDate, seasonStartMonth)
      const worldDone = timed('uploading World', () => uploadWorld(target.id, world))
      const staffDone = timed('uploading World Staff', async () => {
        if (staffWorld) {
          await uploadWorldStaff(target.id, staffWorld)
          await qc.invalidateQueries({ queryKey: ['worldStaff', target.id] })
        }
      })
      // This season's stats of every player, replacing the season's earlier copy. The season
      // follows the game date too: a save from the new season's first day must not replace
      // last season's stats with the new season's empty ones
      const statsDone = timed('uploading season stats', async () => {
        if (stats && season !== null) {
          await uploadSeasonStats(target.id, season, stats)
          await qc.invalidateQueries({ queryKey: ['statsSeasons', target.id] })
          await qc.invalidateQueries({ queryKey: ['seasonStats', target.id, season] })
        }
      })
      // Every player's CA for this season (CA swings): a bonus, never loses the import
      const caDone = timed('CA history', async () => {
        if (season !== null)
          try {
            const w = await readWorldBlob(world)
            await saveCaSeason(target.id, season, caOfRows(w.rows), data.gameDate ?? null)
            await qc.invalidateQueries({ queryKey: ['caHistory', target.id] })
          } catch {
            // Next import stores it
          }
      })
      const pastDone = timed('past seasons', async () => {
        const past = await storeHistory(
          target,
          season,
          history ?? null,
          historyYear,
          data.worldHistoryError,
          seasonYear(target.start_season) ?? seasonYear(target.current_season),
        )
        if (past.lines.some((l) => l.done === 'stored')) {
          await qc.invalidateQueries({ queryKey: ['statsSeasons', target.id] })
          await qc.invalidateQueries({ queryKey: ['seasonStats', target.id] })
        }
        // Each season stored gets its top leagues (by level today) the first time; they stay
        // with it after (benchmarks from your world, Settings > Benchmarks). Needs the World
        // just uploaded
        try {
          await worldDone
          const stored = [
            ...(stats && season !== null ? [season] : []),
            ...past.lines.flatMap((l) => (l.season !== null ? [l.season] : [])),
          ]
          const tops = await loadTopLeagues(target.id)
          const missing = stored.filter((y) => !tops[String(y)]?.length)
          if (missing.length) {
            const w = await loadWorld(target.id)
            const levels = w && withLevels(mergeSameLeagues(w.file, leagueNames), leagueLevel)
            const ids = topLeagueIds(levels?.leagues, benchmarks.topLeagues)
            if (ids.length) {
              for (const y of missing) tops[String(y)] = ids
              await saveTopLeagues(target.id, tops)
            }
          }
        } catch {
          // A bonus: never lose the import over it (Settings > Benchmarks can set them)
        }
        return past
      })
      const compsDone = timed('competitions and tactics', async () => {
        // League names follow their leagues to their real FM IDs (reader 43)
        const moves = Object.entries(data.leagueIdMoves ?? {})
        if (moves.length) {
          const comps = { ...leagueNames }
          let moved = 0
          for (const [from, to] of moves) {
            const named = comps[from]
            if (!named) continue
            if (!comps[String(to)]?.name) comps[String(to)] = named
            delete comps[from]
            moved++
          }
          if (moved) {
            await saveConfig('competitions', comps)
            await qc.invalidateQueries({ queryKey: ['settings'] })
          }
        }
        let competitions = 0
        if (data.competitions) {
          // Last season's fixtures and the new season's go to their own seasons
          for (const part of splitBySeason({ version: 1, ...data.competitions }))
            await uploadCompetitions(target.id, part)
          competitions = data.competitions.competitions.length
        }
        // Tactics need the 0006 tables; the rest of the import never depends on them
        let tactics: number | string = 0
        if (data.tactics) {
          try {
            tactics = await importSaveTactics(target.id, data.tactics)
          } catch (e) {
            tactics = isMissingTable(e)
              ? 'needs the one-time database update (see Tactics)'
              : e instanceof Error
                ? e.message
                : String(e)
          }
        }
        return { competitions, tactics }
      })
      const [, , , , past, { competitions, tactics }] = await Promise.all([
        worldDone,
        staffDone,
        statsDone,
        caDone,
        pastDone,
        compsDone,
      ])
      // The import's in-game date: a later save older than this only adds past seasons
      if (data.gameDate) await saveLastImport(target.id, data.gameDate)
      const savingSeconds = Math.round((performance.now() - began) / 100) / 10
      return {
        olderOnly: false as const,
        ...result,
        competitions,
        tactics,
        past,
        saving,
        savingSeconds,
      }
    },
    onSuccess: () => qc.invalidateQueries(),
  })

  // Another club than the career's: only a problem when the career already holds data
  const players = usePlayers(career.id)
  const staff = useStaff(career.id)
  const check: 'checking' | 'ok' | 'other-club' = latest.isPending
    ? 'checking'
    : sameClub(career.club, data.club)
      ? 'ok'
      : players.isPending || staff.isPending
        ? 'checking'
        : players.data?.length || staff.data?.length
          ? 'other-club'
          : 'ok'

  const newCareer = useMutation({
    mutationFn: async () => {
      const year = saveSeasonOf(data.competitions?.season, data.gameDate, seasonStartMonth)
      const created = await createCareer({
        name: data.club,
        club: data.club,
        nation: null,
        start_season: year ? seasonText(year) : null,
        current_season: year ? seasonText(year) : null,
      })
      await qc.invalidateQueries({ queryKey: ['careers'] })
      setCurrentId(created.id)
      setInto(created)
      mutation.mutate(created)
    },
  })

  // One step: import straight away, unless the save is from another club or the reader is old
  const outdated = (data.reader ?? 0) < READER_VERSION
  const started = useRef(false)
  useEffect(() => {
    if (started.current || check !== 'ok' || outdated) return
    started.current = true
    mutation.mutate(career)
  }, [check, outdated, mutation, career])

  const busy = mutation.isPending || newCareer.isPending || check === 'checking'
  useEffect(() => onBusy?.(busy), [busy, onBusy])
  if (busy) return null

  const r = mutation.data
  if (r?.olderOnly)
    return (
      <Card className="mt-4 border-accent/50">
        <p className="font-semibold text-accent">Past seasons&apos; matches added</p>
        <p className="mt-1 text-sm text-muted">
          This save (in-game {data.gameDate}) is older than your last import ({latest.data}), so
          only the matches of earlier seasons were added. Squad, staff, World and tactics stay as
          they are.
        </p>
        <ul className="mt-1 grid gap-0.5 text-sm">
          {r.seasons.length ? (
            r.seasons.map((s) => (
              <li key={s.season}>
                {seasonText(s.season)}: {s.matches} of your matches with a score
              </li>
            ))
          ) : (
            <li className="text-amber-300">No earlier season in this save</li>
          )}
          {r.seasonStats && (
            <li>
              {seasonText(r.seasonStats.season)} player stats:{' '}
              {r.seasonStats.done === 'stored' ? 'stored' : 'already stored (kept)'}
            </li>
          )}
        </ul>
        <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold text-accent">
          <Link to="/competitions" className="underline">
            Competitions
          </Link>
          <button type="button" className="underline" onClick={onDone}>
            Close
          </button>
        </div>
      </Card>
    )
  if (r)
    return (
      <Card className="mt-4 border-accent/50">
        <p className="font-semibold text-accent">
          Import complete{into ? ` · new career ${into.name}` : ''}
        </p>
        <ul className="mt-1 grid gap-0.5 text-sm">
          <li>
            {data.club} · in-game {data.gameDate ?? '?'} · season {r.season ?? '?'}
          </li>
          <li>
            Squad: {r.players.added} added · {r.players.updated} updated
            {r.players.left ? ` · ${r.players.left} no longer at the club` : ''}
          </li>
          <li className={r.staffNeedsUpdate ? 'text-amber-300' : ''}>
            {r.staffNeedsUpdate
              ? `Scouts only: ${r.staffUpdated} updated · ${r.staffAdded} added (all staff needs the one-time database update, see Staff)`
              : `Staff: ${r.staffUpdated} updated · ${r.staffAdded} added · ${r.staffRemoved} no longer at the club`}
          </li>
          <li className={typeof r.tactics === 'number' ? '' : 'text-amber-300'}>
            {typeof r.tactics === 'number'
              ? `Tactics: ${r.tactics}`
              : `Tactics: not saved (${r.tactics})`}
          </li>
          <li className={r.competitions ? '' : 'text-amber-300'}>
            {r.competitions
              ? `Competitions: ${r.competitions} this season`
              : `Competitions: not read${data.competitionsError ? ` (${data.competitionsError})` : ''}`}
          </li>
          {data.competitions &&
            (() => {
              const c = data.competitions
              const mine = (c.squads ?? []).filter((x) => x.home === c.club || x.away === c.club)
              const last = mine
                .map((x) => x.date)
                .sort()
                .at(-1)
              return (
                <li className={mine.length ? '' : 'text-amber-300'}>
                  Match reports: {mine.length} of your matches with line-ups
                  {last ? ` (latest ${last})` : ''}
                </li>
              )
            })()}
          <li>World: {summary.totalPlayers.toLocaleString()} players</li>
          <li className={staffCount ? '' : 'text-amber-300'}>
            {staffCount
              ? `World Staff: ${staffCount.toLocaleString()} people`
              : `World Staff: not read${data.worldStaffError ? ` (${data.worldStaffError})` : ''}`}
          </li>
          {reader && (
            <li className={reader.latestError ? 'text-amber-300' : 'text-muted'}>
              {reader.latestError
                ? `Save reader: the newest fmsave (${reader.latestVersion ?? '?'}) could not read this save (${reader.latestError}); read with the known-good ${reader.version}`
                : `Save reader: fmsave ${reader.version} · ProjectFM reader ${data.reader ?? '?'}`}
            </li>
          )}
          <li className={r.past.note ? 'text-amber-300' : 'text-muted'}>
            {r.past.lines.length ? (
              <>
                Past seasons from the save&apos;s history (its years read as the season&apos;s{' '}
                {r.past.mapping} year, Settings &gt; Seasons):
                <ul className="ml-4 list-disc">
                  {r.past.lines.map((l) => (
                    <li key={l.year}>
                      year {l.year}: {l.players.toLocaleString()} players
                      {l.noMinutes
                        ? ` (${l.noMinutes.toLocaleString()} with appearances but no minutes)`
                        : ''}
                      , {l.mine} of yours →{' '}
                      {l.season === null
                        ? 'this season, not stored'
                        : `${seasonText(l.season)} ${l.done === 'stored' ? 'stored' : 'kept as it was (the app has as much)'}`}
                    </li>
                  ))}
                </ul>
                {r.past.removed?.length ? (
                  <>
                    Removed (stored earlier under the wrong year):{' '}
                    {r.past.removed.map(seasonText).join(', ')}
                  </>
                ) : null}
              </>
            ) : (
              `Past seasons from the save's history: none stored${r.past.note ? ` (${r.past.note})` : ''}`
            )}
          </li>
          {data.statsSplit && data.statsSplit.lastSeasonRows > 0 && (
            <li className="text-muted">
              Leagues not in their new season yet: {data.statsSplit.lastSeasonRows.toLocaleString()}{' '}
              stats lines still from the season just finished, stored with{' '}
              {seasonText(data.statsSplit.lastSeasonYear)} (not with this season)
            </li>
          )}
          {data.leagueReport && (
            <li>
              <div className="mt-1 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 p-2 text-sm">
                <span className="font-semibold">League report</span>
                {data.leagueReport.error ? (
                  <span className="text-red-400">{data.leagueReport.error}</span>
                ) : (
                  <span className="text-muted">
                    {data.leagueReport.summary?.clubsConsidered?.toLocaleString()} clubs ·{' '}
                    {data.leagueReport.summary?.withLeagueNow?.toLocaleString()} with a league now ·{' '}
                    {data.leagueReport.summary?.withLeagueProposed?.toLocaleString()} with the
                    proposed rule · {data.leagueReport.summary?.wouldChange?.toLocaleString()} would
                    change
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(data.leagueReport, null, 1)], {
                      type: 'application/json',
                    })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `league-report-${data.gameDate ?? 'save'}.json`
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(url), 1000)
                  }}
                  className="min-h-9 rounded-lg bg-accent px-3 font-semibold text-bg"
                >
                  Download league report
                </button>
              </div>
            </li>
          )}
          {data.check != null && (
            <li>
              <details open className="mt-1 rounded-lg border border-border bg-surface-2 p-2">
                <summary className="cursor-pointer text-sm font-semibold">
                  Check: what the save holds for this player{' '}
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(JSON.stringify(data.check))}
                    className="ml-2 rounded border border-border px-2 text-xs font-normal text-muted hover:text-text"
                  >
                    Copy
                  </button>
                </summary>
                <pre className="mt-2 max-h-96 overflow-auto text-xs whitespace-pre-wrap">
                  {JSON.stringify(data.check, null, 1)}
                </pre>
              </details>
            </li>
          )}
          <li className="text-muted">
            <details>
              <summary className="cursor-pointer">
                Time: {duration((reader?.seconds ?? sum(data.timings)) + r.savingSeconds)}
              </summary>
              <ul className="mt-1 grid gap-0.5 pl-4">
                <li>
                  Reading {duration(reader?.seconds ?? sum(data.timings))}:{' '}
                  {Object.entries(data.timings ?? {})
                    .map(([k, v]) => `${k} ${v}s`)
                    .join(' · ')}
                </li>
                <li>
                  Saving {duration(r.savingSeconds)}:{' '}
                  {Object.entries(r.saving)
                    .map(([k, v]) => `${k} ${v}s`)
                    .join(' · ')}
                </li>
              </ul>
            </details>
          </li>
          <li className={statsPlayers ? '' : 'text-amber-300'}>
            {statsPlayers
              ? `Season stats: ${statsPlayers.toLocaleString()} players`
              : `Season stats: not read${data.worldStatsError ? ` (${data.worldStatsError})` : ''}`}
          </li>
          {(
            [
              ['Contracts', data.contractsError],
              ['Season stats', data.statsError],
              ['Staff', data.staffError],
              ['Scouts', data.scoutsError],
            ] as const
          )
            .filter(([, e]) => e)
            .map(([part, e]) => (
              <li key={part} className="text-amber-300">
                {part}: not read ({e})
              </li>
            ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold text-accent">
          <Link to="/squad" className="underline">
            Squad
          </Link>
          <Link to="/staff" className="underline">
            Staff
          </Link>
          <Link to="/competitions" className="underline">
            Competitions
          </Link>
          <button type="button" className="underline" onClick={onDone}>
            Close
          </button>
        </div>
      </Card>
    )

  return (
    <Card className="mt-4">
      {outdated && (
        <p className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-sm text-amber-200">
          This save was read with an older copy of the save reader, so some data is missing. Close
          the app completely, open it again and import the save once more.
        </p>
      )}
      {check === 'other-club' && (
        <>
          <h2 className="font-semibold">This save is for {data.club}</h2>
          <p className="mt-1 text-sm text-muted">
            The career {career.name} is {career.club}. Start a new career for {data.club} and import
            the save there? {career.name} stays as it is.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => newCareer.mutate()}>Start a new career for {data.club}</Button>
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </>
      )}
      {check === 'ok' && outdated && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => mutation.mutate(career)}>Import anyway</Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      )}
      {mutation.error && isTransient(mutation.error) && (
        <p className="mt-2 text-sm text-muted">
          The online database (Supabase) did not answer, even after trying again for half a minute.
          The save is already read: try again in a minute.
        </p>
      )}
      <ErrorText error={mutation.error ?? newCareer.error} />
      {mutation.error && mutation.variables && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => mutation.mutate(mutation.variables!)}>Try again</Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      )}
    </Card>
  )
}

const sum = (t: Record<string, number> | undefined) =>
  Object.values(t ?? {}).reduce((a, b) => a + b, 0)

/** 452.3 → "7 min 32 s"; under a minute, "41 s". */
function duration(seconds: number) {
  const s = Math.round(seconds)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`
}

/** A season file's matches of the club with a score. */
function seasonMatches(file: CompetitionsFile) {
  const matches = file.competitions
    .flatMap((c) => c.fixtures)
    .filter((f) => (f.home === file.club || f.away === file.club) && f.hg !== null).length
  return { season: file.season!, matches }
}
