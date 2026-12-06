import { InfoTip } from '../../components/ChartFrame'
import { FLOOR_MINUTES } from '../../world/regulars'
import { TextInput } from '../../components/TextInput'
import { useState } from 'react'
import { SettingsSection } from '../../components/SettingsSection'
import { SettingsShell } from '../../components/SettingsShell'
import { useConfig } from '../../lib/config'
import { useSaveConfig } from '../../lib/useSaveConfig'
import { WARNING_RULES, type RoleWarning } from '../../tactics/warnings'

const input =
  'min-h-11 w-28 rounded-lg border border-border bg-surface-2 px-3 text-base tabular-nums md:text-sm'

/** Settings for the Tactics page: the briefing's low-fit threshold, the position rating to play. */
export function TacticsSettings() {
  const { briefingLowFit, positionMin } = useConfig()
  const lowFit = useSaveConfig('briefingLowFit')
  const minSave = useSaveConfig('positionMin')
  const stored = `${briefingLowFit}|${positionMin}`
  const [value, setValue] = useState(String(briefingLowFit))
  const [min, setMin] = useState(String(positionMin))
  const [prev, setPrev] = useState(stored)
  if (prev !== stored) {
    setPrev(stored)
    setValue(String(briefingLowFit))
    setMin(String(positionMin))
  }
  const n = Number(value)
  const m = Number(min)
  const valid =
    value.trim() !== '' &&
    Number.isFinite(n) &&
    n >= 0 &&
    n <= 100 &&
    min.trim() !== '' &&
    Number.isInteger(m) &&
    m >= 1 &&
    m <= 20
  return (
    <SettingsShell
      title="Tactics"
      subtitle="How the Tactics page judges your tactic."
      dirty={valid && (n !== briefingLowFit || m !== positionMin)}
      saving={lowFit.save.isPending || minSave.save.isPending || lowFit.reset.isPending}
      saved={lowFit.save.isSuccess || minSave.save.isSuccess}
      error={lowFit.save.error ?? minSave.save.error ?? lowFit.reset.error ?? minSave.reset.error}
      onSave={() => {
        if (!valid) return
        if (n !== briefingLowFit) lowFit.save.mutate(n)
        if (m !== positionMin) minSave.save.mutate(m)
      }}
      onReset={() => {
        lowFit.reset.mutate()
        minSave.reset.mutate()
      }}
    >
      <SettingsSection id="tactics/briefing" title="Briefing" className="mb-4">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            Flag a player in the briefing&apos;s Watch list when his fit for the roles is below
            (0–100, the same score as Squad fit)
          </span>
          <TextInput
            type="number"
            min={0}
            max={100}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={input}
          />
        </label>
      </SettingsSection>
      <SettingsSection id="tactics/position-min" title="Picking players">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            A player can play a position when his FM rating there (1–20, from your save) is at least
            this. These players come first when you pick a player for a slot, on the Tactics page
            and in the tactic assistant. Players without ratings use the positions FM lists for
            them.
          </span>
          <TextInput
            type="number"
            min={1}
            max={20}
            value={min}
            onChange={(e) => setMin(e.target.value)}
            className={input}
          />
        </label>
      </SettingsSection>
    </SettingsShell>
  )
}

