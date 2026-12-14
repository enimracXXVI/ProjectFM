import { ArrowLeft, Scale } from 'lucide-react'
import { ConesIcon } from '../components/ConesIcon'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FocusSelect } from '../components/FocusSelect'
import { NotesPanel } from '../components/NotesPanel'
import { SeasonStatsPanel } from '../components/profile/SeasonStatsPanel'
import { useWorld } from '../world/hooks'
import { useMemo } from 'react'
import { DevChart } from '../components/profile/DevChart'
import { ProfileStrip, ProfileTab, ProfileTabs } from '../components/profile/Profile'
import { StatusChip } from '../components/StatusChip'
import { TeamName } from '../components/TeamBadge'
import { Tooltip } from '../components/Tooltip'
import { ClubCrest, Flag } from '../components/Pictures'
import { Crest } from '../components/Crest'
import { FindSimilar } from '../components/profile/FindSimilar'
import { PlayerBanner } from '../components/profile/PlayerBanner'
import { InfoCard, type InfoRow } from '../components/profile/InfoCard'
import { formatDate, isoDate } from '../lib/format'
import { Placeholder } from '../components/ui'
import { statGroup } from '../data/columns'
import { eur } from '../lib/money'
import { mediaHandling } from '../lib/mediaHandling'
import { isGoalkeeper } from '../data/attributeInfo'
import { attributeLabel, isJoining, isLoanedIn } from '../data/config'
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
import { useUrlState, oneOf } from '../lib/urlState'
import { FOCUS_KEY } from '../training/focus'
import { TRAINING_KEYS } from '../training/individual'
import { type ProfileData } from '../components/profile/shared'

const HIDDEN_LIST = [...HIDDEN_PLAYER_ATTRS, ...PERSONALITY_KEYS.map(([, label]) => label)]

type Tab = 'profile' | 'development' | 'contract' | 'stats'

export function PlayerDetail() {
  const { id = '' } = useParams()
  const config = useConfig()
  const career = useCurrentCareer()
  const navigate = useNavigate()
  const [urlTab, setTab] = useUrlState<Tab | 'notes'>(
    'tab',
    'profile',
    oneOf({ profile: true, development: true, contract: true, stats: true, notes: true }),
  )
  // Notes moved onto the Profile tab: old links to the Notes tab land there
  const tab: Tab = urlTab === 'notes' ? 'profile' : urlTab
  const { data: p, isPending, error } = usePlayer(id)
  const { data: allSnapshots } = useSnapshots(id)
  const snapshots = allSnapshots?.filter((s) => Object.keys(s.attributes).length > 0)

  if (isPending) return <p className="text-sm text-muted">Loading…</p>
  if (error || !p) return <Placeholder>{error?.message ?? 'Player not found'}</Placeholder>

  // The focus he trains (from the save or set in Training), else the one picked here before
  const focus =
    config.trainingFocuses.find((f) => String(f.code) === p.extra[TRAINING_KEYS.focus]) ??
    config.trainingFocuses.find((f) => f.name === p.extra[FOCUS_KEY]) ??
    null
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
    name: p.name,
    squad: p,
    feet: [p.left_foot, p.right_foot],
    info: [
      { label: 'Team', value: <TeamName player={p} /> },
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
    ['contract', 'Personal & Stats'],
    ['stats', 'Season stats'],
  ]

  return (
    <>
      <Link
        to="/squad"
        className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Squad
      </Link>

      <PlayerBanner
        faceId={p.fm_uid}
        name={p.name}
        number={p.squad_number}
        badge={<StatusChip code={p.extra.status} />}
        sub={p.extra['Full name']}
        positions={p.positions}
        age={p.age}
        nation={p.nation}
        extra={!p.in_squad && <span>Left the club</span>}
        action={
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate(compareUrlWith(p.id))}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface/60 px-3 text-sm font-semibold hover:bg-surface-2"
            >
              <Scale className="size-4" aria-hidden />{' '}
              <span className="hidden sm:inline">Compare</span>
            </button>
            <FindSimilar uid={p.fm_uid} data={data} />
          </span>
        }
      />

      <ProfileStrip data={data} />
      <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'profile' && (
        <ProfileTab
          data={data}
          extra={
            <>
              <div className="grid items-start gap-4 md:grid-cols-2">
                <ContractCard player={p} club={career.club} crest={career.crest_url} />
                <FutureContractCard player={p} />
                <PlanCard player={p} />
              </div>
              <NotesPanel scope={{ kind: 'player', id: p.id }} />
            </>
          }
          footer={
            latest && (
              <>
                Last updated {formatDate(latest.created_at)}
                {latest.season ? ` · season ${latest.season}` : ''}
                {previous && ` · changes compared with ${formatDate(previous.created_at)}`}
              </>
            )
          }
        />
      )}

      {tab === 'development' && (
        <DevChart snapshots={allSnapshots ?? []} goalkeeper={data.goalkeeper} />
      )}

      {tab === 'contract' && <ContractAndStats player={p} season={career.current_season ?? null} />}

      {tab === 'stats' && <SquadSeasonStats player={p} />}
    </>
  )
}

/**
 * The stored agreed contract ("Club from d/m/yyyy to d/m/yyyy, €X p/a") split into its club,
 * start, end and wage.
 */
