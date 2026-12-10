import { clsx } from 'clsx'
import type { ComponentType, ReactNode } from 'react'
import { Upload } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { InfoTip } from './ChartFrame'
import { sections } from './nav'

/**
 * Page title. `info` (what the page is for) sits behind an (i); `count` (how many rows
 * the page lists) is a small number beside the title, not a line of its own.
 */
export function PageHeader({
  title,
  info,
  count,
  actions,
  after,
}: {
  title: string
  info?: ReactNode
  count?: ReactNode
  actions?: ReactNode
  /** Next to the title on the same row (wraps under it on phones). */
  after?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <SectionIcon />
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          {count !== undefined && count !== null && (
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">
              {count}
            </span>
          )}
          {info && <InfoTip text={info} label={`About ${title}`} />}
        </div>
        {after}
      </div>
      {actions}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={clsx('card p-4', className)}>{children}</section>
}

/** Colour of a stat tile's icon and glow. */
const TONE = {
  green: { glow: 'bg-emerald-500/20', icon: 'bg-emerald-500/15 text-emerald-300' },
  sky: { glow: 'bg-sky-500/20', icon: 'bg-sky-500/15 text-sky-300' },
  violet: { glow: 'bg-violet-500/20', icon: 'bg-violet-500/15 text-violet-300' },
  amber: { glow: 'bg-amber-500/20', icon: 'bg-amber-500/15 text-amber-300' },
  red: { glow: 'bg-red-500/20', icon: 'bg-red-500/15 text-red-300' },
  slate: { glow: 'bg-slate-400/10', icon: 'bg-slate-400/10 text-slate-300' },
} as const

/** A headline number: big value, small label, an icon in its colour and a soft glow. */
export function Stat({
  label,
  value,
  icon: Icon,
  tone = 'slate',
  sub,
}: {
  label: string
  value: ReactNode
  icon?: ComponentType<{ className?: string }>
  tone?: keyof typeof TONE
  sub?: ReactNode
}) {
  const t = TONE[tone]
  return (
    <section className="relative overflow-hidden card p-4">
      <span
        className={clsx(
          'pointer-events-none absolute -top-10 -right-10 size-28 rounded-full blur-2xl',
          t.glow,
        )}
        aria-hidden
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">{label}</p>
        {Icon && (
          <span className={clsx('grid size-8 shrink-0 place-items-center rounded-lg', t.icon)}>
            <Icon className="size-4" />
          </span>
        )}
      </div>
      <p className="relative mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{value}</p>
      {sub && <p className="relative mt-0.5 text-xs text-muted">{sub}</p>}
    </section>
  )
}

export function Placeholder({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="border-dashed text-center text-sm text-muted">
      <div className="flex flex-col items-center gap-3 py-8">
        <SectionIcon big />
        <p className="max-w-xl text-balance">{children}</p>
        {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
      </div>
    </Card>
  )
}

/** The way out of an empty page: a button to the Import page. */
export function ImportButton({ label = 'Import your save' }: { label?: string }) {
  return (
    <Link
      to="/import"
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-bg transition-colors hover:bg-accent-strong"
    >
      <Upload className="size-4" aria-hidden />
      {label}
    </Link>
  )
}

/** Each section's colour, for the icon beside its page title. */
const SECTION_TONE: Record<string, string> = {
  '/': 'from-emerald-400/30 text-emerald-300',
  '/notes': 'from-yellow-400/30 text-yellow-300',
  '/squad': 'from-emerald-400/30 text-emerald-300',
  '/tactics': 'from-amber-400/30 text-amber-300',
  '/training': 'from-rose-400/30 text-rose-300',
  '/development': 'from-lime-400/30 text-lime-300',
  '/compare': 'from-sky-400/30 text-sky-300',
  '/staff': 'from-teal-400/30 text-teal-300',
  '/scouting': 'from-cyan-400/30 text-cyan-300',
  '/world': 'from-sky-400/30 text-sky-300',
  '/world-staff': 'from-teal-400/30 text-teal-300',
  '/competitions': 'from-violet-400/30 text-violet-300',
  '/achievements': 'from-amber-400/30 text-amber-300',
  '/careers': 'from-indigo-400/30 text-indigo-300',
  '/import': 'from-sky-400/30 text-sky-300',
  '/check': 'from-orange-400/30 text-orange-300',
  '/explain': 'from-yellow-400/30 text-yellow-300',
  '/settings': 'from-slate-300/25 text-slate-200',
}

/** The current section's icon in a small glowing tile (from the page's address). */
function SectionIcon({ big }: { big?: boolean }) {
  const { pathname } = useLocation()
  const section = sections
    .filter((s) => (s.to === '/' ? pathname === '/' : pathname.startsWith(s.to)))
    .sort((a, b) => b.to.length - a.to.length)[0]
  if (!section) return null
  const Icon = section.icon
  return (
    <span
      className={clsx(
        'grid shrink-0 place-items-center bg-gradient-to-br to-transparent ring-1 ring-white/10',
        big ? 'size-14 rounded-2xl opacity-80' : 'size-10 rounded-xl',
        SECTION_TONE[section.to] ?? 'from-accent/30 text-accent',
      )}
      aria-hidden
    >
      <Icon className={big ? 'size-7' : 'size-5'} />
    </span>
  )
}