/** FM's role-combination warnings: on/off, limits and texts. */
export function RoleWarningsSettings() {
  const { roleWarnings } = useConfig()
  const { save, reset } = useSaveConfig('roleWarnings')
  const [form, setForm] = useState(roleWarnings)
  const [prev, setPrev] = useState(JSON.stringify(roleWarnings))
  if (prev !== JSON.stringify(roleWarnings)) {
    setPrev(JSON.stringify(roleWarnings))
    setForm(roleWarnings)
  }
  const update = (id: string, patch: Partial<RoleWarning>) =>
    setForm(form.map((w) => (w.id === id ? { ...w, ...patch } : w)))
  return (
    <SettingsShell
      title="Role warnings"
      subtitle="FM's own warnings about role combinations, shown in the briefing's Watch list. The texts are FM's; FM's files do not include the rules behind them, so each rule follows the warning's wording, and the limits are the app's."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate(form)}
      onReset={() => reset.mutate()}
    >
      <ul className="grid gap-3">
        {form.map((w) => (
          <li key={w.id} className="grid gap-2 rounded-lg border border-border p-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={w.on}
                onChange={(e) => update(w.id, { on: e.target.checked })}
                className="mt-1 size-4"
              />
              <span className="text-muted">{WARNING_RULES[w.id] ?? 'Rule'}</span>
            </label>
            {w.limit !== undefined && (
              <label className="flex items-center gap-2 text-sm text-muted">
                How many
                <TextInput
                  type="number"
                  min={1}
                  value={w.limit}
                  onChange={(e) => update(w.id, { limit: Math.max(1, Number(e.target.value)) })}
                  className={input}
                />
              </label>
            )}
            <textarea
              aria-label="Warning text"
              value={w.text}
              rows={2}
              onChange={(e) => update(w.id, { text: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-base md:text-sm"
            />
          </li>
        ))}
      </ul>
    </SettingsShell>
  )
}

/** The month a new season starts: a save dated on or after it opens the next season. */
export function SeasonSettings() {
  const { seasonStartMonth, historyYear } = useConfig()
  const { save, reset } = useSaveConfig('seasonStartMonth')
  const hist = useSaveConfig('historyYear')
  const [value, setValue] = useState(String(seasonStartMonth))
  const [year, setYear] = useState(historyYear)
  const [prev, setPrev] = useState(`${seasonStartMonth}|${historyYear}`)
  if (prev !== `${seasonStartMonth}|${historyYear}`) {
    setPrev(`${seasonStartMonth}|${historyYear}`)
    setValue(String(seasonStartMonth))
    setYear(historyYear)
  }
  const n = Number(value)
  const valid = Number.isInteger(n) && n >= 1 && n <= 12
  return (
    <SettingsShell
      title="Seasons"
      subtitle="When the app counts a save as a new season, and how it reads past seasons in the save."
      dirty={valid && (n !== seasonStartMonth || year !== historyYear)}
      saving={save.isPending || reset.isPending || hist.save.isPending}
      saved={save.isSuccess || hist.save.isSuccess}
      error={save.error ?? reset.error ?? hist.save.error ?? hist.reset.error}
      onSave={() => {
        if (!valid) return
        if (n !== seasonStartMonth) save.mutate(n)
        if (year !== historyYear) hist.save.mutate(year)
      }}
      onReset={() => {
        reset.mutate()
        hist.reset.mutate()
      }}
    >
      <SettingsSection id="seasons/start" title="Season start" className="mb-4">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            Month a new season starts (1–12). A save whose in-game date is in this month or later
            belongs to the season starting that year (7: 1 July 2027 is 2027/28). Importing a save
            from a later season than the career&apos;s closes the old season and keeps its squad.
          </span>
          <TextInput
            type="number"
            min={1}
            max={12}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={input}
          />
        </label>
      </SettingsSection>
      <SettingsSection id="seasons/history" title="Past seasons in the save">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            FM keeps each finished season in the players&apos; history; the import stores them as
            past seasons&apos; stats. The save gives each one a year, and the reader does not know
            whether it is the year the season starts (2026 = 2026/27) or ends (2027 = 2026/27). Auto
            lines up the latest year your players have with the season just finished. If a season
            shows the wrong numbers, pick the other one and import again: the seasons are then
            rewritten.
          </span>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value as typeof year)}
            className="min-h-11 w-fit rounded-lg border border-border bg-surface-2 px-3 text-sm"
          >
            <option value="start">
              The year the season starts (2026 = 2026/27): checked in FM27, the default
            </option>
            <option value="auto">Auto</option>
            <option value="end">The year the season ends (2027 = 2026/27)</option>
          </select>
        </label>
      </SettingsSection>
    </SettingsShell>
  )
}

