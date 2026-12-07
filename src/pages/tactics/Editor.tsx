import { TextInput } from '../../components/TextInput'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Copy, Download, Redo2, Save as SaveIcon, Trash2, Undo2 } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import { useUrlState, oneOf } from '../../lib/urlState'
import { useConfirm } from '../../components/confirm'
import { Button, ErrorText } from '../../components/form'
import { Card } from '../../components/ui'
import { deleteTactic, saveTactic } from '../../data/api'
import { usePlayers } from '../../data/hooks'
import { roleShort } from '../../data/roles'
import { scoreTextColor } from '../../lib/attributes'
import { useCurrentCareer } from '../../lib/career'
import { FmAboutLine } from '../../components/FmAboutBox'
import { useConfig } from '../../lib/config'
import { useFoot } from '../../lib/useFoot'
import { roleScore } from '../../lib/roleFit'
import { bestXi, gradeTactic, withPlayer } from '../../tactics/analysis'
import { FORMATIONS, POSITION_TEXT, pitchPlaces } from '../../tactics/positions'
import type { PositionCode, TacticRow, TacticSlot } from '../../tactics/types'
import {
  defaultTeamCodes,
  fmPositions,
  posOf,
  roleIdOf,
  rolesAt,
  shapeOf,
  slotSides,
  sideOf,
  teamCodes,
  type FmPosition,
  FM_GRID,
  moveSlot,
  inFmPositionOrder,
  swapPlaces,
} from '../../tactics/fm'
import { exportProblems, fileTitle, tacticFile } from '../../tactics/fmf'
import { styleOf, styleText } from '../../tactics/styles'
import { shortName } from '../../lib/names'
import { positionTone } from '../../components/positionTone'
import { field, PitchScore, Section } from './parts'
import { cellFromPlace, gridCell, nameSize } from './pitch'
import { BriefingSection } from './Briefing'
import { PositionPopup } from './PositionPopup'
import { type Phase, PlayerInstructions, InstructionsEditor } from './Instructions'
import { SquadFit, BackupPicker } from './SquadFit'
import { backupProblems, backupsOf } from './backups'
import { StyleInfo, ComplexityInfo } from './StyleInfo'

/** Which sections of the tactic page are open, kept in this browser. */
const OPEN_KEY = 'pfm.tactics.open'