export function splitAgreed(text: string | undefined): {
  club?: string
  from?: string
  to?: string
  wage?: string
} {
  if (!text) return {}
  const m = text.match(/^(.*) from (\d+\/\d+\/\d+)(?: to (\d+\/\d+\/\d+))?(?:, (.+))?$/)
  if (!m) return { club: text }
  return { club: m[1], from: m[2], to: m[3], wage: m[4] }
}

/**
 * A contract in the save that starts later (a transfer, a loan's obligation to buy or a renewal
 * already agreed): its own box. The club's crest comes from the world database by name.
 */
function FutureContractCard({ player: p }: { player: PlayerRow }) {
  const career = useCurrentCareer()
  const { data } = useWorld(career.id)
  const f = splitAgreed(p.extra['Agreed contract'])
  const crest = useMemo(() => {
    if (!f.club || !data) return null
    const r = data.file.rows.find((x) => x[5] === f.club && x[23] != null)
    return r ? r[23] : null
  }, [data, f.club])
  if (!f.club) return null
  return (
    <InfoCard
      title="Future contract"
      rows={[
        {
          label: 'Club',
          value: (
            <>
              <ClubCrest id={crest} />
              <span className="truncate" title={f.club}>
                {f.club}
              </span>
            </>
          ),
          hint: 'A contract in the save that starts later: a transfer, a loan with an obligation to buy, or a renewal already agreed.',
        },
        { label: 'From', value: f.from },
        { label: 'To', value: f.to },
        { label: 'Wage', value: f.wage },
      ]}
    />
  )
}

/** Contract keys shown in this order at the top of the Contract box. */
const CONTRACT_FIRST = ['Playing Time', 'Contract Status', 'Wage', 'Expires']

/** The contract box, and for a player on loan (either way) the loan's own box (Profile tab). */
function ContractCard({
  player: p,
  club,
  crest,
}: {
  player: PlayerRow
  club: string
  /** Your club's crest (the career's). */
  crest: string | null
}) {
  const config = useConfig()
  const contractCols = config.views.contract.columns
  const labelOf = (key: string) => contractCols.find((c) => c.key === key)?.label || key
  const value =
    p.extra['Transfer Value'] ?? (p.extra.Value ? eur(Number(p.extra.Value)) : undefined)
  // On loan here: the owning club holds the contract (as FM and sortitoutsi show it)
  const loanedIn = isLoanedIn(p)
  const loanedOut = p.extra.team === 'loan' && !!p.extra['On loan at']
  // The save's club of a player is where he plays: for one loaned out, the borrowing club
  const playsAt = (name: string | undefined) => (
    <>
      <ClubCrest id={p.extra['Club ID']} />
      <span className="truncate" title={name}>
        {name}
      </span>
    </>
  )
  const ourClub = loanedOut ? (
    <>
      <Crest url={crest} className="size-4" />
      <span className="truncate" title={club}>
        {club}
      </span>
    </>
  ) : (
    playsAt(club)
  )
  // Joining: still his current club's player (the crest is that club's)
  const joining = isJoining(p)
  const currentClub = playsAt(p.extra['Contract club'])
  const loan = loanedIn || loanedOut
  const squadNumber = {
    label: 'Squad number',
    value: joining ? p.extra['Current squad number'] : p.squad_number,
  }
  const playingTime = { label: labelOf('Playing Time'), value: p.extra['Playing Time'] }
  // Same row order in both boxes: club, squad number, playing time, wage, dates, the rest.
  // Playing time is the owning club's contract status (fmsave reads it from that contract);
  // the save's squad number is the one at the club he plays for, so on a loan it goes in Loan.
  const contract: InfoRow[] = [
    {
      label: 'Club',
      value: loanedIn
        ? p.extra['Loan from']
        : joining && p.extra['Contract club']
          ? currentClub
          : ourClub,
    },
    ...(loan ? [] : [squadNumber]),
    playingTime,
    { label: labelOf('Wage'), value: p.extra.Wage },
    { label: 'Signed', value: p.extra.Signed },
    { label: labelOf('Expires'), value: p.extra.Expires },
    { label: labelOf('Contract Status'), value: p.extra['Contract Status'] },
    { label: 'Value', value },
    ...contractCols
      .filter((c) => !CONTRACT_FIRST.includes(c.key) && c.key !== 'Transfer Value')
      .map((c) => ({ label: c.label || c.key, value: p.extra[c.key], hint: c.description })),
  ]
  const loanRows: InfoRow[] = [
    { label: 'Club', value: loanedIn ? ourClub : playsAt(p.extra['On loan at']) },
    squadNumber,
    {
      label: 'Wage paid',
      value: p.extra['Loan wage paid'],
      hint: "The wage in the borrowing club's contract record, and its share of the full wage.",
    },
    { label: 'Start', value: p.extra['Loan start'] },
    { label: labelOf('Expires'), value: p.extra['Loan expires'] },
  ]
  return (
    <>
      <InfoCard title="Contract" rows={contract} />
      {loan && <InfoCard title="Loan" rows={loanRows} />}
    </>
  )
}

function ContractAndStats({ player: p, season }: { player: PlayerRow; season: string | null }) {
  const config = useConfig()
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
    // Personal and stat cards flow into the columns, no gaps under short cards
    <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4 [&>*]:mb-4 [&>*]:break-inside-avoid">
      <InfoCard title="Personal" rows={personal} />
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
  return (
    <SeasonStatsPanel
      uid={player.fm_uid}
      positions={player.positions}
      pool={pool}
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
    <section className="min-w-0 card p-4">
      <PlanEditor key={JSON.stringify(player.extra)} player={player} squad={squad} />
    </section>
  )
}
