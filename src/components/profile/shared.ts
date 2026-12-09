import { type ReactNode } from 'react'
import type { AttributeValue } from '../../import/types'
import type { PlayerRow } from '../../data/db'

/** Everything the Profile tab shows, the same for squad and world players. */
export interface ProfileData {
  positions: string | null
  /** Position ratings 1–20 by spot (DC, AMR…), when known. */
  ratings?: Record<string, number>
  attributes: Record<string, AttributeValue>
  /** Attributes at the import before, for the +1 / −1 marks. */
  previous?: Record<string, AttributeValue> | null
  /** Attributes the player's training focus works on. */
  trained?: string[]
  trainedBy?: string
  feet: [string | number | null, string | number | null]
  info: { label: string; value: ReactNode }[]
  /** A few short facts for the mobile summary strip. */
  summary: string[]
  /** Trait numbers as stored, "2,8,10". */
  traits: string | null
  /** Hidden column (only when hidden values are shown); `strong` rows (CA, PA) come first. */
  hidden: { label: string; value: number | string | null; strong?: boolean }[] | null
  /** Sections after Traits (Training for your players). */
  sections: { title: string; body: ReactNode }[]
  goalkeeper: boolean
  /** Name for the training focus pop-up. */
  name: string
  /** Your player: his training (roles, focus) fills the focus pop-up, and picks there save. */
  squad?: PlayerRow
}

export const heading = 'mb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase'