export function TacticEditor({ tactic }: { tactic: TacticRow }) {
  const foot = useFoot()
  const career = useCurrentCareer()
  const config = useConfig()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const { data: players } = usePlayers(career.id)
  const [youth, setYouth] = useState(false)
  // First team by default; U20 and U18 players on request
  const squad = (players ?? []).filter(
    (p) => p.in_squad && p.extra.team !== 'loan' && (youth || !p.extra.team),
  )
  const [form, setFormRaw] = useState(tactic)
  // Undo / redo of every edit since the tactic was opened
  const [past, setPast] = useState<TacticRow[]>([])
  const [future, setFuture] = useState<TacticRow[]>([])
  const setForm = (next: TacticRow) => {
    setPast((p) => [...p.slice(-49), form])
    setFuture([])
    setFormRaw(next)
  }
  const undo = () => {
    if (!past.length) return
    setFuture((f) => [form, ...f])
    setFormRaw(past[past.length - 1])
    setPast((p) => p.slice(0, -1))
  }
  const redo = () => {
    if (!future.length) return
    setPast((p) => [...p, form])
    setFormRaw(future[0])
    setFuture((f) => f.slice(1))
  }
  const [locked, setLocked] = useState<Set<number>>(new Set())
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [phase, setPhase] = useUrlState<Phase>('phase', 'ip', oneOf({ ip: true, oop: true }))
  const dirty = JSON.stringify(form) !== JSON.stringify(tactic)
  const done = () => qc.invalidateQueries({ queryKey: ['tactics'] })
  const team = teamCodes(form.instructions, config.teamInstructions)
  const setTeam = (codes: number[]) =>
    setForm({ ...form, instructions: { ...form.instructions, team: codes } })
  // FM's style: picking one sets its mentality and instructions; changing them makes it "Custom"
  const style = styleOf(form.style, config.tacticalStyles)
  // No style picked is FM's Clean Slate
  const cleanSlate = config.tacticalStyles.find((x) => x.code === 'NULL') ?? null
  const styleNow = style ? styleText(style, form.mentality, team) : form.style
  const pickStyle = (code: string) => {
    const s = config.tacticalStyles.find((x) => x.code === code && x.code !== '')
    // Clean Slate is no style: FM stores no style name, mentality Balanced, no instructions set
    if (!s || s.code === 'NULL')
      return setForm({
        ...form,
        style: null,
        mentality: s?.mentality ?? form.mentality,
        instructions: { ...form.instructions, team: defaultTeamCodes(config.teamInstructions) },
      })
    setForm({
      ...form,
      style: s.name,
      mentality: s.mentality,
      instructions: {
        ...form.instructions,
        team: s.team ?? defaultTeamCodes(config.teamInstructions),
      },
    })
  }
  const save = useMutation({
    mutationFn: () =>
      saveTactic(career.id, tactic.id, {
        name: form.name,
        style: styleNow,
        mentality: form.mentality,
        slots: form.slots,
        instructions: { team },
        notes: form.notes,
      }),
    onSuccess: done,
  })
  const problems = exportProblems({ ...form, instructions: { team } }, config)
  const download = () => {
    const bytes = tacticFile({ ...form, style: styleNow, instructions: { team } }, config)
    const url = URL.createObjectURL(
      new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileTitle(form.name)}.fmf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const remove = useMutation({ mutationFn: () => deleteTactic(tactic.id), onSuccess: done })
  // A copy of the tactic as it is on screen, as a new tactic of your own (imports leave it alone)
  const [, setSelected] = useUrlState<string | null>('tactic', null)
  const copy = useMutation({
    mutationFn: () =>
      saveTactic(career.id, null, {
        name: `${form.name} (copy)`,
        style: styleNow,
        mentality: form.mentality,
        slots: form.slots,
        instructions: { team },
        notes: form.notes,
      }),
    onSuccess: async (t) => {
      await done()
      setSelected(t.id)
    },
  })

  const setSlot = (i: number, patch: Partial<TacticSlot>) => {
    const { player, ...rest } = patch
    const slots = 'player' in patch ? withPlayer(form.slots, i, player ?? null) : form.slots
    setForm({ ...form, slots: slots.map((s, j) => (j === i ? { ...s, ...rest } : s)) })
  }
  /**
   * Dropping a player on another. In possession: the two players swap (positions and roles stay
   * with the slots, so each also takes the other's out-of-possession place). Out of possession:
   * only their out-of-possession places swap, so each keeps his in-possession place.
   */
  const swap = (a: number, b: number) => {
    if (a === b) return
    if (phase === 'oop')
      return setForm({ ...form, slots: swapPlaces(form.slots, a, b, 'oop', config.fmCodes) })
    const slots = form.slots.map((s) => ({ ...s }))
    ;[slots[a].player, slots[b].player] = [slots[b].player, slots[a].player]
    setForm({ ...form, slots })
  }
  const roleOf = (s: TacticSlot) => config.roles.find((r) => r.id === roleIdOf(s, phase)) ?? null
  const playerOf = (s: TacticSlot) => squad.find((p) => p.id === s.player) ?? null
  const positions = form.slots.map((s) => posOf(s, phase))
  const sides = slotSides(
    positions,
    form.slots.map((s) => sideOf(s, phase)),
  )
  const places = pitchPlaces(positions, sides)
  const atFm = fmPositions(form.slots, phase, config.fmCodes)
  const shape = shapeOf(form.slots, phase)
  // Same positions in any slot order
  const shapeKey = (list: (PositionCode | null)[]) => [...list].map(String).sort().join()
  const formation =
    Object.keys(FORMATIONS).find((k) => shapeKey(FORMATIONS[k]) === shapeKey(positions)) ?? ''
  /**
   * A new formation for this phase: slots whose position the new shape still has keep it
   * (with role, instructions and player); the others take the remaining positions.
   */
  const applyFormation = (name: string) => {
    const left = [...FORMATIONS[name]]
    const next: (PositionCode | null)[] = form.slots.map((s) => {
      const k = left.indexOf(posOf(s, phase) as PositionCode)
      return k >= 0 ? left.splice(k, 1)[0] : null
    })
    const slots = form.slots.map((old, i) => {
      if (next[i]) return old
      const position = left.shift() ?? null
      return phase === 'ip'
        ? { ...old, position, side: null, role: null, pi: [] }
        : { ...old, positionOop: position, sideOop: null, roleOop: null, piOop: [], markOop: null }
    })
    setForm({ ...form, slots })
  }
  /** Moves a slot to a free FM position in this phase (FM's drag on the pitch). */
  const move = (i: number, to: FmPosition) => {
    if (i === 0) return
    setForm({
      ...form,
      slots: moveSlot(
        form.slots,
        i,
        to,
        phase,
        config.fmCodes,
        config.roles,
        (p) => POSITION_TEXT[p],
      ),
    })
  }
  const rolesFor = (i: number) =>
    rolesAt(config.roles, phase, atFm[i], shape, (p) => POSITION_TEXT[p])
  const used = new Set(form.slots.map((s) => s.player).filter(Boolean))

  // Squad fit of the XI as set, and of the best XI (shown on the pitch corners)
  const fitCtx = { roles: config.roles, weights: config.roleWeights, fmCodes: config.fmCodes, foot }
  const fitNow = gradeTactic(form.slots, squad, fitCtx).team
  const bestPick = bestXi(form.slots, squad, fitCtx, locked)
  const fitBest = gradeTactic(
    form.slots.map((s, i) => ({ ...s, player: bestPick[i] })),
    squad,
    fitCtx,
  ).team
  const [open, setOpenRaw] = useState(() => {
    const start = { tactic: true, instr: true, brief: false, fit: false }
    try {
      return { ...start, ...JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') }
    } catch {
      return start
    }
  })
  const setOpen = (next: typeof open) => {
    setOpenRaw(next)
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next))
    } catch {
      // Not kept: private window or blocked storage
    }
  }
  const rightRef = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useUrlState<'team' | 'player'>(
    'panel',
    'team',
    oneOf({ team: true, player: true }),
  )
  const [piSlot, setPiSlot] = useState(0)

  return (
    <div className="grid gap-4 lg:grid-cols-[26rem_minmax(0,1fr)]">
      {/* Phones: the pitch fills the card, the phase tabs and undo / redo are its top strip */}
      <Card className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-hidden max-sm:gap-0 max-sm:p-0">
        <div className="flex items-center gap-1 max-sm:border-b max-sm:border-emerald-900/60 max-sm:bg-emerald-950/60 max-sm:p-1">
          <div
            className="flex flex-1 rounded-lg border border-border p-1 max-sm:border-emerald-900/60"
            role="tablist"
          >
            {(
              [
                ['ip', 'In possession'],
                ['oop', 'Out of possession'],
              ] as const
            ).map(([ph, label]) => (
              <button
                key={ph}
                type="button"
                role="tab"
                aria-selected={phase === ph}
                onClick={() => setPhase(ph)}
                className={clsx(
                  'min-h-10 flex-1 rounded-md text-sm',
                  phase === ph ? 'bg-surface-2 font-semibold' : 'text-muted',
                )}
              >
                <span className="sm:hidden">{ph === 'ip' ? 'In poss.' : 'Out of poss.'}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Undo"
            title="Undo"
            disabled={!past.length}
            onClick={undo}
            className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"
          >
            <Undo2 className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo"
            disabled={!future.length}
            onClick={redo}
            className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30"
          >
            <Redo2 className="size-4" aria-hidden />
          </button>
        </div>
        {/* Pitch: attack at the top. FM's 6 x 5 grid of positions; each row is as tall as its
            tallest card, so cards never overlap and full names fit. */}
        <div className="relative mx-auto grid w-full max-w-md grid-cols-5 grid-rows-[repeat(6,minmax(4.5rem,auto))] gap-1 overflow-hidden rounded-xl border border-emerald-900/60 bg-emerald-950/40 p-1 max-sm:max-w-none max-sm:rounded-none max-sm:border-0">
          <div className="pointer-events-none absolute inset-x-[20%] top-0 h-[10%] border-x border-b border-emerald-800/50" />
          <div className="pointer-events-none absolute inset-x-[20%] bottom-0 h-[10%] border-x border-t border-emerald-800/50" />
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-emerald-800/50" />
          {/* FM's free spots: drop a player here, or tap one after picking a player */}
          {config.fmCodes.positions
            .filter((f) => FM_GRID[f.id] && f.id !== 'GK' && !atFm.some((a) => a?.id === f.id))
            .map((f) => {
              const cell = gridCell(f.id)!
              const can = dragFrom !== null ? dragFrom !== 0 : active !== null && active !== 0
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-label={`Move to ${f.id}`}
                  disabled={!can}
                  onDragOver={(e) => dragFrom !== null && dragFrom !== 0 && e.preventDefault()}
                  onDrop={() => {
                    if (dragFrom !== null) move(dragFrom, f)
                    setDragFrom(null)
                  }}
                  onClick={() => active !== null && move(active, f)}
                  style={{ gridRow: cell.row, gridColumn: cell.col }}
                  className={clsx(
                    'grid h-10 w-full place-items-center self-center rounded-lg border border-dashed text-xs transition-opacity',
                    can
                      ? 'border-emerald-400/70 text-emerald-300 hover:bg-emerald-400/15'
                      : 'border-emerald-800/50 text-transparent opacity-40',
                  )}
                >
                  {f.id}
                </button>
              )
            })}
          {form.slots.map((s, i) => {
            const p = playerOf(s)
            const role = roleOf(s)
            const score = p && role ? roleScore(p.attributes, role, config.roleWeights) : null
            const cell = gridCell(atFm[i]?.id) ?? cellFromPlace(places[i])
            return (
              <button
                key={i}
                type="button"
                draggable
                onDragStart={() => setDragFrom(i)}
                onDragEnd={() => setDragFrom(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragFrom !== null) swap(dragFrom, i)
                  setDragFrom(null)
                }}
                onClick={() => {
                  setActive(active === i ? null : i)
                  // On a phone the panel is under the pitch: bring it into view
                  if (active !== i && window.matchMedia('(max-width: 1023px)').matches)
                    window.setTimeout(
                      () =>
                        rightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                      50,
                    )
                  setPiSlot(i)
                }}
                style={{ gridRow: cell.row, gridColumn: cell.col }}
                className={clsx(
                  'z-[1] min-w-0 self-center rounded-lg border bg-surface/95 px-0.5 py-1 text-center leading-tight shadow sm:px-1',
                  active === i ? 'border-accent ring-2 ring-accent/50' : 'border-border',
                  !positions[i] && 'border-amber-400',
                  'border-t-[3px]',
                  positionTone(atFm[i]?.id ?? positions[i]).border,
                )}
              >
                <span className="flex items-center justify-center gap-1 text-[10px] text-muted">
                  <span
                    className={clsx(
                      'rounded px-1 font-semibold',
                      positionTone(atFm[i]?.id ?? positions[i]).pill,
                    )}
                  >
                    {atFm[i]?.id ?? positions[i] ?? '?'}
                  </span>
                  {score !== null && (
                    <span className={clsx('font-semibold', scoreTextColor(score))}>{score}</span>
                  )}
                </span>
                <span
                  className={clsx('block truncate font-semibold', nameSize(p ? shortName(p) : ''))}
                  title={p?.name}
                >
                  {p ? shortName(p) : '–'}
                </span>
                <span className="block truncate text-[9px] text-muted">
                  {role ? roleShort(role) : 'No role'}
                </span>
                <span
                  className={clsx(
                    'mt-0.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-1 border-t border-border/60 pt-0.5 text-left text-[9px]',
                    backupProblems(s, form.slots, squad).length ? 'text-amber-300' : 'text-muted',
                  )}
                  title="Replacements"
                >
                  {backupsOf(s).map((id, k) => {
                    const b = id ? squad.find((x) => x.id === id) : null
                    return (
                      <Fragment key={k}>
                        <span className="opacity-70">{k + 1}</span>
                        <span
                          className={clsx('truncate', !id && 'italic opacity-60')}
                          title={b?.name}
                        >
                          {id ? (b ? shortName(b) : '?') : 'Not selected'}
                        </span>
                      </Fragment>
                    )
                  })}
                </span>
              </button>
            )
          })}
          <PitchScore className="bottom-1.5 left-1.5" label="Squad fit" value={fitNow} />
          <PitchScore className="right-1.5 bottom-1.5" label="Best XI" value={fitBest} />
        </div>
      </Card>

      <div ref={rightRef} className="grid min-w-0 scroll-mt-4 content-start gap-4">
        {active !== null && form.slots[active] ? (
          <PositionPopup
            key={`${active}-${phase}`}
            slot={form.slots[active]}
            phase={phase}
            roles={rolesFor(active)}
            fmPosition={atFm[active]}
            squad={squad}
            used={used}
            spots={config.fmCodes.positions
              .filter((f) => FM_GRID[f.id] && (active === 0) === (f.id === 'GK'))
              .map((f) => {
                const k = atFm.findIndex((a) => a?.id === f.id)
                const who = k >= 0 ? playerOf(form.slots[k]) : null
                return { id: f.id, taken: k < 0 ? null : who ? shortName(who) : f.id }
              })}
            onPlace={(id) => {
              const k = atFm.findIndex((a) => a?.id === id)
              if (k === active) return
              if (k >= 0) return swap(active, k)
              const f = config.fmCodes.positions.find((x) => x.id === id)
              if (f) move(active, f)
            }}
            onChange={(patch) => setSlot(active, patch)}
            onClose={() => setActive(null)}
            slots={form.slots}
            index={active}
            replacements={
              <BackupPicker
                index={active}
                slots={form.slots}
                squad={squad}
                onChange={(backups) => setSlot(active, { backups })}
              />
            }
          />
        ) : (
          <>
            <Section
              title={`Tactic · ${form.name}`}
              open={open.tactic}
              onToggle={() => setOpen({ ...open, tactic: !open.tactic })}
            >
              <div className="grid items-start gap-2 sm:grid-cols-2">
                <TextInput
                  aria-label="Name"
                  placeholder="Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={field}
                  title={
                    tactic.save_index !== null
                      ? 'From your save: every import brings in its shape, roles and instructions as they are in FM. Your preferred XI, replacements and notes stay.'
                      : undefined
                  }
                />
                <ComplexityInfo slots={form.slots} team={team} />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="grid min-w-0 gap-0.5 text-xs">
                  <span className="text-muted">Style</span>
                  <select
                    value={style?.code ?? (form.style ? '' : 'NULL')}
                    onChange={(e) => pickStyle(e.target.value)}
                    className={field}
                  >
                    {/* A style name from a file that is none of FM's styles */}
                    {form.style && !style && <option value="">{form.style}</option>}
                    {config.tacticalStyles.map((x) => (
                      <option key={x.code + x.name} value={x.code}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-0.5 text-xs">
                  <span className="text-muted">Mentality</span>
                  <select
                    value={form.mentality ?? ''}
                    onChange={(e) => setForm({ ...form, mentality: e.target.value || null })}
                    className={field}
                  >
                    <option value="">Pick a mentality…</option>
                    {form.mentality && !config.fmCodes.mentalities.includes(form.mentality) && (
                      <option value={form.mentality}>{form.mentality}</option>
                    )}
                    {config.fmCodes.mentalities.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="grid min-w-0 gap-0.5 text-xs">
                  <span className="text-muted">
                    Formation {phase === 'ip' ? 'in possession' : 'out of possession'}
                  </span>
                  <select
                    value={formation}
                    onChange={(e) => e.target.value && applyFormation(e.target.value)}
                    className={field}
                  >
                    <option value="">{formation ? 'Custom' : 'Pick a formation…'}</option>
                    {Object.keys(FORMATIONS).map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              </div>
              {form.mentality && (
                <FmAboutLine about={config.fmCodes.mentalityTexts[form.mentality]} />
              )}
              {style ? (
                <StyleInfo style={style} current={styleNow} slots={form.slots} />
              ) : (
                !form.style &&
                cleanSlate && (
                  <StyleInfo style={cleanSlate} current={cleanSlate.name} slots={form.slots} />
                )
              )}
              <textarea
                aria-label="Notes"
                placeholder="Notes"
                value={form.notes ?? ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={Math.min(6, Math.max(1, (form.notes ?? '').split('\n').length))}
                className="min-h-11 rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-base md:text-sm"
              />
              {/* Same-size buttons; on phones Delete lines up under Copy */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <Button
                  className="px-2"
                  onClick={() => save.mutate()}
                  disabled={!dirty || save.isPending}
                >
                  <SaveIcon className="size-4" aria-hidden /> {save.isPending ? 'Saving…' : 'Save'}
                </Button>
                <Button
                  variant="ghost"
                  className="px-2"
                  onClick={download}
                  disabled={problems.length > 0}
                  title="Export to FM (.fmf): save the file in FM's tactics folder, then in FM choose Load Tactic"
                >
                  <Download className="size-4" aria-hidden /> Export
                </Button>
                <Button
                  variant="ghost"
                  className="px-2"
                  onClick={() => copy.mutate()}
                  disabled={copy.isPending}
                  title="Copy tactic"
                >
                  <Copy className="size-4" aria-hidden /> {copy.isPending ? 'Copying…' : 'Copy'}
                </Button>
                <Button
                  variant="ghost"
                  className="px-2"
                  onClick={() => setForm(tactic)}
                  disabled={!dirty}
                  title="Undo changes since the last save"
                >
                  <Undo2 className="size-4" aria-hidden /> Undo
                </Button>
                <Button
                  variant="danger"
                  className="col-start-3 px-2 sm:col-start-auto"
                  onClick={async () => {
                    if (
                      await confirm({
                        title: `Delete ${tactic.name}?`,
                        message:
                          tactic.save_index !== null
                            ? 'It comes back with your next save import (without your roles and notes).'
                            : undefined,
                        confirmLabel: 'Delete',
                        danger: true,
                      })
                    )
                      remove.mutate()
                  }}
                >
                  <Trash2 className="size-4" aria-hidden /> Delete
                </Button>
              </div>
              <ErrorText error={save.error ?? remove.error ?? copy.error} />
              {problems.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-amber-300">
                  <li className="-ml-5 list-none font-semibold">Export needs:</li>
                  {problems.slice(0, 6).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                  {problems.length > 6 && <li>and {problems.length - 6} more</li>}
                </ul>
              )}
            </Section>
            <Section
              title="Instructions"
              open={open.instr}
              onToggle={() => setOpen({ ...open, instr: !open.instr })}
            >
              <div className="flex flex-wrap items-center gap-2" role="tablist">
                {(
                  [
                    ['team', 'Team instructions'],
                    ['player', 'Player instructions'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={panel === k}
                    onClick={() => setPanel(k)}
                    className={clsx(
                      'min-h-9 rounded-md px-3 text-xs font-bold tracking-wide uppercase',
                      panel === k
                        ? 'bg-text text-bg'
                        : 'border border-border text-muted hover:text-text',
                    )}
                  >
                    {label}
                  </button>
                ))}
                <span className="ml-auto text-xs text-muted">
                  {phase === 'ip' ? 'In possession' : 'Out of possession'} (switch above the pitch)
                </span>
              </div>
              {panel === 'team' ? (
                <InstructionsEditor phase={phase} codes={team} onChange={setTeam} />
              ) : (
                <div className="grid gap-3">
                  <div className="flex flex-wrap gap-1.5" aria-label="Position">
                    {inFmPositionOrder(atFm).map((i) => {
                      const p = playerOf(form.slots[i])
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-pressed={piSlot === i}
                          onClick={() => setPiSlot(i)}
                          className={clsx(
                            'min-h-9 rounded-md border px-2 text-xs',
                            piSlot === i
                              ? 'border-accent bg-accent/10 text-text'
                              : 'border-border text-muted hover:text-text',
                          )}
                        >
                          <span className="font-semibold">
                            {atFm[i]?.id ?? positions[i] ?? '?'}
                          </span>{' '}
                          {p ? shortName(p) : '–'}
                        </button>
                      )
                    })}
                  </div>
                  {form.slots[piSlot] && (
                    <PlayerInstructions
                      key={`${piSlot}-${phase}`}
                      slot={form.slots[piSlot]}
                      phase={phase}
                      role={
                        rolesFor(piSlot).find(
                          (r) => r.id === roleIdOf(form.slots[piSlot], phase),
                        ) ?? null
                      }
                      fmPosition={atFm[piSlot]}
                      onChange={(patch) => setSlot(piSlot, patch)}
                    />
                  )}
                </div>
              )}
            </Section>
            <BriefingSection
              tactic={{ ...form, instructions: { team } }}
              squad={squad}
              open={open.brief}
              onToggle={() => setOpen({ ...open, brief: !open.brief })}
            />
            <SquadFit
              slots={form.slots}
              squad={squad}
              locked={locked}
              youth={youth}
              onYouth={setYouth}
              onLock={(i) => {
                const n = new Set(locked)
                if (n.has(i)) n.delete(i)
                else n.add(i)
                setLocked(n)
              }}
              onSlots={(slots) => setForm({ ...form, slots })}
              best={bestPick}
              open={open.fit}
              onToggle={() => setOpen({ ...open, fit: !open.fit })}
            />
          </>
        )}
      </div>
    </div>
  )
}
