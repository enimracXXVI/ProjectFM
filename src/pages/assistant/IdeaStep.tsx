import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { PickList } from '../../components/PickList'
import { Card } from '../../components/ui'
import { scoreTextColor } from '../../lib/attributes'
import { LINE_NAMES } from '../../tactics/ideas'
import { next, VERDICT, r1 } from './shared'
import { Tag } from './parts'
import type { Assistant } from './useTacticAssistant'

export function IdeaStep({ a }: { a: Assistant }) {
  const { squad, idea, setIdea, mustPlay, setMustPlay, checks, build, byId, chosenCheck } = a
  return (
    <Card className="grid gap-4">
      <section className="grid gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          How do you want to play? <Tag fm={false} />
        </h2>
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {checks.map(({ idea: x, fit }) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => setIdea(x)}
                aria-pressed={idea?.id === x.id}
                className={clsx(
                  'grid h-full w-full content-start gap-1 rounded-xl border p-3 text-left',
                  idea?.id === x.id
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-surface hover:border-accent',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{x.name}</span>
                  <span className={clsx('font-semibold tabular-nums', scoreTextColor(fit))}>
                    {fit}
                  </span>
                </span>
                <span className="text-xs text-muted">{x.about}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {idea && chosenCheck && (
        <section className="grid gap-2">
          <h2 className="font-semibold">Your squad for {idea.name}</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {chosenCheck.checks.map((c, k) => (
              <li key={k} className="grid gap-1 rounded-lg border border-border p-3 text-sm">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-semibold">
                    {c.need.lines.map((l) => LINE_NAMES[l]).join(', ')}
                  </span>
                  <span className={clsx('shrink-0 font-semibold', VERDICT[c.verdict])}>
                    {c.verdict === 'good' ? 'Good' : c.verdict === 'fair' ? 'Fair' : 'Weak'}{' '}
                    {r1(c.value)}
                  </span>
                </span>
                <span className="text-xs text-muted">
                  {c.need.attributes.join(', ')}. {c.need.why}
                </span>
                <span className="text-xs">
                  {c.best.length
                    ? `Best: ${c.best.map((b) => `${b.player.name} ${r1(b.value)}`).join(', ')}`
                    : 'Nobody in the squad plays here.'}
                </span>
              </li>
            ))}
          </ul>
          {chosenCheck.checks.some((c) => c.verdict === 'weak') && (
            <p className="text-sm text-amber-300">
              Weak lines are where this idea will struggle: a target for the transfer window, or a
              reason to pick another idea.
            </p>
          )}
        </section>
      )}

      <section className="grid gap-2">
        <h2 className="font-semibold">Players who must play (optional)</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {mustPlay.map((id) => (
            <span
              key={id}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border pr-1 pl-3 text-sm"
            >
              {byId(id)?.name}
              <button
                type="button"
                aria-label={`Remove ${byId(id)?.name}`}
                onClick={() => setMustPlay(mustPlay.filter((x) => x !== id))}
                className="grid size-7 place-items-center rounded-full text-muted hover:text-red-400"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
          {mustPlay.length < 11 && (
            <div className="w-64 max-w-full">
              <PickList
                value=""
                placeholder="Add a player"
                onChange={(id) => id && !mustPlay.includes(id) && setMustPlay([...mustPlay, id])}
                options={[...squad]
                  .filter((p) => !mustPlay.includes(p.id))
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => ({ value: p.id, label: p.name, group: p.positions ?? '' }))}
              />
            </div>
          )}
        </div>
      </section>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!idea}
          onClick={build}
          className={clsx(next, 'disabled:opacity-40')}
        >
          {idea ? `Build ${idea.name}` : 'Pick an idea first'}
        </button>
      </div>
    </Card>
  )
}
