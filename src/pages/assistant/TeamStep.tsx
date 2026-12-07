import { Card } from '../../components/ui'
import { field, next, toggle } from './shared'
import { Tag, Tip } from './parts'
import type { Assistant } from './useTacticAssistant'

export function TeamStep({ a }: { a: Assistant }) {
  const {
    config,
    setStep,
    idea,
    pick,
    mentality,
    setMentality,
    offIdea,
    setOffIdea,
    offTeam,
    setOffTeam,
    ideaItems,
    squadAgainst,
    squadOpen,
    squadClash,
    conflicts,
  } = a
  if (!(pick && idea)) return null
  return (
    <Card className="grid gap-4">
      <label className="grid max-w-xs gap-1 text-sm">
        <span className="text-muted">
          Mentality ({idea.name} suggests {idea.mentality})
        </span>
        <select value={mentality} onChange={(e) => setMentality(e.target.value)} className={field}>
          {config.fmCodes.mentalities.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>

      <section className="grid gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          What {idea.name} asks for <Tag fm={false} />
        </h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {ideaItems.map((t) => (
            <Tip
              key={t.instruction}
              on={!offIdea.has(t.instruction)}
              onToggle={(on) => setOffIdea(toggle(offIdea, t.instruction, !on))}
              title={`${t.instruction}: ${t.to}`}
              text={t.why}
            />
          ))}
        </ul>
        {squadAgainst.map((t) => (
          <p key={t.rule} className="text-sm text-amber-300">
            Your players: {t.instruction} would be {t.to}, not {t.from}. {t.why} Keep it in mind, or
            untick the idea&apos;s choice above.
          </p>
        ))}
      </section>

      <section className="grid gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          From your players <Tag fm={false} />
        </h2>
        {squadOpen.length === 0 ? (
          <p className="text-sm text-muted">Nothing to add.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {squadOpen.map((t) => (
              <Tip
                key={t.rule}
                on={!offTeam.has(t.rule)}
                onToggle={(on) => setOffTeam(toggle(offTeam, t.rule, !on))}
                title={`${t.instruction}: ${t.from} → ${t.to}`}
                text={`${t.name}. ${t.why}`}
              />
            ))}
          </ul>
        )}
        {squadClash.map(({ tip, text }) => (
          <p key={tip.rule} className="text-sm text-muted">
            Left out: {tip.instruction} {tip.to} ({tip.why}) would not fit the idea. {text}
          </p>
        ))}
      </section>

      {conflicts.length > 0 && (
        <ul className="grid gap-1 rounded-lg border border-red-400/40 p-2 text-sm text-red-300">
          {conflicts.map((x) => (
            <li key={x.id}>Does not fit together: {x.text}</li>
          ))}
        </ul>
      )}
      <div className="flex justify-end">
        <button type="button" onClick={() => setStep('players')} className={next}>
          Next: player instructions
        </button>
      </div>
    </Card>
  )
}
