import { clsx } from 'clsx'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Crest } from '../components/Crest'
import { Button } from '../components/form'
import { Card, PageHeader } from '../components/ui'
import { useCareer } from '../lib/career'
import { CareerEdit } from './CareerEdit'
import { CareerForm } from './CareerForm'

export function Careers() {
  const { careers, current, setCurrentId } = useCareer()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <>
      <PageHeader
        title="Careers"
        actions={!adding && <Button onClick={() => setAdding(true)}>New career</Button>}
      />
      {adding && (
        <Card className="mb-4">
          <h2 className="mb-3 font-semibold">New career</h2>
          <CareerForm onDone={() => setAdding(false)} />
        </Card>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {careers.map((c) =>
          editing === c.id ? (
            <li key={c.id} className="sm:col-span-2 xl:col-span-3">
              <Card>
                <h2 className="mb-4 font-semibold">Edit {c.name}</h2>
                <CareerEdit career={c} onDone={() => setEditing(null)} />
              </Card>
            </li>
          ) : (
            <li key={c.id} className="relative">
              <button
                type="button"
                onClick={() => setCurrentId(c.id)}
                aria-current={c.id === current?.id}
                className={clsx(
                  'relative flex w-full items-center gap-4 overflow-hidden card p-5 pr-14 text-left transition-colors',
                  c.id === current?.id ? 'border-accent/70' : 'hover:border-accent/40',
                )}
              >
                {c.id === current?.id && (
                  <span
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.16),transparent_60%)]"
                    aria-hidden
                  />
                )}
                <Crest
                  url={c.crest_url}
                  className="relative size-16 drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]"
                />
                <span className="relative min-w-0">
                  {c.id === current?.id && (
                    <span className="mb-0.5 block text-[10px] font-semibold tracking-widest text-accent uppercase">
                      Current career
                    </span>
                  )}
                  <span className="block text-lg font-bold">{c.name}</span>
                  <span className="block text-sm text-accent">{c.club}</span>
                  <span className="block text-xs text-muted">
                    {[c.nation, [c.start_season, c.current_season].filter(Boolean).join(' → ')]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`Edit ${c.name}`}
                onClick={() => setEditing(c.id)}
                className="absolute top-2 right-2 grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
              >
                <Pencil className="size-4" aria-hidden />
              </button>
            </li>
          ),
        )}
      </ul>
    </>
  )
}
