import { clsx } from 'clsx'
import { useState } from 'react'
import type { RoleDef } from '../data/roles'
import { useConfig } from '../lib/config'

/** FM's description of the role and its tags (tap a tag for what it means). */
export function RoleAbout({ role, full }: { role: RoleDef; full?: boolean }) {
  const config = useConfig()
  const [tag, setTag] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-1.5 text-xs">
      {!!role.tags?.length && (
        <div className="flex flex-wrap gap-1">
          {role.tags
            .map((t) => t.trim())
            .filter(Boolean)
            .map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tag === t}
                onClick={() => setTag(tag === t ? null : t)}
                className={clsx(
                  'min-h-7 rounded-full border px-2.5',
                  tag === t ? 'border-accent text-accent' : 'border-border text-muted',
                )}
              >
                {t}
              </button>
            ))}
        </div>
      )}
      {tag && config.fmCodes.roleTags[tag] && (
        <p className="rounded-lg bg-surface-2/60 p-2 text-muted">{config.fmCodes.roleTags[tag]}</p>
      )}
      {role.about && full && <p className="leading-relaxed text-muted">{role.about}</p>}
      {role.about && !full && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={clsx('text-left text-muted hover:text-text', !open && 'line-clamp-2')}
        >
          {role.about}
        </button>
      )}
    </div>
  )
}
