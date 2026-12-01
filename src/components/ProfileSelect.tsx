import { useConfig } from '../lib/config'

/** Picks a stat profile (Settings > Stat profiles): positions first, then roles. */
export function ProfileSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (id: string) => void
}) {
  const { statProfiles } = useConfig()
  return (
    <select
      aria-label="Stat profile"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-9 max-w-full min-w-0 rounded-lg border border-border bg-surface-2 px-2 text-sm font-normal"
    >
      {(['position', 'role'] as const).map((kind) => (
        <optgroup key={kind} label={kind === 'position' ? 'Positions' : 'Roles'}>
          {statProfiles
            .filter((p) => p.kind === kind)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  )
}
