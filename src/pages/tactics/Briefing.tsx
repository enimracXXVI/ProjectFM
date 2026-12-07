import { clsx } from 'clsx'
import { useState } from 'react'
import type { PlayerRow } from '../../data/db'
import { scoreTextColor } from '../../lib/attributes'
import { attributeLabel } from '../../data/config'
import { useConfig } from '../../lib/config'
import type { TacticRow } from '../../tactics/types'
import { briefingText, buildBriefing } from '../../tactics/briefing'
import { Section } from './parts'

/** The tactic in words: changed instructions, each position's job and who does it. */
export function BriefingSection({
  tactic,
  squad,
  open,
  onToggle,
}: {
  tactic: TacticRow
  squad: PlayerRow[]
  open: boolean
  onToggle: () => void
}) {
  const config = useConfig()
  const [copied, setCopied] = useState(false)
  const b = buildBriefing(tactic, squad, config)
  const copy = async () => {
    await navigator.clipboard.writeText(briefingText(b))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const list = (items: string[]) =>
    items.length ? (
      <ul className="grid gap-0.5 text-sm">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted">All standard</p>
    )
  return (
    <Section
      title="Briefing"
      open={open}
      onToggle={onToggle}
      aside={
        <button type="button" onClick={copy} className="min-h-9 px-2 text-sm text-accent">
          {copied ? 'Copied' : 'Copy'}
        </button>
      }
    >
      <p className="text-sm">
        <span className="font-semibold">{b.title}</span>
        <span className="block text-muted">{b.shape}</span>
      </p>
      {b.watch.length > 0 && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-2">
          <p className="mb-1 text-xs font-semibold text-amber-200">Watch</p>
          <ul className="grid gap-0.5 text-sm text-amber-100">
            {b.watch.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs text-muted">Team instructions in possession</p>
          {list(b.team.ip)}
        </div>
        <div>
          <p className="mb-1 text-xs text-muted">Team instructions out of possession</p>
          {list(b.team.oop)}
        </div>
      </div>
      <ul className="grid gap-2">
        {b.slots.map((s, i) => (
          <li key={i} className="rounded-lg bg-surface-2/60 p-2 text-sm">
            <p className="flex items-baseline gap-2">
              <span className="font-semibold">{s.where}</span>
              <span className="ml-auto truncate">
                {s.player ?? '–'}
                {s.fit !== null && (
                  <span className={clsx('ml-1 font-semibold', scoreTextColor(s.fit))}>{s.fit}</span>
                )}
              </span>
            </p>
            <p className="text-muted">{s.roles}</p>
            {s.instructions.length > 0 && (
              <p className="mt-0.5 text-xs text-muted">{s.instructions.join(' · ')}</p>
            )}
            {s.weakest.length > 0 && (
              <p className="mt-0.5 text-xs">
                <span className="text-muted">Weakest key attributes: </span>
                {s.weakest.map(([k, v]) => `${attributeLabel(config, k)} ${v}`).join(', ')}
              </p>
            )}
            <p className="mt-0.5 text-xs text-muted">Cover: {s.cover ?? 'none'}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}
