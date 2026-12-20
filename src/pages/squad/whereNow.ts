import type { SeasonStatsFile } from '../../world/stats'

export interface ClubStats {
  apps: number
  goals: number
  assists: number
  /** 'all': every competition at his club; 'league': only his league games there (he also played elsewhere this season). */
  scope: 'all' | 'league'
}

/**
 * A former player's season so far at the club he is at now. The season stats add up every
 * club he played for this season (yours too), so they count in full only when all his league
 * lines are at his current club; otherwise only the league line at his current club counts.
 * Null: no club, no stats, or the file does not say which club a line is for (older reader).
 */
export function statsAtClub(
  file: SeasonStatsFile | null | undefined,
  uid: number,
  clubId: number | null,
): ClubStats | null {
  if (!file || clubId == null) return null
  const at = (name: string, values: number[]) => {
    const i = file.fields.indexOf(name)
    return i < 0 ? 0 : (values[i] ?? 0)
  }
  const pick = (values: number[], scope: ClubStats['scope']): ClubStats => ({
    apps: at('starts', values) + at('substitute_appearances', values),
    goals: at('goals', values),
    assists: at('assists', values),
    scope,
  })
  const row = (kind: string) => {
    const k = file.kinds.indexOf(kind)
    return file.rows.find((r) => r[0] === uid && r[1] === k)?.slice(2) ?? null
  }
  // His league lines: [league, values]
  const single = file.league?.[String(uid)]
  const lines: [number, number[]][] =
    single != null
      ? [[single, row('league') ?? []]]
      : (file.split ?? []).filter((r) => r[0] === uid).map((r) => [r[1], r.slice(2)])
  const clubOf = (league: number) => file.clubs?.[`${uid}:${league}`]?.[0] ?? null
  const overall = row('overall')
  if (!lines.length) return null
  if (lines.some(([l]) => clubOf(l) == null)) return null
  if (lines.every(([l]) => clubOf(l) === clubId)) return overall ? pick(overall, 'all') : null
  const here = lines.find(([l]) => clubOf(l) === clubId)
  return here ? pick(here[1], 'league') : { apps: 0, goals: 0, assists: 0, scope: 'league' }
}