/** Squad's Position sort: the order of FM's positions. */
export function PositionOrderSettings() {
  const { positionOrder, playingTimeOrder } = useConfig()
  const posSave = useSaveConfig('positionOrder')
  const ptSave = useSaveConfig('playingTimeOrder')
  const stored = positionOrder.join(', ')
  const storedPt = playingTimeOrder.join('\n')
  const [value, setValue] = useState(stored)
  const [pt, setPt] = useState(storedPt)
  const [prev, setPrev] = useState(`${stored}|${storedPt}`)
  if (prev !== `${stored}|${storedPt}`) {
    setPrev(`${stored}|${storedPt}`)
    setValue(stored)
    setPt(storedPt)
  }
  const list = value
    .split(/[,\s]+/)
    .map((v) => v.trim().toUpperCase())
    .filter(Boolean)
  const ptList = pt
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean)
  const posDirty = list.length > 0 && list.join(', ') !== stored
  const ptDirty = ptList.length > 0 && ptList.join('\n') !== storedPt
  return (
    <SettingsShell
      title="Sort orders"
      subtitle="How Squad sorts by Position and by Playing Time."
      dirty={posDirty || ptDirty}
      saving={posSave.save.isPending || ptSave.save.isPending || posSave.reset.isPending}
      saved={posSave.save.isSuccess || ptSave.save.isSuccess}
      error={posSave.save.error ?? ptSave.save.error ?? posSave.reset.error ?? ptSave.reset.error}
      onSave={() => {
        if (posDirty) posSave.save.mutate(list)
        if (ptDirty) ptSave.save.mutate(ptList)
      }}
      onReset={() => {
        posSave.reset.mutate()
        ptSave.reset.mutate()
      }}
    >
      <SettingsSection id="squad/position-order" title="Positions" className="mb-4">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            FM positions, first to last, separated by commas (GK, SW, DR, DC, DL, WBR, DM, WBL, MR,
            MC, ML, AMR, AMC, AML, ST). Each player sorts under the position with his best FM
            rating; on a tie, the one earlier in this list. Players without ratings sort under the
            earliest position FM lists for them.
          </span>
          <textarea
            value={value}
            rows={3}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-base md:text-sm"
          />
        </label>
      </SettingsSection>
      <SettingsSection id="squad/playing-time-order" title="Playing Time">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">
            FM&apos;s squad statuses, highest first, one per line, written as the Contract view
            shows them. Statuses not in the list sort last.
          </span>
          <textarea
            value={pt}
            rows={10}
            onChange={(e) => setPt(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-base md:text-sm"
          />
        </label>
      </SettingsSection>
    </SettingsShell>
  )
}

/** Comparing players: who is a regular (one rule everywhere), the pizza pool, slice colours. */
export function PizzaSettingsPage() {
  const { pizza } = useConfig()
  const { save, reset } = useSaveConfig('pizza')
  const stored = JSON.stringify(pizza)
  const [form, setForm] = useState(pizza)
  const [minutes, setMinutes] = useState(String(pizza.regularPct))
  const [prev, setPrev] = useState(stored)
  if (prev !== stored) {
    setPrev(stored)
    setForm(pizza)
    setMinutes(String(pizza.regularPct))
  }
  const m = Number(minutes)
  const valid = minutes.trim() !== '' && Number.isInteger(m) && m >= 1 && m <= 100
  const next = { ...form, regularPct: valid ? m : form.regularPct }
  return (
    <SettingsShell
      title="Comparing players"
      subtitle="One rule for every comparison: pizza charts, profile scores, World ranking, Better than, Compare and the ProjectFM lines. The figures compared are each stat profile's (Settings › Stat profiles)."
      dirty={valid && JSON.stringify(next) !== stored}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => valid && save.mutate(next)}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="pizza/pool" title="Who counts as a regular" className="mb-4">
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className="flex items-center gap-1 text-muted">
              A regular has played at least this share of his league&apos;s minutes so far (%)
              <InfoTip
                label="How players are compared"
                text={`A league's minutes so far are the most any player in it has played this season (in the competitions shown), so every league follows its own calendar. Regulars set the scale: percentiles are worked out against them. Everyone with ${FLOOR_MINUTES} minutes (3 full games) or more still gets a score; his own figures count in proportion to his minutes, in full once he is a regular and has the same share of a full 38-game season (50%: 1,710 minutes); the rest is the regulars' average. So a few lucky games, or a league that has just started, do not put him at the top. 50%: about 19 games of a 38-game season.`}
              />
            </span>
            <TextInput
              type="number"
              min={1}
              max={100}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className={input}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Pizza charts compare with</span>
            <select
              value={form.pool}
              onChange={(e) => setForm({ ...form, pool: e.target.value as 'all' | 'league' })}
              className="min-h-11 w-fit rounded-lg border border-border bg-surface-2 px-3 text-sm"
            >
              <option value="all">The regulars of every league who play the positions</option>
              <option value="league">
                Only the regulars of the player&apos;s league (Compare: the first player&apos;s)
              </option>
            </select>
          </label>
        </div>
      </SettingsSection>
      <SettingsSection id="pizza/colours" title="Pizza slice colours">
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(form.colors).map(([group, colour]) => (
            <label key={group} className="flex items-center gap-2 text-sm">
              <input
                type="color"
                value={colour}
                onChange={(e) =>
                  setForm({ ...form, colors: { ...form.colors, [group]: e.target.value } })
                }
                className="h-9 w-12 rounded border border-border bg-surface-2"
              />
              {group}
            </label>
          ))}
        </div>
      </SettingsSection>
    </SettingsShell>
  )
}

