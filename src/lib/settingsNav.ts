/**
 * Leaving Settings goes back through the history instead of adding pages, so the phone's Back
 * button never lands in Settings again. React Router keeps each entry's position in
 * history.state.idx.
 */
import { useEffect, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const position = () => (window.history.state as { idx?: number } | null)?.idx ?? null

// The last page outside Settings and where it is in the history; where Settings itself is
let outside = '/'
let outsideAt: number | null = null
let settingsAt: number | null = null

/** Keeps the positions above; called by the top bar, which is always there. */
export function useTrackSettings() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (!pathname.startsWith('/settings')) {
      outside = pathname + search
      outsideAt = position()
    } else if (pathname === '/settings') settingsAt = position()
  }, [pathname, search])
}

/** The cog: opens Settings, and pressed in Settings, goes back to the page before it. */
export function useSettingsCog() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const inSettings = pathname.startsWith('/settings')
  return (e: MouseEvent) => {
    if (!inSettings) return
    e.preventDefault()
    const now = position()
    if (outsideAt !== null && now !== null && outsideAt < now) navigate(outsideAt - now)
    else navigate(outside, { replace: true })
  }
}

/** "← Settings" on a settings page: back one step when Settings is the page before. */
export function useBackToSettings() {
  const navigate = useNavigate()
  return (e: MouseEvent) => {
    const now = position()
    if (settingsAt === null || now === null || settingsAt !== now - 1) return
    e.preventDefault()
    navigate(-1)
  }
}
