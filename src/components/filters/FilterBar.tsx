import { clsx } from 'clsx'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'

const isPhone = () => !!window.matchMedia?.('(max-width: 767.98px)').matches

/**
 * Phones: the Back button closes an open sheet instead of leaving the page. Changes made while
 * it was open (filters kept in the address) stay.
 */
function useBackCloses(open: boolean, close: () => void) {
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })
  useEffect(() => {
    if (!open || !isPhone()) return
    const path = window.location.pathname
    // A sheet closed just now (or opened twice in a row) gives its step to this one
    if (stepGoing !== null) clearTimeout(stepGoing)
    else history.pushState(history.state, '')
    stepGoing = null
    // The address as changed while open (filters), to keep after stepping back
    const replace = history.replaceState
    let last = window.location.href
    history.replaceState = function (...args: Parameters<History['replaceState']>) {
      replace.apply(history, args)
      last = window.location.href
    }
    const keep = (url: string) => {
      if (window.location.href === url) return
      replace.call(history, history.state, '', url)
      // The router reads the address again
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
    }
    let popped = false
    const onPop = () => {
      window.removeEventListener('popstate', onPop)
      history.replaceState = replace
      popped = true
      closeRef.current()
      keep(last)
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      history.replaceState = replace
      if (popped) return
      // Closed another way: take back the extra step, keeping the address as it is now
      stepGoing = window.setTimeout(() => {
        stepGoing = null
        if (window.location.pathname !== path) return
        const url = window.location.href
        const once = () => (window.removeEventListener('popstate', once), keep(url))
        window.addEventListener('popstate', once)
        history.back()
      })
    }
  }, [open])
}
let stepGoing: number | null = null

/** Phones: drag a sheet's top bar down to close it. */
function useSwipeDown(close: () => void) {
  const sheet = useRef<HTMLDivElement>(null)
  const start = useRef<number | null>(null)
  const move = (dy: number) => {
    if (sheet.current) sheet.current.style.transform = dy > 0 ? `translateY(${dy}px)` : ''
  }
  return {
    sheet,
    handlers: {
      onTouchStart: (e: TouchEvent) => (start.current = e.touches[0].clientY),
      onTouchMove: (e: TouchEvent) =>
        start.current !== null && move(e.touches[0].clientY - start.current),
      onTouchEnd: (e: TouchEvent) => {
        const dy = start.current === null ? 0 : e.changedTouches[0].clientY - start.current
        start.current = null
        move(0)
        if (dy > 80) close()
      },
    },
  }
}

