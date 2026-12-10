import { InfoTip } from '../components/ChartFrame'
import { SearchInput } from '../components/TextInput'
import { clsx } from 'clsx'
import {
  Binoculars,
  ChevronDown,
  ChevronRight,
  Database,
  Dumbbell,
  Shirt,
  Smartphone,
  Upload,
  UserSearch,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, ErrorText, Field } from '../components/form'
import { Card, PageHeader } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useConfig } from '../lib/config'
import { useChecks } from '../lib/useChecks'
import { useSaveConfig } from '../lib/useSaveConfig'
import { setPassword, signOut } from '../lib/authActions'
import { SETTINGS_GROUPS, type SettingsGroup } from './settings/sections'

/** Each settings group's icon and colour. */
const GROUP_ICON: Record<string, [LucideIcon, string]> = {
  'Import and help': [Upload, 'bg-sky-500/15 text-sky-300'],
  App: [Smartphone, 'bg-violet-500/15 text-violet-300'],
  Players: [Users, 'bg-emerald-500/15 text-emerald-300'],
  'Roles and tactics': [Shirt, 'bg-amber-500/15 text-amber-300'],
  Training: [Dumbbell, 'bg-rose-500/15 text-rose-300'],
  'Staff and scouting': [Binoculars, 'bg-teal-500/15 text-teal-300'],
  'Player details': [UserSearch, 'bg-emerald-500/15 text-emerald-300'],
  'Tactic assistant': [Wand2, 'bg-amber-500/15 text-amber-300'],
  'FM game data': [Database, 'bg-slate-400/15 text-slate-300'],
}

/** Cards in balanced columns (reading order down each column): 1 on phones, 2, then 3. */
const COLUMNS = 'gap-4 md:columns-2 xl:columns-3 [&>*]:mb-4 [&>*]:break-inside-avoid'

export function SettingsPage() {
  const checks = useChecks()
  const { session } = useAuth()
  const [password, setValue] = useState('')
  const [confirm, setConfirm] = useState('')
  const [query, setQuery] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const q = query.trim().toLowerCase()
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: unknown }>({})

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== confirm) return setState({ error: new Error('Passwords do not match.') })
    setState({ busy: true })
    try {
      await setPassword(password)
      setState({ done: true })
      setValue('')
      setConfirm('')
    } catch (error) {
      setState({ error })
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        after={
          <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 sm:w-auto sm:flex-nowrap">
            <SearchInput
              placeholder="Find a setting"
              aria-label="Find a setting"
              value={query}
              onSearch={setQuery}
              className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-base sm:w-64 md:text-sm"
            />
            <Link
              to="/settings/guide"
              className="shrink-0 text-sm font-semibold whitespace-nowrap text-accent"
            >
              What is each setting for?
            </Link>
          </div>
        }
        actions={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 text-sm">
              <span className="text-muted">Signed in as </span>
              <span className="font-medium break-all">{session?.user.email}</span>
            </span>
            <Button variant="ghost" onClick={() => setPasswordOpen(true)}>
              Change password
            </Button>
            <Button variant="ghost" onClick={() => signOut()}>
              Sign out
            </Button>
          </div>
        }
      />
      {passwordOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change password"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onClick={() => setPasswordOpen(false)}
        >
          <form
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            className="grid w-full max-w-sm gap-3 card p-4 shadow-2xl"
          >
            <h2 className="font-semibold">Change password</h2>
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setValue(e.target.value)}
            />
            <Field
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={state.busy}>
                {state.busy ? 'Saving…' : 'Save password'}
              </Button>
              <Button variant="ghost" onClick={() => setPasswordOpen(false)}>
                Close
              </Button>
            </div>
            {state.done && <p className="text-sm text-accent">Password saved.</p>}
            <ErrorText error={state.error} />
          </form>
        </div>
      )}
      {/* Cards flow into columns side by side on wide screens, in reading order */}
      <div className={COLUMNS}>
        <HiddenValuesCard />

        {SETTINGS_GROUPS.filter((g) => !g.advanced).map((g) => (
          <GroupCard key={g.title} group={g} q={q} checksTotal={checks.total} />
        ))}
      </div>

      {/* Rarely changed pages: closed until opened, open while searching */}
      <details
        open={advancedOpen || !!q}
        onToggle={(e) => !q && setAdvancedOpen(e.currentTarget.open)}
        className="group mt-2 [&_summary::-webkit-details-marker]:hidden"
      >
        <summary className="mb-4 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-muted select-none hover:text-text">
          <ChevronDown
            className="size-4 -rotate-90 transition-transform group-open:rotate-0"
            aria-hidden
          />
          Advanced and FM reference
          <span className="font-normal">
            · traits, tactic assistant, training, FM codes and names
          </span>
        </summary>
        <div className={COLUMNS}>
          {SETTINGS_GROUPS.filter((g) => g.advanced).map((g) => (
            <GroupCard key={g.title} group={g} q={q} checksTotal={checks.total} />
          ))}
        </div>
      </details>
    </>
  )
}

/** One settings group: its icon, title and pages (only those matching the search). */
function GroupCard({
  group: g,
  q,
  checksTotal,
}: {
  group: SettingsGroup
  q: string
  checksTotal: number
}) {
  const items = g.items.filter(
    (it) => !q || `${g.title} ${it.label} ${it.hint} ${it.about}`.toLowerCase().includes(q),
  )
  if (!items.length) return null
  return (
    <Card>
      <h2 className="mb-2 flex items-center gap-2.5 font-semibold">
        {GROUP_ICON[g.title] && (
          <span
            className={clsx(
              'grid size-8 shrink-0 place-items-center rounded-lg',
              GROUP_ICON[g.title][1],
            )}
          >
            {(() => {
              const Icon = GROUP_ICON[g.title][0]
              return <Icon className="size-4" aria-hidden />
            })()}
          </span>
        )}
        {g.title}
        {g.intro && <InfoTip text={g.intro} />}
      </h2>
      <ul className="grid">
        {items.map((it) => (
          <li key={it.to}>
            <Link
              to={it.to}
              className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 hover:bg-surface-2"
            >
              <span className="flex-1">
                <span className="block text-sm font-medium">
                  {it.to === '/check' && checksTotal ? `${it.label} (${checksTotal})` : it.label}
                </span>
                <span className="block text-xs text-muted">{it.hint}</span>
              </span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function HiddenValuesCard() {
  const { showHidden } = useConfig()
  const { save } = useSaveConfig('showHidden')
  return (
    <Card>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5"
          checked={showHidden}
          disabled={save.isPending}
          onChange={(e) => save.mutate(e.target.checked)}
        />
        <span>
          <span className="block font-semibold">Show hidden values</span>
          <span className="block text-sm text-muted">
            CA/PA, hidden attributes (consistency, injury proneness…) and the personality values
            behind each personality. FM keeps these hidden; leave off to see only what the game
            shows.
          </span>
        </span>
      </label>
      <ErrorText error={save.error} />
    </Card>
  )
}
