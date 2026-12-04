import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClubCrest, Face, Flag } from '../Pictures'
import { PizzaChart } from '../PizzaChart'
import { ProfileSelect } from '../ProfileSelect'
import { scoreTextColor } from '../../lib/attributes'
import { compareUrlWith } from '../../lib/compare'
import { useConfig } from '../../lib/config'
import { eur } from '../../lib/money'
import { fitsProfile } from '../../world/profiles'
import { pizzaParts, pizzaScore, pizzaSlices } from '../../world/pizza'
import { formatMetric, type PlayerStats } from '../../world/stats'
import type { WorldFile, WorldRow } from '../../world/world'

/**
 * A World player beside the list: who he is, and his pizza for a stat profile (the one the
 * list ranks by, else the first his positions fit), with each figure's value and percentile.
 */
export function PlayerPreview({
  row,
  file,
  stats,
  seasonLabel,
  profileId,
  leagueText,
  onClose,
}: {
  row: WorldRow
  file: WorldFile
  stats: Map<number, PlayerStats> | null
  seasonLabel: string | null
  profileId: string | null
  leagueText: string | null
  onClose: () => void
}) {
  const config = useConfig()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<string | null>(null)
  const profile =
    config.statProfiles.find((p) => p.id === (picked ?? profileId)) ??
    config.statProfiles.find((p) => fitsProfile(p, row[7])) ??
    config.statProfiles[0] ??
    null
  const pool = useMemo(
    () =>
      file.rows.map((r) => ({
        id: r[0],
        positions: r[7],
        league: r[28] ?? null,
        women: r[30] === 1,
      })),
    [file],
  )
  const result = useMemo(() => {
    if (!profile || !stats) return null
    const { parts, poolSize } = pizzaParts(
      profile,
      [row[0]],
      pool,
      stats,
      config.pizza.minMinutes,
      config.pizza.pool === 'league' ? (row[28] ?? null) : null,
    )
    const mine = parts.get(row[0]) ?? []
    return { parts: mine, poolSize, score: pizzaScore(mine) }
  }, [profile, stats, row, pool, config.pizza])
  const s = stats?.get(row[0])
  const slices = profile ? pizzaSlices(profile) : []

  // Esc or a click anywhere outside the panel closes it (a click on another row then opens that one)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (panel.current && !panel.current.contains(t) && document.body.contains(t)) onClose()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [onClose])

  return (
    <aside
      ref={panel}
      aria-label={`${row[1]} preview`}
      className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-border bg-surface p-4 shadow-2xl shadow-black/50 sm:w-[30rem]"
    >
      <div className="mb-3 flex items-start gap-3">
        <Face id={row[0]} className="size-14" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{row[1]}</h2>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span>{row[2] ?? '–'} years</span>
            <span>{row[7] ?? '–'}</span>
            <span className="inline-flex items-center gap-1">
              <Flag nation={row[3]} />
              {row[3] ?? '–'}
            </span>
          </p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="inline-flex items-center gap-1">
              <ClubCrest id={row[23]} />
              {row[5] ?? 'Free agent'}
            </span>
            {leagueText && <span>{leagueText}</span>}
          </p>
          <p className="text-sm text-muted">
            {config.showHidden && row[9] != null ? `CA ${row[9]} / PA ${row[10]} · ` : ''}
            {eur(row[11])}
            {s?.minutes != null
              ? ` · ${s.minutes} min${seasonLabel ? ` in ${seasonLabel}` : ''}`
              : ''}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link
          to={`/world/${row[0]}`}
          className="min-h-10 rounded-lg border border-border px-3 leading-10 hover:bg-surface-2"
        >
          Open profile
        </Link>
        <button
          type="button"
          onClick={() => navigate(compareUrlWith(`w${row[0]}`))}
          className="min-h-10 rounded-lg border border-border px-3 hover:bg-surface-2"
        >
          Compare
        </button>
      </div>
      {!stats ? (
        <p className="text-sm text-muted">Opening the season stats…</p>
      ) : !s ? (
        <p className="text-sm text-muted">
          No stats for him{seasonLabel ? ` in ${seasonLabel}` : ''}.
        </p>
      ) : profile && result ? (
        <>
          <PizzaChart
            stretch={false}
            action={<ProfileSelect value={profile.id} onChange={setPicked} />}
            slices={slices}
            series={[{ name: row[1], color: '#4aa3ff', parts: result.parts, score: result.score }]}
            colors={config.pizza.colors}
            note={`Against ${result.poolSize.toLocaleString()} players who play ${profile.name} positions with at least ${config.pizza.minMinutes} minutes${seasonLabel ? `, ${seasonLabel}` : ''}.`}
          />
          <table className="mt-3 w-full text-sm tabular-nums">
            <tbody>
              {slices.map((sl, i) => {
                const p = result.parts[i]
                return (
                  <tr key={sl.key} className="border-t border-border/50">
                    <td className="py-1.5 pr-2 text-muted">
                      {sl.label}
                      {sl.key.endsWith('/90') ? ' /90' : ''}
                    </td>
                    <td className="py-1.5 text-right">{formatMetric(sl.key, p?.value ?? null)}</td>
                    <td
                      className={`w-14 py-1.5 text-right font-semibold ${p?.pct != null ? scoreTextColor(p.pct) : 'text-muted'}`}
                    >
                      {p?.pct != null ? p.pct : '–'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      ) : null}
    </aside>
  )
}
