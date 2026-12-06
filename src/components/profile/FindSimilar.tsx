import { Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useConfig } from '../../lib/config'
import { positionCode } from '../../lib/positionOrder'
import { allRoleFits } from '../../lib/roleFit'
import { TEXT, useUrlState } from '../../lib/urlState'
import { profileFitsRole } from '../../world/profiles'
import type { ProfileData } from './Profile'

/**
 * Opens World with players like this one: in the role highlighted on his profile (else his
 * best role where he plays), its positions, and the stat profile that fits it.
 */
export function FindSimilar({ uid, data }: { uid: number | null; data: ProfileData }) {
  const navigate = useNavigate()
  const { roles, roleWeights, statProfiles } = useConfig()
  const [highlight] = useUrlState('highlight', '', TEXT)
  if (uid == null) return null
  const go = () => {
    const role =
      roles.find((r) => r.id === highlight) ??
      allRoleFits(data.attributes, data.positions, roles, roleWeights).find(
        (f) => f.natural && f.role.phase === 'ip',
      )?.role
    const q = new URLSearchParams({ like: String(uid) })
    if (role) {
      q.set('roleId', role.id)
      if (role.positions.length) q.set('pos', JSON.stringify(role.positions.map(positionCode)))
      const fit = statProfiles.find((p) => profileFitsRole(p, role.name))
      if (fit) q.set('profile', fit.id)
    }
    navigate(`/world?${q}`)
  }
  return (
    <button
      type="button"
      onClick={go}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface/60 px-3 text-sm font-semibold hover:bg-surface-2"
    >
      <Users className="size-4" aria-hidden />{' '}
      <span className="hidden sm:inline">Find similar</span>
    </button>
  )
}
