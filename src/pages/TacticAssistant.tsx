import { useTacticAssistant } from './assistant/useTacticAssistant'
import { IdeaStep } from './assistant/IdeaStep'
import { PlayersStep } from './assistant/PlayersStep'
import { RolesStep } from './assistant/RolesStep'
import { SaveStep } from './assistant/SaveStep'
import { ShapeStep } from './assistant/ShapeStep'
import { TeamStep } from './assistant/TeamStep'
import { clsx } from 'clsx'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader, ImportButton, Placeholder } from '../components/ui'
import { STEPS } from './assistant/shared'

/**
 * Tactic assistant: starts from a game idea (what the team wants to do), checks the squad
 * against it, builds the shape, XI and roles the idea needs, then the team instructions that
 * go together, adjusted to the players, and player instructions from each player.
 */
export function TacticAssistant() {
  const a = useTacticAssistant()
  const { isPending, squad, step, setStep, reached } = a
  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (!squad.length)
    return (
      <Placeholder action={<ImportButton />}>
        Import your save first: the assistant builds from your squad.
      </Placeholder>
    )

  return (
    <>
      <Link
        to="/tactics"
        className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Tactics
      </Link>
      <PageHeader
        title="Tactic assistant"
        info="Start from how you want to play. The assistant checks your squad against it, builds the shapes, XI and roles that idea needs, then team instructions that go together and player instructions for each player. Everything stays editable afterwards on the Tactics page."
      />
      <ol className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {STEPS.map(([s, label], i) => (
          <li key={s}>
            <button
              type="button"
              disabled={i > reached}
              onClick={() => setStep(s)}
              className={clsx(
                'min-h-9 rounded-full border px-3',
                s === step
                  ? 'border-accent bg-accent/15 text-accent'
                  : i <= reached
                    ? 'border-border text-text'
                    : 'border-border text-muted',
              )}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      {step === 'idea' && <IdeaStep a={a} />}

      {step === 'shape' && <ShapeStep a={a} />}

      {step === 'roles' && <RolesStep a={a} />}

      {step === 'team' && <TeamStep a={a} />}

      {step === 'players' && <PlayersStep a={a} />}

      {step === 'save' && <SaveStep a={a} />}
    </>
  )
}
