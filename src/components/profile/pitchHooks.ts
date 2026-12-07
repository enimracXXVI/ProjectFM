import { useEffect, useMemo, useRef, useState } from 'react'
import { useConfig } from '../../lib/config'
import { allRoleFits, overallScore } from '../../lib/roleFit'
import { type ProfileData } from './shared'

/** Closes a popover on an outside tap or Escape. */
export function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return { open, setOpen, ref }
}

export function useBestRole(data: ProfileData) {
  const { roles, roleWeights } = useConfig()
  return useMemo(
    () =>
      allRoleFits(data.attributes, data.positions, roles, roleWeights).find(
        (f) => f.natural && f.role.phase === 'ip',
      ) ?? null,
    [data.attributes, data.positions, roles, roleWeights],
  )
}

/** Overall: how good he is in general from the attributes you can see, whatever the role. */
export function useOverall(data: ProfileData) {
  const { roleWeights } = useConfig()
  return useMemo(
    () => overallScore(data.attributes, data.positions, roleWeights),
    [data.attributes, data.positions, roleWeights],
  )
}
