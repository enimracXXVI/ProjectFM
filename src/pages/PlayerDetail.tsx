import { ArrowLeft, Scale } from 'lucide-react'
import { CopyName } from '../components/CopyName'
import { ConesIcon } from '../components/ConesIcon'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FocusSelect } from '../components/FocusSelect'
import { NotesPanel } from '../components/NotesPanel'
import { SeasonStatsPanel } from '../components/profile/SeasonStatsPanel'
import { useWorld } from '../world/hooks'
import { useMemo } from 'react'
import { DevChart } from '../components/profile/DevChart'
import {
  ProfileStrip,
  ProfileTab,
  ProfileTabs,
  type ProfileData,
} from '../components/profile/Profile'
import { StatusChip } from '../components/StatusChip'
import { TeamSelect } from '../components/TeamSelect'
import { Tooltip } from '../components/Tooltip'
import { ClubCrest, Face, Flag } from '../components/Pictures'
import { PositionPills } from '../components/PositionPills'
import { InfoCard, type InfoRow } from '../components/profile/InfoCard'
import { isoDate } from '../lib/format'
import { Placeholder } from '../components/ui'
import { statGroup } from '../data/columns'
import { eur } from '../lib/money'
import { mediaHandling } from '../lib/mediaHandling'
import { isGoalkeeper } from '../data/attributeInfo'
import { attributeLabel, isLoanedIn } from '../data/config'
import type { PlayerRow } from '../data/db'
import { usePlayer, usePlayers, useSnapshots } from '../data/hooks'
import { PlanEditor } from '../components/Plans'
import { HIDDEN_PLAYER_ATTRS, PERSONALITY_KEYS } from '../import/dump'
import type { AttributeValue } from '../import/types'
import { attrNumber, parsePositionRatings } from '../lib/attributes'
import { useCurrentCareer } from '../lib/career'
import { compareUrlWith } from '../lib/compare'
import { useConfig } from '../lib/config'
import { reachBand, reachForHeight } from '../lib/reach'
import { TEXT, useUrlState } from '../lib/urlState'
import { FOCUS_KEY } from '../training/focus'

const HIDDEN_LIST = [...HIDDEN_PLAYER_ATTRS, ...PERSONALITY_KEYS.map(([, label]) => label)]

type Tab = 'profile' | 'development' | 'contract' | 'stats' | 'notes'

