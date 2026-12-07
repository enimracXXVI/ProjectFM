import { rowToPlayer, type WorldFile } from '../../world/world'
import { type AppConfig } from '../../data/config'
import type { PlayerRow } from '../../data/db'
import { footText } from '../../lib/profile'
import { eur, eurWagePerYear } from '../../lib/money'

/** A world database player in the squad's shape, for the comparison. */
export function fromWorld(
  file: WorldFile,
  row: WorldFile['rows'][number],
  config: AppConfig,
): PlayerRow {
  const w = rowToPlayer(file, row)
  const extra: Record<string, string> = Object.fromEntries(
    Object.entries(w.hidden).map(([k, v]) => [k, String(v)]),
  )
  if (w.ca != null) extra.CA = String(w.ca)
  if (w.pa != null) extra.PA = String(w.pa)
  extra.Club = w.club ?? 'Free agent'
  if (w.clubId) extra['Club ID'] = String(w.clubId)
  // Contract and value as the squad import writes them, and FM's position ratings
  if (w.wage != null) extra.Wage = eurWagePerYear(w.wage)
  if (w.expires) {
    const [y, m, d] = w.expires.split('-').map(Number)
    extra.Expires = d ? `${d}/${m}/${y}` : w.expires
  }
  if (w.value != null) extra['Transfer Value'] = eur(w.value)
  const ratings = Object.entries(w.ratings)
  if (ratings.length) extra['Reader positions'] = ratings.map(([k, v]) => `${k}:${v}`).join(' ')
  return {
    id: `w${w.id}`,
    career_id: '',
    fm_uid: w.id,
    name: w.name,
    positions: w.positions,
    squad_number: null,
    age: w.age,
    nation: w.nation,
    second_nation: w.secondNation,
    height_cm: w.height,
    // Foot strengths (1–20) as the words the squad shows (Settings > Personality and feet)
    left_foot: footText(w.footLeft, config.footWords, config.footMins),
    right_foot: footText(w.footRight, config.footWords, config.footMins),
    personality: w.personality,
    attributes: w.attributes,
    extra,
    in_squad: false,
    updated_at: '',
  }
}
