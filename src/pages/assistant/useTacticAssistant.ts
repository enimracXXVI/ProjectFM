import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { saveTactic } from '../../data/api'
import { roleShort } from '../../data/roles'
import { usePlayers } from '../../data/hooks'
import { useCurrentCareer } from '../../lib/career'
import { useConfig } from '../../lib/config'
import { useFoot } from '../../lib/useFoot'
import { gradeTactic, type FitContext } from '../../tactics/analysis'
import { firstTeam } from '../../tactics/assistant'
import { buildAll, ideaShapes, type BuiltTactic } from '../../tactics/builder'
import { defaultTeamCodes } from '../../tactics/fm'
import {
  applyCodes,
  ideaFit,
  ideaTeam,
  ROLE_LINKS,
  squadCheck,
  teamConflicts,
  type GameIdea,
} from '../../tactics/ideas'
import type { TacticSlot } from '../../tactics/types'
import { roleWarnings } from '../../tactics/warnings'
import { applyPlayers, playerSuggestions } from '../../tactics/playerRules'
import { teamSuggestions } from '../../tactics/teamRules'
import { type Step, STEPS, formationOf } from './shared'

/** The assistant's state and everything worked out from it, shared by its steps. */
export function useTacticAssistant() {
  const career = useCurrentCareer()
  const config = useConfig()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data: players, isPending } = usePlayers(career.id)
  const squad = useMemo(() => firstTeam(players ?? []), [players])
  const ctx: FitContext = useMemo(
    () => ({ roles: config.roles, weights: config.roleWeights, fmCodes: config.fmCodes }),
    [config],
  )
  const [step, setStepState] = useState<Step>('idea')
  const setStep = (s: Step) => {
    setStepState(s)
    // The page scrolls inside <main>
    document.querySelector('main')?.scrollTo({ top: 0 })
  }
  const [idea, setIdea] = useState<GameIdea | null>(null)
  const [mustPlay, setMustPlay] = useState<string[]>([])
  const [built, setBuilt] = useState<BuiltTactic[] | null>(null)
  const [pick, setPick] = useState<BuiltTactic | null>(null)
  const [slots, setSlots] = useState<TacticSlot[]>([])
  const [mentality, setMentality] = useState('Balanced')
  const [offIdea, setOffIdea] = useState<Set<string>>(new Set())
  const [offTeam, setOffTeam] = useState<Set<string>>(new Set())
  const [offPlayer, setOffPlayer] = useState<Set<string>>(new Set())
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const checks = useMemo(
    () =>
      config.gameIdeas
        .map((x) => {
          const c = squadCheck(x, squad)
          return { idea: x, checks: c, fit: ideaFit(c) }
        })
        .sort((a, b) => b.fit - a.fit),
    [config.gameIdeas, squad],
  )
  const preferred = useMemo(
    () => new Set(idea?.roles.flatMap((r) => [...r.ip, ...r.oop]) ?? []),
    [idea],
  )
  const grade = useMemo(() => gradeTactic(slots, squad, ctx), [slots, squad, ctx])
  const warnings = useMemo(
    () => roleWarnings(slots, config.roles, config.roleWarnings, config.fmCodes),
    [slots, config],
  )
  const unpaired = useMemo(
    () =>
      ROLE_LINKS.filter((l) => config.tacticRules[l.id] !== false).flatMap((l) => {
        const hit = l.check(slots)
        return hit ? [`${l.name}. ${hit.why}`] : []
      }),
    [slots, config.tacticRules],
  )

  // Team instructions: the idea's, then the squad's on the rest
  const base = useMemo(() => defaultTeamCodes(config.teamInstructions), [config])
  const ideaItems = useMemo(
    () => (idea ? ideaTeam(idea, base, config.teamInstructions) : []),
    [idea, base, config.teamInstructions],
  )
  const ideaOn = ideaItems.filter((t) => !offIdea.has(t.instruction))
  const afterIdea = applyCodes(base, ideaOn, config.teamInstructions)
  const squadTips = useMemo(
    () => teamSuggestions(slots, squad, afterIdea, config.teamInstructions, config.tacticRules),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slots, squad, afterIdea.join(','), config],
  )
  const ideaNames = new Set(ideaOn.map((t) => t.instruction))
  const squadAgainst = squadTips.filter((t) => ideaNames.has(t.instruction))
  // The squad's suggestions on what the idea leaves open, unless they clash with the idea
  const squadOpen: typeof squadTips = []
  const squadClash: { tip: (typeof squadTips)[number]; text: string }[] = []
  {
    let codes = afterIdea
    for (const t of squadTips.filter((x) => !ideaNames.has(x.instruction))) {
      const trial = applyCodes(codes, [t], config.teamInstructions)
      const before = teamConflicts(codes, config.teamInstructions, config.tacticRules)
      const added = teamConflicts(trial, config.teamInstructions, config.tacticRules).filter(
        (x) => !before.some((y) => y.id === x.id),
      )
      if (added.length) squadClash.push({ tip: t, text: added.map((x) => x.text).join(' ') })
      else {
        squadOpen.push(t)
        codes = trial
      }
    }
  }
  const squadOn = squadOpen.filter((t) => !offTeam.has(t.rule))
  const finalTeam = applyCodes(afterIdea, squadOn, config.teamInstructions)
  const conflicts = teamConflicts(finalTeam, config.teamInstructions, config.tacticRules)

  const feet = useFoot()
  const playerTips = useMemo(
    () =>
      playerSuggestions(
        slots,
        squad,
        config.roles,
        config.fmCodes,
        config.playerInstructions,
        config.tacticRules,
        feet,
        idea,
      ),
    [slots, squad, config, feet, idea],
  )
  const tipKey = (t: { slot: number; instruction: string }) => `${t.slot}|${t.instruction}`
  const playerOn = playerTips.filter((t) => !offPlayer.has(tipKey(t)))
  const finalSlots = applyPlayers(slots, playerOn, config.playerInstructions)

  const build = () => {
    if (!idea) return
    setBuilt(
      buildAll(ideaShapes(idea), {
        squad,
        roles: config.roles,
        weights: config.roleWeights,
        codes: config.fmCodes,
        warnings: config.roleWarnings,
        idea,
        enabled: config.tacticRules,
        mustPlay: new Set(mustPlay),
        foot: feet,
      }),
    )
    setPick(null)
    setStep('shape')
  }
  const choose = (b: BuiltTactic) => {
    setPick(b)
    setSlots(b.slots)
    setMentality(idea?.mentality ?? 'Balanced')
    setOffIdea(new Set())
    setOffTeam(new Set())
    setOffPlayer(new Set())
    setName(`${idea?.name ?? ''} ${formationOf(b.slots)}`.trim())
    setStep('roles')
  }
  const setSlot = (i: number, patch: Partial<TacticSlot>) =>
    setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const byId = (id: string | null | undefined) => squad.find((p) => p.id === id) ?? null
  const roleName = (id: string | null | undefined) => {
    const r = config.roles.find((x) => x.id === id)
    return r ? roleShort(r) : '–'
  }

  const save = async () => {
    if (!pick || !idea) return
    setSaving(true)
    setError(null)
    try {
      const t = await saveTactic(career.id, null, {
        name: name.trim() || pick.shape.label,
        style: null,
        mentality,
        slots: finalSlots,
        instructions: { team: finalTeam },
        notes: `Built with the tactic assistant: ${idea.name}. ${idea.about}`,
      })
      await qc.invalidateQueries({ queryKey: ['tactics', career.id] })
      navigate(`/tactics?tactic=${t.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSaving(false)
    }
  }

  const chosenCheck = checks.find((c) => c.idea.id === idea?.id)
  const reached = pick ? STEPS.length - 1 : built ? 1 : 0

  return {
    career,
    config,
    qc,
    navigate,
    players,
    isPending,
    squad,
    ctx,
    step,
    setStepState,
    setStep,
    idea,
    setIdea,
    mustPlay,
    setMustPlay,
    built,
    setBuilt,
    pick,
    setPick,
    slots,
    setSlots,
    mentality,
    setMentality,
    offIdea,
    setOffIdea,
    offTeam,
    setOffTeam,
    offPlayer,
    setOffPlayer,
    name,
    setName,
    saving,
    setSaving,
    error,
    setError,
    checks,
    preferred,
    grade,
    warnings,
    unpaired,
    base,
    ideaItems,
    ideaOn,
    afterIdea,
    squadTips,
    ideaNames,
    squadAgainst,
    squadOpen,
    squadClash,
    squadOn,
    finalTeam,
    conflicts,
    feet,
    playerTips,
    tipKey,
    playerOn,
    finalSlots,
    build,
    choose,
    setSlot,
    byId,
    roleName,
    save,
    chosenCheck,
    reached,
  }
}

export type Assistant = ReturnType<typeof useTacticAssistant>
