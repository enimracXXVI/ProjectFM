import type { PlayerRow } from '../../data/db'
import { attrNumber } from '../../lib/attributes'
import type { AppConfig } from '../../data/config'
import {
  INTENSITY_TEXT,
  TRAINING_KEYS,
  focusOf,
  ipTrainingRole,
  oopTrainingRole,
  restDaysLeft,
} from '../../training/individual'
import { type TrainingFocus } from '../../training/focus'

type TrainingCell = { text: string; sort: string | number | null; muted?: boolean; title?: string }
export type TrainingCells = Record<'ip' | 'oop' | 'focus' | 'intensity', TrainingCell>

export const TRAINING_COLS: [keyof TrainingCells, string][] = [
  ['ip', 'IP role'],
  ['oop', 'OOP role'],
  ['focus', 'Training focus'],
  ['intensity', 'Intensity'],
]

export const dayMonth = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** A player's individual training (from the save) as table cells. */
export function trainingCells(p: PlayerRow, config: AppConfig): TrainingCells {
  const codes = config.trainingRoleCodes
  const none = (text: string): TrainingCell => ({ text, sort: null, muted: true })
  const ip = ipTrainingRole(p.extra[TRAINING_KEYS.ip], codes, config.roles)
  const oop = oopTrainingRole(p.extra[TRAINING_KEYS.oop], codes, config.roles)
  const focus = focusOf(p.extra[TRAINING_KEYS.focus], config.trainingFocuses)
  const intensity = p.extra[TRAINING_KEYS.intensity]
  const back = p.extra[TRAINING_KEYS.rest]
  const rest = restDaysLeft(back, p.extra[TRAINING_KEYS.asOf])
  return {
    ip: !ip
      ? none('–')
      : ip.role
        ? { text: ip.role.name, sort: ip.role.name }
        : {
            text: `Role ${ip.code} (?)`,
            sort: `~${ip.code}`,
            muted: true,
            title: 'Not known yet: name it in Settings > Training roles',
          },
    oop: !oop
      ? none('–')
      : oop.none
        ? none('None')
        : oop.role
          ? { text: oop.role.name, sort: oop.role.name }
          : { text: `Role ${oop.code} (?)`, sort: `~${oop.code}`, muted: true },
    focus:
      focus === undefined
        ? none('–')
        : focus === null
          ? none('None')
          : { text: focus.name, sort: focus.name },
    intensity:
      rest && back
        ? {
            text: `Resting · back ${dayMonth(back)}`,
            sort: `0${String(rest).padStart(3, '0')}`,
            title: `No pitch or gym work: ${rest} day${rest === 1 ? '' : 's'} left (as of ${p.extra[TRAINING_KEYS.asOf]})`,
          }
        : intensity
          ? {
              text: INTENSITY_TEXT[intensity] ?? intensity,
              sort: INTENSITY_TEXT[intensity] ?? intensity,
              muted: intensity === 'auto',
            }
          : none('–'),
  }
}

/** A player's values for a focus's attributes, and their average (none when not known). */
export function focusValues(player: Pick<PlayerRow, 'attributes'>, focus: TrainingFocus) {
  const values = focus.attributes.map((a) => ({ a, v: player.attributes[a] }))
  const nums = values.map((x) => attrNumber(x.v)).filter((n): n is number => n !== null)
  const avg = nums.length ? nums.reduce((t, n) => t + n, 0) / nums.length : null
  return { values, avg }
}
