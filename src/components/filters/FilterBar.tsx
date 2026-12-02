import { clsx } from 'clsx'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * A button that opens a panel under it (a sheet from the bottom on phones). Closes on a
 * click outside or Escape. `open`/`onOpen` let the caller open it (a filter just added).
 */
export function Popover({
  button,
  children,
  open: openProp,
  onOpen,
  align = 'left',
  wide = false,
  className,
}: {
  button: (open: boolean, toggle: () => void) => ReactNode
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
  return (
    <div ref={box} className={clsx('relative', className)}>
      {button(open, () => set(!open))}
      {open && (
        <>
          <div className="fixed inset-0 z-30 bg-black/50 md:hidden" aria-hidden />
          <div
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
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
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
 * Every filter of a list as chips: on wider screens all of them (set or not); on phones only
 * the ones set, with "Filters" to show the rest. Clear all at the end.
 */
export function FilterChips({ filters }: { filters: FilterDef[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const set = filters.filter((f) => f.active).length
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setAll(!all)}
        aria-expanded={all}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-sm text-muted md:hidden"
      >
        Filters{set ? ` (${set})` : ''}
        <ChevronDown
          className={clsx('size-3.5 transition-transform', all && 'rotate-180')}
          aria-hidden
        />
      </button>
      {filters.map((f) => (
        <FilterChip
          key={f.id}
          label={f.label}
          summary={f.active ? f.summary : null}
          wide={f.wide}
          open={open === f.id}
          onOpen={(o) => setOpen(o ? f.id : null)}
          onClear={f.clear}
          className={f.active || all ? undefined : 'hidden md:block'}
        >
          {f.editor}
        </FilterChip>
      ))}
      {set > 0 && (
        <button
          type="button"
          onClick={() => filters.forEach((f) => f.active && f.clear())}
          className="min-h-9 px-2 text-sm text-muted hover:text-text"
        >
          Clear all
        </button>
      )}
    </div>
  )
}
