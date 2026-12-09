import { ArrowLeft, Scale } from 'lucide-react'
import { leagueName, levelOf } from '../world/leagues'
import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { NotesPanel } from '../components/NotesPanel'
import { ProfileStrip, ProfileTab, ProfileTabs } from '../components/profile/Profile'
import { FindSimilar } from '../components/profile/FindSimilar'
import { FocusButton } from '../components/WhichFocus'
import { PlayerBanner } from '../components/profile/PlayerBanner'
import { ClubCrest, Flag } from '../components/Pictures'
import { InfoCard } from '../components/profile/InfoCard'
import { isoDate } from '../lib/format'
import { mediaHandling } from '../lib/mediaHandling'
import { SeasonStatsPanel } from '../components/profile/SeasonStatsPanel'
import { Placeholder } from '../components/ui'
import { isGoalkeeper } from '../data/attributeInfo'
import { usePlayers } from '../data/hooks'
import { useCurrentCareer } from '../lib/career'
import { compareUrlWith } from '../lib/compare'
import { useConfig } from '../lib/config'
import { eur, eurWagePerYear } from '../lib/money'
import { useUrlState, oneOf } from '../lib/urlState'
import { useWorld } from '../world/hooks'
import { rowToPlayer } from '../world/world'
import { ReachLines } from './PlayerDetail'
import { type ProfileData } from '../components/profile/shared'

type Tab = 'profile' | 'stats' | 'contract' | 'notes'

export function WorldPlayer() {
  const { id = '' } = useParams()
  const career = useCurrentCareer()
  const config = useConfig()
  const navigate = useNavigate()
  const [tab, setTab] = useUrlState<Tab>(
    'tab',
    'profile',
    oneOf({ profile: true, stats: true, contract: true, notes: true }),
  )
  const { data, isPending, error } = useWorld(career.id)
  const { data: squad } = usePlayers(career.id)

  const p = useMemo(() => {
    const row = data?.file.rows.find((r) => String(r[0]) === id)
    return row && data ? rowToPlayer(data.file, row) : null
  }, [data, id])
  // Everyone the stat profiles compare him with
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

  if (isPending) return <p className="text-sm text-muted">Opening the world database…</p>
  if (error) return <Placeholder>{error.message}</Placeholder>
  if (!p) return <Placeholder>Player not found in the world database.</Placeholder>

  const mine = squad?.find((s) => s.fm_uid === p.id)
  const row = data?.file.rows.find((r) => r[0] === p.id)
  const level = row ? levelOf(row, data?.file.leagues, data?.file.clubLevels) : null
  const hasReach = p.height !== null && p.attributes['Jumping Reach'] !== undefined

  const profile: ProfileData = {
    positions: p.positions,
    ratings: p.ratings,
    attributes: p.attributes,
    feet: [p.footLeft, p.footRight],
    info: [
      {
        label: 'Club',
        value: (
          <>
            <ClubCrest id={p.clubId} />
            <span className="truncate" title={p.club ?? undefined}>
              {p.club ?? 'Free agent'}
            </span>
          </>
        ),
      },
      {
        label: 'Based in',
        value: p.basedIn && (
          <>
            <Flag nation={p.basedIn} />
            <span className="truncate">{p.basedIn}</span>
          </>
        ),
      },
      {
        label: 'League',
        value:
          p.league != null
            ? leagueName(p.league, data?.file.leagues?.[String(p.league)], config.competitions)
            : null,
      },
      {
        label: 'Level',
        value: level ? `${level.from === 'club' ? '≈' : ''}${level.level} / 100` : null,
      },
      { label: 'Height', value: p.height ? `${p.height} cm` : null },
      { label: 'Personality', value: p.personality },
      { label: 'Value', value: eur(p.value) },
    ],
    summary: [p.height ? `${p.height} cm` : '', p.personality ?? '', eur(p.value) ?? ''],
    traits: p.traits.join(','),
    hidden: config.showHidden
      ? [
          { label: 'CA', value: p.ca, strong: true },
          { label: 'PA', value: p.pa, strong: true },
          ...Object.entries(p.hidden).map(([label, value]) => ({ label, value })),
        ]
      : null,
    sections: hasReach
      ? [
          {
            title: 'Reach',
            body: (
              <div className="grid gap-1">
                <ReachLines
                  height={p.height}
                  attributes={p.attributes}
                  goalkeeper={isGoalkeeper(p.positions)}
                />
              </div>
            ),
          },
        ]
      : [],
    goalkeeper: isGoalkeeper(p.positions),
  }

  const tabs: [Tab, string][] = [
    ['profile', 'Profile'],
    ['stats', 'Stats'],
    ['contract', 'Contract'],
    ['notes', 'Notes'],
  ]

  return (
    <>
      <Link
        to="/world"
        className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> World
      </Link>

      <PlayerBanner
        faceId={p.id}
        name={p.name}
        positions={p.positions}
        age={p.age}
        nation={p.nation}
        club={p.club ? { id: p.clubId, name: p.club } : null}
        extra={
          mine && (
            <Link to={`/squad/${mine.id}`} className="font-semibold text-accent hover:underline">
              In your squad →
            </Link>
          )
        }
        action={
          // Compare: your squad's copy when he is yours, else the world player
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate(compareUrlWith(mine ? mine.id : `w${p.id}`))}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface/60 px-3 text-sm font-semibold hover:bg-surface-2"
            >
              <Scale className="size-4" aria-hidden />{' '}
              <span className="hidden sm:inline">Compare</span>
            </button>
            <FocusButton
              player={{
                name: p.name,
                attributes: profile.attributes,
                positions: profile.positions,
              }}
            />
            <FindSimilar uid={p.id} data={profile} />
          </span>
        }
      />

      <ProfileStrip data={profile} />
      <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'profile' && <ProfileTab data={profile} />}

      {tab === 'contract' && (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4 [&>*]:mb-4 [&>*]:break-inside-avoid">
          <InfoCard
            title="Personal"
            rows={[
              { label: 'Name', value: p.name },
              { label: 'Age', value: p.age },
              { label: 'Date of birth', value: isoDate(p.dob) },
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
                value: p.secondNation && (
                  <>
                    <Flag nation={p.secondNation} />
                    <span className="truncate">{p.secondNation}</span>
                  </>
                ),
              },
              { label: 'Personality', value: p.personality },
              {
                label: 'Media handling',
                value: mediaHandling((k) => p.hidden[k] ?? null, config.mediaHandling),
              },
              { label: 'Height', value: p.height ? `${p.height} cm` : null },
            ]}
          />
          <InfoCard
            title="Contract"
            rows={[
              {
                label: 'Club',
                value: (
                  <>
                    <ClubCrest id={p.clubId} />
                    <span className="truncate" title={p.club ?? undefined}>
                      {p.club ?? 'Free agent'}
                    </span>
                  </>
                ),
              },
              { label: 'Squad number', value: p.squadNo },
              { label: 'Wage', value: p.wage != null ? eurWagePerYear(p.wage) : null },
              { label: 'Expires', value: p.expires ? isoDate(p.expires) : null },
              { label: 'Value', value: p.value != null ? eur(p.value) : null },
            ]}
          />
        </div>
      )}

      {tab === 'stats' && (
        <SeasonStatsPanel
          uid={p.id}
          positions={p.positions}
          pool={pool}
          league={p.league}
          name={p.name}
        />
      )}

      {tab === 'notes' && <NotesPanel scope={{ kind: 'world', id: String(p.id), name: p.name }} />}
    </>
  )
}
