import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useConfig } from '../lib/config'
import { useChecks } from '../lib/useChecks'
import { navItems } from './nav'

const OPEN_KEY = 'projectfm.moreSections'

/** On phones: every section that is not in the bottom bar, as big tiles. */
export function SectionLinks() {
  const checks = useChecks()
  const { mobileBar } = useConfig()
  const items = navItems.filter((i) => !mobileBar.includes(i.to))
  const [open, setOpenRaw] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) === '1'
    } catch {
      return false
    }
  })
  const setOpen = (v: boolean) => {
    setOpenRaw(v)
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0')
    } catch {
      // Not kept: private window or blocked storage
    }
  }
  return (
    <section className="mb-3 md:hidden" aria-label="More sections">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={clsx(
          'inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted',
          open && 'mb-2',
        )}
      >
        More sections
        {!open && checks.total > 0 && (
          <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-black">
            {checks.total}
          </span>
        )}
        <ChevronDown
          className={clsx('size-4 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      <ul className={clsx('grid-cols-3 gap-2', open ? 'grid' : 'hidden')}>
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="relative flex min-h-20 flex-col items-center justify-center gap-1.5 card px-1 text-center text-xs font-medium active:bg-surface-2"
            >
              <Icon className="size-5 text-accent" aria-hidden />
              {label}
              {to === '/settings' && checks.total > 0 && (
                <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-black">
                  {checks.total}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
