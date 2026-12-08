import { useMemo } from 'react'
import { useConfig } from '../../lib/config'
import { suggestFocuses } from '../../training/suggest'
import { InfoTip } from '../ChartFrame'
import { FocusSuggestionList, SuggestionRoles } from '../FocusSuggestion'
import { heading, type ProfileData } from './shared'

/** The individual training focus suggested for him, for any player (squad or world). */
export function ProfileFocus({ data }: { data: ProfileData }) {
  const config = useConfig()
  const { roles, helping } = useMemo(
    () =>
      suggestFocuses(
        { attributes: data.attributes, positions: data.positions, extra: data.extra },
        config,
      ),
    [data.attributes, data.positions, data.extra, config],
  )
  if (!roles.length) return null
  return (
    <div className="grid gap-1">
      <p className={`${heading} flex items-center gap-1`}>
        Training focus
        <InfoTip
          label="How the focus is suggested"
          text="For the roles he trains in and out of possession (from your last import), else his best natural role in each phase. Each focus is scored on the role attributes it works on: room to grow (20 minus his value), key attributes twice, averaged over all the attributes the focus works on, so focuses wasting work on attributes he doesn't need rank lower. Focuses and roles are editable in Settings."
        />
      </p>
      <p className="text-xs text-muted">
        For <SuggestionRoles roles={roles} />
      </p>
      {helping.length ? (
        <div className="-mx-3">
          <FocusSuggestionList rows={helping.slice(0, 3)} />
        </div>
      ) : (
        <p className="text-sm text-muted">No focus works on these roles&apos; attributes.</p>
      )}
    </div>
  )
}
