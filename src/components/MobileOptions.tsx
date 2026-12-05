import { clsx } from 'clsx'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'

/**
 * Phones: a page's controls behind one button, opening in place under it. Wider screens: the
 * controls as they are, in the parent's row (the wrapper takes no space there). The open state
 * is kept per page on this device.
 */
export function MobileOptions({
  id,
  label = 'Options',
  count = 0,
  children,
  className,
}: {
  /** Remembers open / closed for this page */
  id: string
  label?: ReactNode
  /** Shown as "(n)": how many of the controls inside are changed from their default */
  count?: number
  children: ReactNode
  /** Layout of the controls when open on phones */
  className?: string
}) {
  const key = `projectfm.options.${id}`
  const [open, setOpenRaw] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const setOpen = (v: boolean) => {
    setOpenRaw(v)
    try {
      localStorage.setItem(key, v ? '1' : '0')
    } catch {
      // Not kept: private window or blocked storage
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={clsx(
          'inline-flex min-h-10 max-w-full min-w-0 items-center gap-1.5 rounded-lg border px-3 text-sm md:hidden',
          open || count ? 'border-accent/60 bg-accent/10 text-text' : 'border-border text-muted',
        )}
      >
        <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
        {count > 0 && <span className="shrink-0">({count})</span>}
        <ChevronDown
          className={clsx('size-3.5 shrink-0 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      <div
        className={clsx(
          open ? 'flex basis-full flex-wrap items-center gap-2' : 'hidden',
          'md:contents',
          className,
        )}
      >
        {children}
      </div>
    </>
  )
}
