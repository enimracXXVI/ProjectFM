import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useUrlState, oneOf } from '../../lib/urlState'
import { useConfirm } from '../../components/confirm'
import { deleteTactic, saveTactic } from '../../data/api'
import { usePlayers } from '../../data/hooks'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { useFoot } from '../../lib/useFoot'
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
  moveSlot,
  swapPlaces,
} from '../../tactics/fm'
import { exportProblems, fileTitle, tacticFile } from '../../tactics/fmf'
import { styleOf, styleText } from '../../tactics/styles'
import { type Phase } from './Instructions'

/** Which sections of the tactic page are open, kept in this browser. */
const OPEN_KEY = 'pfm.tactics.open'

/** The tactic being edited (with undo / redo, saving and the open sections) and what is worked out from it. */
export function useTacticEditor(tactic: TacticRow) {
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
  return {
    foot,
    career,
    config,
    confirm,
    qc,
    players,
    youth,
    setYouth,
    squad,
    form,
    setFormRaw,
    past,
    setPast,
    future,
    setFuture,
    setForm,
    undo,
    redo,
    locked,
    setLocked,
    dragFrom,
    setDragFrom,
    active,
    setActive,
    phase,
    setPhase,
    dirty,
    done,
    team,
    setTeam,
    style,
    cleanSlate,
    styleNow,
    pickStyle,
    save,
    problems,
    download,
    remove,
    setSelected,
    copy,
    setSlot,
    swap,
    roleOf,
    playerOf,
    positions,
    sides,
    places,
    atFm,
    shape,
    shapeKey,
    formation,
    applyFormation,
    move,
    rolesFor,
    used,
    fitCtx,
    fitNow,
    bestPick,
    fitBest,
    open,
    setOpenRaw,
    setOpen,
    rightRef,
    panel,
    setPanel,
    piSlot,
    setPiSlot,
    tactic,
  }
}

export type TacticEditorState = ReturnType<typeof useTacticEditor>
