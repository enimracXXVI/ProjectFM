import { TextInput } from '../../components/TextInput'
import { clsx } from 'clsx'
import { Card } from '../../components/ui'
import { field, next, formationOf } from './shared'
import type { Assistant } from './useTacticAssistant'

export function SaveStep({ a }: { a: Assistant }) {
  const {
    idea,
    pick,
    slots,
    mentality,
    name,
    setName,
    saving,
    error,
    grade,
    ideaOn,
    squadOn,
    conflicts,
    playerOn,
    save,
  } = a
  if (!pick) return null
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">Save the tactic</h2>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">Name</span>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} className={field} />
      </label>
      <p className="text-sm text-muted">
        {idea?.name} · {mentality} · {formationOf(slots)} · team fit {grade.team ?? '–'} ·{' '}
        {ideaOn.length + squadOn.length} team and {playerOn.length} player instructions
        {grade.fits.some((f) => f.outOfPosition) &&
          ` · out of position: ${grade.fits
            .filter((f) => f.outOfPosition)
            .map((f) => f.player?.name)
            .join(', ')}`}
      </p>
      {conflicts.length > 0 && (
        <p className="text-sm text-red-300">
          {conflicts.length} team instruction{conflicts.length > 1 ? 's do' : ' does'} not fit
          together (see Team instructions).
        </p>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className={clsx(next, 'disabled:opacity-50')}
        >
          {saving ? 'Saving…' : 'Save tactic'}
        </button>
      </div>
    </Card>
  )
}
