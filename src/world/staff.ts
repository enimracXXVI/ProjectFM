/**
 * World Staff: every staff profile in the save (reader 28), stored as its own file next to
 * the world database. One compact row per person; the app turns rows into display rows here.
 */
import { fmNation } from '../import/save'
import { jobTitle, STAFF_ATTRS } from '../data/staffJobs'
import { personalityName, type PersonalityRule } from '../lib/personality'

/** As the save reader writes it (public/fmsave/extract.py, _world_staff). */
export interface WorldStaffFile {
  version: number
  gameDate: string | null
  /** Save attribute keys, in the order of each row's attribute list. */
  attrs: string[]
  /** Personality keys, in the order of each row's personality list. */
  personality: string[]
  rows: WorldStaffRaw[]
}

/**
 * [unique id, name, age, nation db id, job code, club, status (e employed, f free agent,
 * u unknown), attributes, personality, contract end, weekly wage £, 1 when at the user's club]
 */
export type WorldStaffRaw = [
  number,
  string,
  number | null,
  number | null,
  number | null,
  string | null,
  'e' | 'f' | 'u',
  (number | null)[] | null,
  (number | null)[] | null,
  string | null,
  number | null,
  0 | 1,
]

export interface WorldStaffPerson {
  id: number
  name: string
  age: number | null
  nation: string | null
  /** FM's job title (the user's naming first); null when the code is not known. */
  job: string | null
  jobCode: number | null
  club: string | null
  status: 'employed' | 'free' | 'unknown'
  /** 1–20 by attribute label (Attacking, Judging Player Ability, …). */
  attributes: Record<string, number>
  personality: string | null
  contractEnd: string | null
  /** Weekly wage in £, as the save keeps it. */
  wage: number | null
  mine: boolean
}

const SCALE = new Map(STAFF_ATTRS.map(([key, label, scale]) => [key, [label, scale] as const]))

/** Display rows from the file. `learnedJobs` are the user's own job names (Check in game). */
export function worldStaffPeople(
  file: WorldStaffFile,
  learnedJobs?: Record<string, string>,
  rules?: PersonalityRule[],
): WorldStaffPerson[] {
  const detIndex = file.attrs.indexOf('determination')
  return file.rows.map((r) => {
    const [id, name, age, nation, job, club, status, attrs, pers, end, wage, mine] = r
    const attributes: Record<string, number> = {}
    attrs?.forEach((v, i) => {
      const def = SCALE.get(file.attrs[i])
      if (def && typeof v === 'number' && v > 0) attributes[def[0]] = Math.floor(v / def[1])
    })
    let personality: string | null = null
    if (pers) {
      const values: Record<string, number> = {}
      pers.forEach((v, i) => {
        if (typeof v === 'number') values[file.personality[i]] = v
      })
      const det = detIndex >= 0 ? attrs?.[detIndex] : null
      if (typeof det === 'number') values.determination = Math.floor(det / 5)
      personality = personalityName(values, rules)
    }
    return {
      id,
      name,
      age,
      nation: nation != null ? fmNation(nation) : null,
      job: jobTitle(job, learnedJobs),
      jobCode: job,
      club,
      status: status === 'e' ? 'employed' : status === 'f' ? 'free' : 'unknown',
      attributes,
      personality,
      contractEnd: end,
      wage,
      mine: mine === 1,
    }
  })
}
