import { clsx } from 'clsx'
import { Settings, Upload } from 'lucide-react'
import { useEffect, type MouseEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useCareer } from '../lib/career'
import { useChecks } from '../lib/useChecks'
import { Crest } from './Crest'
import { GlobalSearch } from './GlobalSearch'
import { Logo } from './Logo'
import { navItems, sections } from './nav'
import { Tooltip } from './Tooltip'

/** Desktop sections: the main ones, with Import before Settings. */
const desktopItems = (() => {
  const items = navItems.filter((n) => n.to !== '/settings')
  const extra = ['/import', '/settings']
    .map((to) => sections.find((n) => n.to === to))
    .filter((n): n is (typeof sections)[number] => !!n)
  return [...items, ...extra]
})()

// The last page outside Settings, where the cog goes back to when pressed in Settings
let outside = '/'

/** The Settings cog: opens Settings, and pressed again in Settings, closes it. */
function useSettingsCog() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const inSettings = pathname.startsWith('/settings')
  useEffect(() => {
    if (!inSettings) outside = pathname + search
  }, [inSettings, pathname, search])
  return (e: MouseEvent) => {
    if (!inSettings) return
    e.preventDefault()
    navigate(outside)
  }
}

export function TopBar({ onTop }: { onTop: () => void }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-bg/95 pt-safe backdrop-blur">
      <PhoneBar />
      <DesktopBar onTop={onTop} />
    </header>
  )
}

/**
 * Desktop: logo (back to the top), club crest, every section as an icon (the open one with
 * its name), search last.
 */
function DesktopBar({ onTop }: { onTop: () => void }) {
  const { current } = useCareer()
  const checks = useChecks()
  const cog = useSettingsCog()
  return (
    <div className="hidden h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 md:grid lg:gap-3 lg:px-8">
      <button
        type="button"
        onClick={onTop}
        title="Back to top (Home)"
        aria-label="ProjectFM, back to top"
        className="shrink-0 justify-self-start"
      >
        <Logo wide className="h-8 w-auto lg:h-9" />
      </button>
      {/* Crest and sections in the middle */}
      <div className="flex min-w-0 items-center gap-2 lg:gap-3">
        {current?.crest_url && <Crest url={current.crest_url} className="size-8 shrink-0" />}
        <nav aria-label="Main" className="flex min-w-0 items-center gap-0.5">
          {desktopItems.map(({ to, label, icon: Icon }) => (
            <Tooltip key={to} text={label}>
              <NavLink
                to={to}
                end={to === '/'}
                aria-label={label}
                onClick={to === '/settings' ? cog : undefined}
                className={({ isActive }) =>
                  clsx(
                    'relative flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors lg:px-2.5',
                    isActive
                      ? 'bg-accent/15 text-accent'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-5 shrink-0" aria-hidden />
                    {isActive && <span className="hidden lg:inline">{label}</span>}
                    {to === '/settings' && checks.total > 0 && (
                      <span
                        className="absolute top-1 right-1 size-2.5 rounded-full bg-amber-400"
                        aria-label={`${checks.total} to check`}
                      />
                    )}
                  </>
                )}
              </NavLink>
            </Tooltip>
          ))}
        </nav>
      </div>
      <div className="flex min-w-0 justify-end">
        <GlobalSearch />
      </div>
    </div>
  )
}

/** Phone: unchanged (crest or logo, career picker, Import, Settings). */
function PhoneBar() {
  const { careers, current, setCurrentId } = useCareer()
  const currentId = current?.id ?? ''
  const navigate = useNavigate()
  const cog = useSettingsCog()
  // The picker's last entry opens the Careers page (new, edit, delete)
  const MANAGE = '__manage'
  return (
    <div className="flex h-16 items-center gap-3 px-4 md:hidden">
      <Logo className={clsx('h-8 w-auto', current?.crest_url && 'hidden')} />
      <Crest url={current?.crest_url} className={clsx('size-8', !current?.crest_url && 'hidden')} />
      <label className="sr-only" htmlFor="career-select">
        Current career
      </label>
      <select
        id="career-select"
        value={currentId}
        onChange={(e) =>
          e.target.value === MANAGE ? navigate('/careers') : setCurrentId(e.target.value)
        }
        className="min-h-11 max-w-[45vw] truncate rounded-lg border border-border bg-surface px-3 text-sm"
      >
        {careers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} — {c.club}
          </option>
        ))}
        <option disabled>──────────</option>
        <option value={MANAGE}>Manage careers…</option>
      </select>
      <div className="ml-auto flex items-center gap-1">
        <Link
          to="/import"
          aria-label="Import"
          className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface hover:text-text"
        >
          <Upload className="size-5" aria-hidden />
        </Link>
        <Link
          to="/settings"
          aria-label="Settings"
          onClick={cog}
          className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface hover:text-text"
        >
          <Settings className="size-5" aria-hidden />
        </Link>
      </div>
    </div>
  )
}
