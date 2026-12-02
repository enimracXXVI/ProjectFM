import { useState } from 'react'
import { useAllCompetitions } from '../competitions/hooks'
import { seasonLabel } from '../competitions/view'
import { matchFormations } from '../competitions/formation'
import { allGames, recordBy, type PlayedGame, type Record3 } from '../competitions/records'
import { useMatchLog } from '../data/hooks'
import { useCurrentCareer } from '../lib/career'
import { useConfig } from '../lib/config'
import { Card } from './ui'

/** Your record by formation: yours and the opponent's, from the save (or your match log). */
export function RecordsCard() {
  const career = useCurrentCareer()
  const config = useConfig()
  const { data } = useAllCompetitions(career.id)
  const log = useMatchLog(career.id)
  // One season, or every season together
  const [season, setSeason] = useState<number | 'all'>('all')
  const seasons = data.map((f) => f.season).filter((s): s is number => s != null)
  const games = allGames(season === 'all' ? data : data.filter((f) => f.season === season), config)
  const formations = (g: PlayedGame) => {
    const both = matchFormations(g.file, g.compId, g.f)
    const home = g.f.home === g.file.club
    return { mine: home ? both.home : both.away, theirs: home ? both.away : both.home }
  }
  const rows = log.data ?? []
  const tables: [string, [string, Record3][]][] = [
    [
      'Against opponent formations',
      recordBy(games, rows, (r, g) => r?.opponent_formation ?? formations(g).theirs),
    ],
    ['With your formations', recordBy(games, rows, (_, g) => formations(g).mine)],
  ]
  if (!data.length) return null
  return (
    <Card className="mt-6">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Your records</h2>
        <select
          aria-label="Season"
          value={String(season)}
          onChange={(e) => setSeason(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="min-h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm"
        >
          <option value="all">All seasons</option>
          {[...seasons].reverse().map((s) => (
            <option key={s} value={s}>
              {seasonLabel(s)}
            </option>
          ))}
        </select>
      </div>
      <p className="mb-3 text-xs text-muted">
        Formations from the positions the save records for each match (or what you wrote in the
        match log).
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {tables.map(([title, rows]) => (
          <section key={title}>
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
              {title}
            </h3>
            {rows.length === 0 ? (
              <p className="text-sm text-muted">Nothing logged yet.</p>
            ) : (
              <table className="w-full text-sm tabular-nums">
                <tbody>
                  {rows.map(([k, r]) => (
                    <tr key={k} className="border-t border-border">
                      <td className="max-w-40 truncate py-1.5 pr-2">{k}</td>
                      <td className="py-1.5 text-right text-muted">{r.played}</td>
                      <td className="py-1.5 text-right text-emerald-400">{r.won}W</td>
                      <td className="py-1.5 text-right">{r.drawn}D</td>
                      <td className="py-1.5 text-right text-red-400">{r.lost}L</td>
                      <td className="py-1.5 text-right text-muted">
                        {r.gf}–{r.ga}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ))}
      </div>
    </Card>
  )
}