/** Phones: a sheet's top bar: grab handle, title, extra buttons and × to close. */
function SheetTop({
  title,
  actions,
  onClose,
  handlers,
  className,
}: {
  title?: ReactNode
  actions?: ReactNode
  onClose: () => void
  handlers: ReturnType<typeof useSwipeDown>['handlers']
  className?: string
}) {
  return (
    <div className={clsx('touch-none bg-surface', className)} {...handlers}>
      <div className="mx-auto mt-1.5 h-1 w-10 rounded-full bg-border" aria-hidden />
      <div className="flex min-h-11 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
        {actions}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 grid size-10 place-items-center rounded-full text-muted hover:text-text"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  )
}

/**
 * A button that opens a panel under it (a sheet from the bottom on phones). Closes on a
 * click outside, Escape, and on phones × , a tap on the dimmed page, Back or a swipe down.
 * `open`/`onOpen` let the caller open it.
 */
export function Popover({
  button,
  children,
  open: openProp,
  onOpen,
  align = 'left',
  wide = false,
  title,
  className,
}: {
  button: (open: boolean, toggle: () => void) => ReactNode
  /** Phones: the sheet's title */
  title?: ReactNode
  children: ReactNode | ((close: () => void) => ReactNode)
  open?: boolean
  onOpen?: (open: boolean) => void
  align?: 'left' | 'right'
  wide?: boolean
  className?: string
}) {
  const [own, setOwn] = useState(false)
  const open = openProp ?? own
  const set = (v: boolean) => (onOpen ? onOpen(v) : setOwn(v))
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) set(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && set(false)
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const close = () => set(false)
  useBackCloses(open, close)
  const { sheet, handlers } = useSwipeDown(close)
  return (
    <div ref={box} className={clsx('relative', className)}>
      {button(open, () => set(!open))}
      {open && (
        <>
          <div className="fixed inset-0 z-30 bg-black/50 md:hidden" aria-hidden onClick={close} />
          <div
            ref={sheet}
            role="dialog"
            className={clsx(
              'z-40 border border-border bg-surface p-3 shadow-2xl shadow-black/50',
              // Phones: a sheet from the bottom; wider: a panel under the button
              'fixed inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl',
              'md:absolute md:inset-x-auto md:top-full md:bottom-auto md:mt-1.5 md:max-h-none md:overflow-visible md:rounded-xl',
              align === 'right' ? 'md:right-0' : 'md:left-0',
              wide ? 'md:w-[30rem]' : 'md:w-80',
            )}
          >
            <SheetTop
              title={title}
              onClose={close}
              handlers={handlers}
              className="sticky -top-3 z-10 -mx-3 -mt-3 mb-1 px-3 md:hidden"
            />
            {typeof children === 'function' ? children(close) : children}
          </div>
        </>
      )}
    </div>
  )
}

/** A slim button in the bar (+ Filter, Sort, Columns…). */
export function BarButton({
  children,
  active = false,
  onClick,
  icon,
  caret = true,
  title,
}: {
  children: ReactNode
  active?: boolean
  onClick: () => void
  icon?: ReactNode
  caret?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-expanded={active}
      className={clsx(
        'inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-sm whitespace-nowrap',
        active
          ? 'border-accent/60 bg-accent/10 text-text'
          : 'border-border text-muted hover:bg-surface-2 hover:text-text',
      )}
    >
      {icon}
      {children}
      {caret && <ChevronDown className="size-3.5 opacity-70" aria-hidden />}
    </button>
  )
}

/**
 * An active filter: "Name: value". Click to edit it in its popover, × to remove it.
 */
export function FilterChip({
  label,
  summary,
  onClear,
  open,
  onOpen,
  children,
  wide,
  className,
}: {
  className?: string
  label: string
  summary: string | null
  onClear: () => void
  open: boolean
  onOpen: (open: boolean) => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Popover
      open={open}
      onOpen={onOpen}
      wide={wide}
      className={className}
      title={label}
      button={(isOpen, toggle) => (
        <span
          className={clsx(
            'inline-flex min-h-9 items-center rounded-full border text-sm',
            summary ? 'border-accent/50 bg-accent/10' : 'border-dashed border-border',
          )}
        >
          <button
            type="button"
            onClick={toggle}
            aria-expanded={isOpen}
            className={clsx('max-w-72 truncate py-1 pl-3', summary ? 'pr-1' : 'pr-1.5')}
          >
            <span className="text-muted">{label}</span>
            {summary ? <span className="ml-1.5 text-text">{summary}</span> : null}
          </button>
          {summary ? (
            <button
              type="button"
              aria-label={`Remove ${label}`}
              onClick={onClear}
              className="grid size-8 place-items-center rounded-full text-muted hover:text-text"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : (
            <ChevronDown className="mr-2.5 size-3.5 text-muted" aria-hidden />
          )}
        </span>
      )}
    >
      <div className="grid gap-3">
        <p className="hidden text-xs font-semibold tracking-wide text-muted uppercase md:block">
          {label}
        </p>
        {children}
      </div>
    </Popover>
  )
}

/** "+ Filter": the filters not in use yet. */
export function AddFilter({
  options,
  onPick,
}: {
  options: { id: string; label: string; hint?: string }[]
  onPick: (id: string) => void
}) {
  return (
    <Popover
      button={(open, toggle) => (
        <BarButton active={open} onClick={toggle} icon={<Plus className="size-4" aria-hidden />}>
          Filter
        </BarButton>
      )}
    >
      {(close) => (
        <ul className="grid gap-0.5 text-sm">
          {options.length === 0 && (
            <li className="px-2 py-2 text-muted">Every filter is in use.</li>
          )}
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => (onPick(o.id), close())}
                className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-2 text-left hover:bg-surface-2"
              >
                {o.label}
                {o.hint && <span className="text-xs text-muted">{o.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  )
}

/** A two-or-more way switch (Values / Percentiles, Level / A–Z). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <span
      className="inline-flex rounded-lg border border-border p-0.5 text-sm"
      role="group"
      aria-label={label}
    >
      {options.map(([k, text]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={clsx(
            'min-h-9 rounded-md px-3',
            value === k ? 'bg-surface-2 text-text' : 'text-muted hover:text-text',
          )}
        >
          {text}
        </button>
      ))}
    </span>
  )
}

/** A switch with its name, for menus (Hide my club, Weigh by level…). */
export function MenuToggle({
  checked,
  onChange,
  children,
  hint,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="flex min-h-10 items-start gap-3 py-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="grid gap-0.5 leading-5">
        <span>{children}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </span>
    </label>
  )
}

export interface FilterDef {
  id: string
  label: string
  active: boolean
  summary: string
  clear: () => void
  editor: ReactNode
  wide?: boolean
}

/**
 * Every filter of a list. Wider screens: all of them as chips (set or not), each opening its
 * own panel. Phones: one "Filters" button opening one sheet with every filter, and the ones set
 * as chips (tap: the sheet at that filter; ×: remove it). `count` ("214 players") is shown on
 * the sheet's button that closes it.
 */
export function FilterChips({ filters, count }: { filters: FilterDef[]; count?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const [sheet, setSheet] = useState<string | null>(null)
  const set = filters.filter((f) => f.active)
  const clearAll = () => set.forEach((f) => f.clear())
  const clearAllButton = (className: string) =>
    set.length > 0 && (
      <button
        type="button"
        onClick={clearAll}
        className={clsx('min-h-9 px-2 text-sm text-muted hover:text-text', className)}
      >
        Clear all
      </button>
    )
  return (
    <>
      {/* Phones */}
      <div className="flex flex-wrap items-center gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setSheet('')}
          className={clsx(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm',
            set.length ? 'border-accent/50 bg-accent/10 text-text' : 'border-border text-muted',
          )}
        >
          Filters{set.length ? ` (${set.length})` : ''}
          <ChevronDown className="size-3.5" aria-hidden />
        </button>
        {set.map((f) => (
          <span
            key={f.id}
            className="inline-flex min-h-9 max-w-full items-center rounded-full border border-accent/50 bg-accent/10 text-sm"
          >
            <button
              type="button"
              onClick={() => setSheet(f.id)}
              className="min-w-0 truncate py-1 pr-1 pl-3"
            >
              <span className="text-muted">{f.label}</span>
              <span className="ml-1.5">{f.summary}</span>
            </button>
            <button
              type="button"
              aria-label={`Remove ${f.label}`}
              onClick={f.clear}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-text"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {clearAllButton('')}
      </div>
      {sheet !== null && (
        <FilterSheet
          filters={filters}
          at={sheet}
          count={count}
          clearAll={set.length ? clearAll : undefined}
          onClose={() => setSheet(null)}
        />
      )}
      {/* Wider screens */}
      <div className="hidden flex-wrap items-center gap-2 md:flex">
        {filters.map((f) => (
          <FilterChip
            key={f.id}
            label={f.label}
            summary={f.active ? f.summary : null}
            wide={f.wide}
            open={open === f.id}
            onOpen={(o) => setOpen(o ? f.id : null)}
            onClear={f.clear}
          >
            {f.editor}
          </FilterChip>
        ))}
        {clearAllButton('')}
      </div>
    </>
  )
}

/** Phones: every filter in one sheet from the bottom, opened at `at` (a filter id, or the top). */
function FilterSheet({
  filters,
  at,
  count,
  clearAll,
  onClose,
}: {
  filters: FilterDef[]
  at: string
  count?: string
  clearAll?: () => void
  onClose: () => void
}) {
  useBackCloses(true, onClose)
  const { sheet, handlers } = useSwipeDown(onClose)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (at) body.current?.querySelector(`[data-filter="${at}"]`)?.scrollIntoView()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="md:hidden">
      <div className="fixed inset-0 z-30 bg-black/50" aria-hidden onClick={onClose} />
      <div
        ref={sheet}
        role="dialog"
        aria-label="Filters"
        className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col rounded-t-2xl border border-border bg-surface shadow-2xl shadow-black/50"
      >
        <SheetTop
          title="Filters"
          onClose={onClose}
          handlers={handlers}
          className="rounded-t-2xl border-b border-border px-3"
          actions={
            clearAll && (
              <button
                type="button"
                onClick={clearAll}
                className="min-h-10 px-2 text-sm text-muted hover:text-text"
              >
                Clear all
              </button>
            )
          }
        />
        <div
          ref={body}
          className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain px-3"
        >
          {filters.map((f) => (
            <section key={f.id} data-filter={f.id} className="grid scroll-mt-2 gap-3 py-4">
              <div className="flex min-h-6 items-center gap-2">
                <h3 className="flex-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  {f.label}
                </h3>
                {f.active && (
                  <button type="button" onClick={f.clear} className="text-xs text-accent">
                    Reset
                  </button>
                )}
              </div>
              {f.editor}
            </section>
          ))}
        </div>
        <div className="border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 w-full rounded-lg bg-accent px-4 text-sm font-semibold text-bg"
          >
            {count ? `Show ${count}` : 'Done'}
          </button>
        </div>
      </div>
    </div>
  )
}