/** CSV exports: field separator and decimal mark, to match the user's Excel. */
export function CsvSettingsPage() {
  const { csv } = useConfig()
  const { save, reset } = useSaveConfig('csv')
  const [form, setForm] = useState(csv)
  const [prev, setPrev] = useState(JSON.stringify(csv))
  if (prev !== JSON.stringify(csv)) {
    setPrev(JSON.stringify(csv))
    setForm(csv)
  }
  const select = 'min-h-11 w-fit rounded-lg border border-border bg-surface-2 px-3 text-sm'
  return (
    <SettingsShell
      title="CSV export"
      subtitle="How exported CSV files are written, so Excel opens them in columns. Excel uses the list separator of Windows' region settings: with English settings a comma and a decimal point (the default); with Italian, German, French… settings ; and a decimal comma. If Excel shows everything in one column, switch."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate(form)}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="csv/format" title="Format">
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Between fields</span>
            <select
              value={form.separator}
              onChange={(e) => setForm({ ...form, separator: e.target.value })}
              className={select}
            >
              <option value=",">, (comma)</option>
              <option value=";">; (semicolon)</option>
              <option value={'\t'}>Tab</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Decimal mark</span>
            <select
              value={form.decimal}
              onChange={(e) => setForm({ ...form, decimal: e.target.value })}
              className={select}
            >
              <option value=".">. (1.25)</option>
              <option value=",">, (1,25)</option>
            </select>
          </label>
        </div>
      </SettingsSection>
    </SettingsShell>
  )
}

/** Squad plans: names and chip colours. */
export function PlansSettingsPage() {
  const { plans } = useConfig()
  const { save, reset } = useSaveConfig('plans')
  const [form, setForm] = useState(plans)
  const [prev, setPrev] = useState(JSON.stringify(plans))
  if (prev !== JSON.stringify(plans)) {
    setPrev(JSON.stringify(plans))
    setForm(plans)
  }
  const keys = ['sell', 'loan', 'move', 'rivals'] as const
  return (
    <SettingsShell
      title="Squad plans"
      subtitle="What you mean to do with a player, marked on Squad and on his page. Plans stay through imports."
      dirty={JSON.stringify(form) !== prev}
      saving={save.isPending || reset.isPending}
      saved={save.isSuccess}
      error={save.error ?? reset.error}
      onSave={() => save.mutate(form)}
      onReset={() => reset.mutate()}
    >
      <SettingsSection id="plans/names" title="Names and colours">
        <div className="grid gap-2">
          {keys.map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="color"
                aria-label={`Colour of ${form.labels[k]}`}
                value={form.colors[k]}
                onChange={(e) =>
                  setForm({ ...form, colors: { ...form.colors, [k]: e.target.value } })
                }
                className="h-11 w-12 shrink-0 rounded border border-border bg-surface-2"
              />
              <TextInput
                aria-label="Name"
                value={form.labels[k]}
                onChange={(e) =>
                  setForm({ ...form, labels: { ...form.labels, [k]: e.target.value } })
                }
                className="min-h-11 w-full max-w-xs rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm"
              />
            </label>
          ))}
        </div>
      </SettingsSection>
    </SettingsShell>
  )
}
