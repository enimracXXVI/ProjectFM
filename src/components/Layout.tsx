import { clsx } from 'clsx'
import { applyRoleColors } from '../lib/roleMarks'
import { applyPositionColors } from './positionTone'
import { ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState, type UIEvent } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useConfig } from '../lib/config'
import { sections } from './nav'
import { TopBar } from './TopBar'

export function Layout() {
  // The page scrolls inside <main>: a new page (not a filter change) starts at the top
  const mainRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [pathname])
  // "Back to top": only while scrolling up, a screen or more down; it fades out after 2 s
  // without scrolling, so it never sits over what is being read.
  const [showTop, setShowTop] = useState(false)
  const lastTop = useRef(0)
  const hideTimer = useRef<number | undefined>(undefined)
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const top = e.currentTarget.scrollTop
    const up = top < lastTop.current
    lastTop.current = top
    window.clearTimeout(hideTimer.current)
    if (up && top > 400) {
      setShowTop(true)
      hideTimer.current = window.setTimeout(() => setShowTop(false), 2000)
    } else setShowTop(false)
  }
  useEffect(() => () => window.clearTimeout(hideTimer.current), [])
  const { mobileBar, roleColors, positionColors } = useConfig()
  // Role highlight colours (Settings > Colours)
  useEffect(() => applyRoleColors(roleColors), [roleColors])
  useEffect(() => applyPositionColors(positionColors), [positionColors])
  const barItems = mobileBar
    .map((to) => sections.find((n) => n.to === to))
    .filter((n): n is (typeof sections)[number] => !!n)

  // Home jumps to the top of the page (the top bar's logo does the same)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key !== 'Home' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      if (t.isContentEditable) return
      e.preventDefault()
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onTop={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} />
        {/* Never wider than the screen; a new page starts at the top */}
        <main
          ref={mainRef}
          onScroll={onScroll}
          className="flex-1 overflow-x-clip overflow-y-auto px-4 py-4 pb-24 md:px-8 md:py-6 md:pb-8"
        >
          <Outlet />
        </main>
        <button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          tabIndex={showTop ? 0 : -1}
          // Stays while the mouse is on it
          onPointerEnter={() => window.clearTimeout(hideTimer.current)}
          onPointerLeave={() => {
            hideTimer.current = window.setTimeout(() => setShowTop(false), 2000)
          }}
          aria-hidden={!showTop}
          onClick={() => {
            setShowTop(false)
            mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          className={clsx(
            'fixed right-4 bottom-20 z-30 grid size-12 place-items-center rounded-full border border-border bg-surface/95 text-text shadow-lg backdrop-blur hover:border-accent hover:text-accent md:right-8 md:bottom-8',
            'transition-opacity duration-300',
            showTop ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <ArrowUp className="size-5" aria-hidden />
        </button>
      </div>

      {/* Mobile bottom bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-safe backdrop-blur md:hidden"
      >
        <ul
          className="grid"
          style={{ gridTemplateColumns: `repeat(${barItems.length}, minmax(0, 1fr))` }}
        >
          {barItems.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium select-none',
                    isActive ? 'text-accent' : 'text-muted active:text-text',
                  )
                }
              >
                <Icon className="size-5" aria-hidden />
                <span className="max-w-full truncate px-0.5">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