export function PlayerDetail() {
  const { id = '' } = useParams()
  const config = useConfig()
  const career = useCurrentCareer()
  const navigate = useNavigate()
  const [tab, setTab] = useUrlState<Tab>('tab', 'profile', TEXT as never)
  const { data: p, isPending, error } = usePlayer(id)
  const { data: allSnapshots } = useSnapshots(id)
  const snapshots = allSnapshots?.filter((s) => Object.keys(s.attributes).length > 0)

  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (error || !p) return <Placeholder>{error?.message ?? 'Player not found'}</Placeholder>

  const focus = config.trainingFocuses.find((f) => f.name === p.extra[FOCUS_KEY]) ?? null
  // Compare with the previous import to show development
  const latest = snapshots?.at(-1) ?? null
  const previous = snapshots && snapshots.length > 1 ? snapshots[snapshots.length - 2] : null
  const status = p.extra.status ? config.statuses[p.extra.status]?.label || p.extra.status : null

  const data: ProfileData = {
    positions: p.positions,
    ratings: parsePositionRatings(p.extra['Reader positions']),
    attributes: p.attributes,
    previous: previous?.attributes ?? null,
    trained: focus?.attributes,
    trainedBy: focus?.name,
    feet: [p.left_foot, p.right_foot],
    info: [
      { label: 'Team', value: <TeamSelect player={p} /> },
      { label: 'Height', value: p.height_cm ? `${p.height_cm} cm` : null },
      { label: 'Personality', value: p.personality },
      ...(status ? [{ label: 'Status', value: status }] : []),
      ...(p.extra.selection ? [{ label: 'Selection', value: p.extra.selection }] : []),
    ],
    summary: [p.height_cm ? `${p.height_cm} cm` : '', p.personality ?? '', status ?? ''],
    traits: p.extra.Traits ?? null,
    hidden: config.showHidden
      ? [
          ...(p.extra.CA ? [{ label: 'CA', value: p.extra.CA, strong: true }] : []),
          ...(p.extra.PA ? [{ label: 'PA', value: p.extra.PA, strong: true }] : []),
          ...HIDDEN_LIST.filter((k) => p.extra[k]).map((k) => ({
            label: k,
            value: Number(p.extra[k]) || p.extra[k],
          })),
        ]
      : null,
    sections: [
      {
        title: 'Training',
        body: (
          <div className="grid gap-1.5 text-sm">
            <label className="flex min-w-0 items-center gap-2">
              <span className="text-muted">Focus</span>
              <FocusSelect player={p} />
            </label>
            {focus && focus.attributes.length > 0 && (
              <span className="flex items-start gap-1 text-xs text-accent">
                <ConesIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {focus.attributes.map((a) => attributeLabel(config, a)).join(', ')}
              </span>
            )}
            <ReachLines
              height={p.height_cm}
              attributes={p.attributes}
              goalkeeper={isGoalkeeper(p.positions)}
            />
          </div>
        ),
      },
    ],
    goalkeeper: isGoalkeeper(p.positions),
  }

  const tabs: [Tab, string][] = [
    ['profile', 'Profile'],
    ['development', 'Development'],
    ['contract', 'Contract & Stats'],
    ['stats', 'Season stats'],
    ['notes', 'Notes'],
  ]

  return (
    <>
      <Link
        to="/squad"
        className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Squad
      </Link>

      {/* Player banner: face, shirt number as a watermark, name, positions, age, nation */}
      <section className="relative mb-4 overflow-hidden card p-4 sm:p-5">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(34_197_94/0.14),transparent_60%)]"
          aria-hidden
        />
        <span
          className="pointer-events-none absolute -top-6 right-24 text-[9rem] leading-none font-black text-white/[0.04] tabular-nums select-none sm:right-32 sm:text-[11rem]"
          aria-hidden
        >
          {p.squad_number ?? ''}
        </span>
        <div className="relative flex items-center gap-4">
          <span className="relative shrink-0">
            <span className="grid size-16 place-items-center overflow-hidden rounded-full bg-surface-2 ring-2 ring-accent/50 sm:size-24">
              <Face id={p.fm_uid} className="size-full object-cover" />
            </span>
            {p.squad_number != null && (
              <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-lg bg-accent text-sm font-black text-slate-950 shadow sm:size-8 sm:text-base">
                {p.squad_number}
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-x-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {p.name} <CopyName name={p.name} /> <StatusChip code={p.extra.status} />
            </h1>
            {p.extra['Full name'] && (
              <p className="truncate text-sm text-muted" title="Full name">
                {p.extra['Full name']}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
              <PositionPills text={p.positions} />
              {p.age != null && <span>{p.age} years</span>}
              {p.nation && (
                <span className="inline-flex items-center gap-1.5">
                  <Flag nation={p.nation} />
                  {p.nation}
                </span>
              )}
              {!p.in_squad && <span>Left the club</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(compareUrlWith(p.id))}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg border border-border bg-surface/60 px-3 text-sm font-semibold hover:bg-surface-2"
          >
            <Scale className="size-4" aria-hidden />{' '}
            <span className="hidden sm:inline">Compare</span>
          </button>
        </div>
      </section>

      <ProfileStrip data={data} />
      <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'profile' && (
        <ProfileTab
          data={data}
          footer={
            latest && (
              <>
                Last updated {new Date(latest.created_at).toLocaleDateString()}
                {latest.season ? ` · season ${latest.season}` : ''}
                {previous &&
                  ` · changes compared with ${new Date(previous.created_at).toLocaleDateString()}`}
              </>
            )
          }
        />
      )}
      {tab === 'profile' && <PlanCard player={p} />}

      {tab === 'development' && (
        <DevChart snapshots={allSnapshots ?? []} goalkeeper={data.goalkeeper} />
      )}

      {tab === 'contract' && (
        <ContractAndStats player={p} club={career.club} season={career.current_season ?? null} />
      )}

      {tab === 'stats' && <SquadSeasonStats player={p} />}

      {tab === 'notes' && <NotesPanel scope={{ kind: 'player', id: p.id }} />}
    </>
  )
}

/** Contract keys shown in this order at the top of the Contract box. */
const CONTRACT_FIRST = ['Playing Time', 'Contract Status', 'Wage', 'Expires']

function ContractAndStats({
  player: p,
  club,
  season,
}: {
  player: PlayerRow
  club: string
  season: string | null
}) {
  const config = useConfig()
  const contractCols = config.views.contract.columns
  const labelOf = (key: string) => contractCols.find((c) => c.key === key)?.label || key
  const value =
    p.extra['Transfer Value'] ?? (p.extra.Value ? eur(Number(p.extra.Value)) : undefined)
  const ourClub = (
    <>
      <ClubCrest id={p.extra['Club ID']} />
      <span className="truncate" title={club}>
        {club}
      </span>
    </>
  )
  // On loan here: the owning club holds the contract (as FM and sortitoutsi show it)
  const loanedIn = isLoanedIn(p)
  const loanedOut = p.extra.team === 'loan' && !!p.extra['On loan at']
  const contract: InfoRow[] = [
    { label: 'Club', value: loanedIn ? p.extra['Loan from'] : ourClub },
    ...(loanedIn ? [{ label: 'On loan at', value: ourClub }] : []),
    ...(loanedOut ? [{ label: 'On loan at', value: p.extra['On loan at'] }] : []),
    { label: 'Squad number', value: p.squad_number },
    ...CONTRACT_FIRST.map((k) => ({ label: labelOf(k), value: p.extra[k] })),
    { label: 'Signed', value: p.extra.Signed },
    ...(loanedIn || loanedOut
      ? [
          { label: 'Loan start', value: p.extra['Loan start'] },
          { label: 'Loan expires', value: p.extra['Loan expires'] },
          {
            label: 'Wage paid by the loan club',
            value: p.extra['Loan wage paid'],
            hint: "The wage in the borrowing club's contract record, and its share of the full wage. Not yet checked against FM.",
          },
        ]
      : []),
    {
      label: 'Agreed contract',
      value: p.extra['Agreed contract'],
      hint: 'A contract in the save that starts later: a loan with an obligation to buy, or a transfer or renewal already agreed. Not yet checked against FM.',
    },
    { label: 'Value', value },
    ...contractCols
      .filter((c) => !CONTRACT_FIRST.includes(c.key) && c.key !== 'Transfer Value')
      .map((c) => ({ label: c.label || c.key, value: p.extra[c.key], hint: c.description })),
  ]
  const personal: InfoRow[] = [
    { label: 'Name', value: p.name },
    { label: 'Full name', value: p.extra['Full name'] },
    { label: 'Age', value: p.age },
    { label: 'Date of birth', value: isoDate(p.extra['Date of birth']) },
    {
      label: 'Nationality',
      value: p.nation && (
        <>
          <Flag nation={p.nation} />
          <span className="truncate">{p.nation}</span>
        </>
      ),
    },
    {
      label: 'Other nationality',
      value: p.second_nation && (
        <>
          <Flag nation={p.second_nation} />
          <span className="truncate">{p.second_nation}</span>
        </>
      ),
    },
    { label: 'Personality', value: p.personality },
    {
      label: 'Media handling',
      value: mediaHandling((k) => Number(p.extra[k]) || null, config.mediaHandling),
    },
    { label: 'Height', value: p.height_cm ? `${p.height_cm} cm` : null },
  ]
  // Stats in boxes (General, Attacking…), as set in Settings → Contract & Stats
  const groups = new Map<string, InfoRow[]>()
  // Condition and morale (from the save) lead the General box
  const now: InfoRow[] = [
    { label: 'Condition', value: p.extra.Condition },
    { label: 'Morale', value: p.extra.Morale },
  ].filter((r) => r.value)
  if (now.length) groups.set('General', now)
  for (const c of config.views.stats.columns) {
    if (p.extra[c.key] === undefined) continue
    const g = statGroup(c)
    groups.set(g, [
      ...(groups.get(g) ?? []),
      { label: c.label || c.key, value: p.extra[c.key], hint: c.description },
    ])
  }
  return (
    // Personal, contract and stat cards flow into the columns, no gaps under short cards
    <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4 [&>*]:mb-4 [&>*]:break-inside-avoid">
      <InfoCard title="Personal" rows={personal} />
      <InfoCard title="Contract" rows={contract} />
      {groups.size > 0 ? (
        [...groups].map(([g, rows]) => (
          <InfoCard key={g} title={season ? `${g} · ${season}` : g} rows={rows} />
        ))
      ) : (
        <p className="text-sm text-muted">No stats yet: import a save or a stats view.</p>
      )}
    </div>
  )
}

/** FM's height tables: where the player's Jumping (and Aerial) Reach sits for his height. */
export function ReachLines({
  height,
  attributes,
  goalkeeper,
}: {
  height: number | null
  attributes: Record<string, AttributeValue>
  /** Aerial Reach is a goalkeeping attribute: only shown for keepers. */
  goalkeeper: boolean
}) {
  const rows = (
    [
      ['jumping', 'Jumping Reach'],
      ...(goalkeeper ? ([['aerial', 'Aerial Reach']] as const) : []),
    ] as const
  )
    .map(([kind, name]) => {
      const value = attrNumber(attributes[name])
      const range = height ? reachForHeight(kind, height) : null
      return value !== null && range ? { name, value, range } : null
    })
    .filter((x) => x !== null)
  if (!rows.length) return null
  return (
    <>
      {rows.map((r) => (
        <Tooltip
          key={r.name}
          title={`${r.name} for his height`}
          text={`At ${height} cm FM gives ${r.range[0]} (poor leap) to ${r.range[r.range.length - 1]} (good leap). In FM reach comes mostly from height; where a player sits in the range shows whether he jumps better or worse than his height alone would give.`}
        >
          <span tabIndex={0} className="cursor-help text-xs text-muted">
            {r.name} {r.value} at {height} cm: {reachBand(r.value, r.range)}
          </span>
        </Tooltip>
      ))}
    </>
  )
}

/** Season stats and pizza of a squad player, measured against the world database. */
function SquadSeasonStats({ player }: { player: PlayerRow }) {
  const career = useCurrentCareer()
  const { data, isPending } = useWorld(career.id)
  const pool = useMemo(
    () =>
      data?.file.rows.map((r) => ({
        id: r[0],
        positions: r[7],
        league: r[28] ?? null,
        women: r[30] === 1,
      })) ?? [],
    [data],
  )
  if (player.fm_uid == null)
    return <p className="text-sm text-muted">No FM Unique ID yet: import your save first.</p>
  if (isPending) return <p className="text-sm text-muted">Opening the world database…</p>
  const league = data?.file.rows.find((r) => r[0] === player.fm_uid)?.[28] ?? null
  return (
    <SeasonStatsPanel
      uid={player.fm_uid}
      positions={player.positions}
      pool={pool}
      league={league}
      name={player.name}
    />
  )
}

/** The player's squad plan (sell, loan out, move to, competing with). */
function PlanCard({ player }: { player: PlayerRow }) {
  const career = useCurrentCareer()
  const { data: squad } = usePlayers(career.id)
  if (!squad) return null
  return (
    <section className="mt-4 card p-4">
      <h2 className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">Plan</h2>
      <PlanEditor key={JSON.stringify(player.extra)} player={player} squad={squad} />
    </section>
  )
}
