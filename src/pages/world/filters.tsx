import { CheckList } from '../../components/CheckList'
import { leagueName } from '../../world/leagues'
import { caBaseText } from '../../world/caHistory'
import { InfoTip } from '../../components/ChartFrame'
import { SOURCE_NAMES } from '../../world/benchmarks'
import { seasonText } from '../../data/seasons'
import { isoDate } from '../../lib/format'
import { METRICS } from '../../world/stats'
import { SearchInput } from '../../components/TextInput'
import { PositionChips } from '../../components/PositionChips'
import { type FilterDef, MenuToggle, Segmented } from '../../components/filters/FilterBar'
import { traitNames } from '../../data/traits'
import { input, EXPIRY_TEXT } from './shared'
import type { AppConfig } from '../../data/config'
import type { PlayerRow } from '../../data/db'
import type { useWorld } from '../../world/hooks'
import type { WorldResults, WorldUrlState } from './hooks'

/** Every World filter: its chip summary, how to clear it, and its editor. */
export function worldFilterDefs(
  s: WorldUrlState,
  r: WorldResults,
  ctx: {
    config: AppConfig
    data: NonNullable<ReturnType<typeof useWorld>['data']>
    mySquad: PlayerRow[]
  },
): FilterDef[] {
  const {
    positions,
    setPositions,
    traits,
    setTraits,
    newgens,
    setNewgens,
    women,
    setWomen,
    ageMin,
    ageMinField,
    ageMax,
    ageMaxField,
    regionId,
    setRegionId,
    nationList,
    setNationList,
    clubList,
    setClubList,
    leagueSort,
    setLeagueSort,
    caMin,
    caMinField,
    paMin,
    paMinField,
    caMove,
    caMoveField,
    leagues,
    setLeagues,
    minLevel,
    minLevelField,
    weigh,
    expiring,
    setExpiring,
    freeAgents,
    setFreeAgents,
    foot,
    setFoot,
    targets,
    setTargets,
    better,
    setBetter,
    betterBy,
    setBetterBy,
    betterNField,
    youth,
    setYouth,
    like,
    setLike,
    likeBy,
    setLikeBy,
    minMinutes,
    minMinutesField,
    setSorts,
  } = s
  const {
    setCaSince,
    caOptions,
    newSince,
    setNewSince,
    newOptions,
    caThen,
    caSinceText,
    profile,
    benchSource,
    levelLeagues,
    myLeague,
    saveBench,
    targetChecks,
    profileScoreMap,
    betterRow,
    betterScore,
    betterNeed,
    role,
    traitOptions,
    leagueOptions,
    clubOptions,
    nationOptions,
  } = r
  const { config, data, mySquad } = ctx
  // Filters: each with its chip summary, how to clear it, and its editor
  const numBox =
    'min-h-10 w-20 rounded-lg border border-border bg-surface-2 px-3 text-base md:text-sm'
  const benchSet = config.benchmarks
  const levelNames = levelLeagues.map((id) =>
    leagueName(id, data.file.leagues?.[String(id)], config.competitions),
  )
  const compareDef: FilterDef = {
    id: 'compare',
    label: 'Compare with',
    active: benchSet.scope === 'level',
    summary: `Your league's level${myLeague !== null && levelNames[0] ? ` (${levelNames[0]})` : ''}`,
    clear: () => saveBench.mutate({ ...benchSet, scope: 'top' }),
    editor: (
      <div className="grid gap-3 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Compare performances with"
            value={benchSet.scope}
            onChange={(scope) => saveBench.mutate({ ...benchSet, scope })}
            options={[
              ['top', 'Top leagues'],
              ['level', "Your league's level"],
            ]}
          />
          <InfoTip
            label="About comparing"
            text={`Who sets the scale for percentiles, profile scores and pizzas, and where the average and elite lines come from, for the whole app. Top leagues: players ranked against the regulars of your top leagues (the latest season's list in Settings › Benchmarks), lines from ${SOURCE_NAMES.pdf} or worked out from your save. Your league's level: the ${benchSet.topLeagues} leagues closest in level to yours, lines worked out from your save, for lower-league saves (the number of leagues is in Settings › Benchmarks).`}
          />
        </span>
        {benchSet.scope === 'top' ? (
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
            Lines from
            <Segmented
              label="Benchmark lines from"
              value={benchSet.source}
              onChange={(source) => saveBench.mutate({ ...benchSet, source })}
              options={[
                ['pdf', SOURCE_NAMES.pdf],
                ['world', SOURCE_NAMES.world],
              ]}
            />
          </span>
        ) : levelNames.length ? (
          <p className="text-xs text-muted">
            {levelNames[0]} and the {levelNames.length - 1} leagues closest to it in level:{' '}
            {levelNames.slice(1).join(', ')}.
          </p>
        ) : (
          <p className="text-xs text-amber-300">
            Your club&apos;s league has no level in this save: comparing with everyone.
          </p>
        )}
        {saveBench.isPending && <span className="text-xs text-muted">Saving…</span>}
        {saveBench.error && (
          <span className="text-xs text-red-400">Not saved: {saveBench.error.message}</span>
        )}
      </div>
    ),
  }
  // Find similar: the player picked, and what is compared
  const likeRow = like ? (data.file.rows.find((r) => r[0] === like) ?? null) : null
  const likeName = likeRow?.[1] ?? 'a player'
  const likeHas = likeBy === 'attrs' ? !!role : !!profileScoreMap?.get(like)
  const likeDef: FilterDef = {
    id: 'like',
    label: 'Similar to',
    active: !!like,
    summary: `${likeName} · ${likeBy === 'attrs' ? (role?.name ?? 'attributes') : (profile?.name ?? 'performances')}`,
    clear: () => {
      setLike(0)
      setSorts([])
    },
    editor: (
      <span className="grid gap-2 text-xs text-muted">
        {!like ? (
          'Open a player and press Find similar.'
        ) : (
          <>
            <span className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Similar in"
                value={likeBy}
                onChange={(v) => {
                  setLikeBy(v)
                  setSorts([])
                }}
                options={[
                  ['attrs', 'Attributes'],
                  ['stats', 'Performances'],
                ]}
              />
              <InfoTip
                label="About similar"
                text="Attributes: the role's key attributes (counting double) and preferred ones, plus how close the role fits are; the role is the one picked in Rank. Performances: the stat profile's figures as percentiles this season, compared figure by figure; the profile is the one picked in Rank. 100 is the same player; the list is sorted by it. Position, age and the other filters still apply."
              />
            </span>
            {likeBy === 'attrs'
              ? role
                ? `${likeName} in ${role.name}: key and preferred attributes, and rating.`
                : 'Pick a role in Rank: its attributes are compared.'
              : !profile
                ? 'Pick a stat profile in Rank: its figures are compared.'
                : likeHas
                  ? `${likeName}'s ${profile.name} figures this season.`
                  : `${likeName} has no ${profile.name} figures this season (not enough minutes, or not in its positions): compare attributes.`}
          </>
        )}
      </span>
    ),
  }
  const filterDefs: FilterDef[] = [
    ...(like ? [likeDef] : []),
    compareDef,
    {
      id: 'pos',
      label: 'Position',
      active: positions.length > 0,
      summary: positions.join(', '),
      clear: () => setPositions([]),
      editor: (
        <PositionChips codes={config.positionOrder} value={positions} onChange={setPositions} />
      ),
      wide: true,
    },
    {
      id: 'age',
      label: 'Age',
      active: !!(ageMin || ageMax),
      summary: ageMin && ageMax ? `${ageMin}–${ageMax}` : ageMin ? `${ageMin}+` : `up to ${ageMax}`,
      clear: () => (ageMinField.onSearch(''), ageMaxField.onSearch('')),
      editor: (
        <span className="flex items-center gap-2 text-sm text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={2}
            placeholder="from"
            {...ageMinField}
            className={numBox}
          />
          –
          <SearchInput
            inputMode="numeric"
            maxLength={2}
            placeholder="to"
            {...ageMaxField}
            className={numBox}
          />
          <span className="text-xs">Enter to apply</span>
        </span>
      ),
    },
    {
      id: 'nation',
      label: 'Nationality',
      active: nationList.length > 0,
      summary: nationList.length > 2 ? `${nationList.length} nations` : nationList.join(', '),
      clear: () => setNationList([]),
      editor: (
        <CheckList
          inline
          value={nationList}
          placeholder="Nations"
          onChange={setNationList}
          options={nationOptions}
        />
      ),
    },
    {
      id: 'region',
      label: 'Region',
      active: !!regionId,
      summary: config.regions.find((r) => r.id === regionId)?.name ?? regionId,
      clear: () => setRegionId(''),
      editor: (
        <select value={regionId} onChange={(e) => setRegionId(e.target.value)} className={input}>
          <option value="">Any region</option>
          {config.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      ),
    },
    {
      id: 'league',
      label: 'League',
      active: leagues.length > 0,
      summary:
        leagues.length > 2
          ? `${leagues.length} leagues`
          : leagues.map((l) => leagueOptions.find((o) => o.value === l)?.label ?? l).join(', '),
      clear: () => setLeagues([]),
      editor: (
        <CheckList
          inline
          value={leagues}
          placeholder="Leagues"
          onChange={setLeagues}
          options={leagueOptions}
          tools={
            <Segmented
              label="Sort leagues"
              value={leagueSort}
              onChange={setLeagueSort}
              options={[
                ['level', 'Level'],
                ['az', 'A–Z'],
              ]}
            />
          }
        />
      ),
      wide: true,
    },
    {
      id: 'club',
      label: 'Club',
      active: clubList.length > 0,
      summary:
        clubList.length > 2
          ? `${clubList.length} clubs`
          : clubList.map((c) => clubOptions.find((o) => o.value === c)?.label ?? c).join(', '),
      clear: () => setClubList([]),
      editor: (
        <CheckList
          inline
          value={clubList}
          placeholder={leagues.length ? 'Clubs in the leagues picked' : 'Clubs'}
          onChange={setClubList}
          options={clubOptions}
        />
      ),
      wide: true,
    },
    {
      id: 'level',
      label: 'Level',
      active: !!minLevel,
      summary: `${minLevel}+`,
      clear: () => minLevelField.onSearch(''),
      editor: (
        <span className="grid gap-1 text-xs text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={3}
            placeholder="from"
            {...minLevelField}
            className={numBox}
          />
          The league&apos;s strength 0–100 (average reputation of its clubs).
        </span>
      ),
    },
    {
      id: 'contract',
      label: 'Contract',
      active: !!expiring,
      summary: `ends within ${EXPIRY_TEXT[expiring || '12']}${freeAgents ? ', free agents' : ''}`,
      clear: () => setExpiring(''),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <Segmented
            label="Contract ends within"
            value={expiring}
            onChange={setExpiring}
            options={[
              ['', 'Any'],
              ['6', '6 months'],
              ['12', '1 year'],
              ['24', '2 years'],
            ]}
          />
          <MenuToggle
            checked={freeAgents}
            onChange={setFreeAgents}
            hint="Players without a club, so without a contract"
          >
            Include free agents
          </MenuToggle>
          {data?.file.meta.gameDate
            ? `Counted from the in-game date, ${isoDate(data.file.meta.gameDate)}.`
            : 'The world file has no in-game date: import the save again.'}
        </span>
      ),
    },
    {
      id: 'foot',
      label: 'Foot',
      active: !!foot,
      summary: foot === 'left' ? 'Left-footed' : 'Right-footed',
      clear: () => setFoot(''),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <Segmented
            label="Stronger foot"
            value={foot}
            onChange={setFoot}
            options={[
              ['', 'Any'],
              ['left', 'Left'],
              ['right', 'Right'],
            ]}
          />
          The stronger foot; a player as strong with both counts for either.
        </span>
      ),
    },
    {
      id: 'targets',
      label: 'Targets',
      active: targets,
      summary: profile ? `${profile.name} targets` : 'rank by a profile',
      clear: () => setTargets(false),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <MenuToggle
            checked={targets}
            onChange={setTargets}
            hint="Every figure with a target reaches its line"
          >
            Only players meeting the profile&apos;s targets
          </MenuToggle>
          {!profile
            ? 'Rank by a stat profile first (Rank).'
            : !targetChecks.length
              ? `${profile.name} has no targets: set them in Settings › Stat profiles.`
              : `${targetChecks.length} target${targetChecks.length > 1 ? 's' : ''}: ${targetChecks
                  .map(
                    (t) =>
                      `${METRICS.find((m) => m.key === t.key)?.label ?? t.key} ${t.target === 'elite' ? 'elite' : 'above average'}${t.line ? '' : ' (no line from this source: not checked)'}`,
                  )
                  .join(', ')}. Lines from ${SOURCE_NAMES[benchSource]}.`}
        </span>
      ),
    },
    {
      id: 'better',
      label: 'Better than',
      active: !!better,
      summary: `${betterRow?.[1] ?? 'a player'}: ${
        betterBy === 'score'
          ? 'higher score'
          : `better in ${betterNeed} of ${profile?.metrics.length ?? '–'}`
      }`,
      clear: () => setBetter(0),
      editor: (
        <span className="grid gap-2 text-xs text-muted">
          <label className="grid gap-1">
            Your player
            <select
              value={better || ''}
              onChange={(e) => setBetter(Number(e.target.value) || 0)}
              className={input}
            >
              <option value="">Choose…</option>
              {better && !mySquad.some((p) => p.fm_uid === better) && (
                <option value={better}>{betterRow?.[1] ?? 'Not in this world file'}</option>
              )}
              {mySquad.map((p) => (
                <option key={p.id} value={p.fm_uid!}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {!!better && (
            <>
              <Segmented
                label="Better how"
                value={betterBy}
                onChange={setBetterBy}
                options={[
                  ['score', 'Higher profile score'],
                  ['figures', 'Better in figures'],
                ]}
              />
              {betterBy === 'figures' && (
                <span className="flex items-center gap-2">
                  At least
                  <SearchInput
                    inputMode="numeric"
                    maxLength={2}
                    placeholder={String(profile?.metrics.length ?? '')}
                    {...betterNField}
                    className={`${numBox} w-16`}
                  />
                  of {profile?.metrics.length ?? '–'} figures
                </span>
              )}
              {!profile
                ? 'Rank by a stat profile first (Rank): the comparison uses its figures.'
                : betterBy === 'score' && betterScore === null
                  ? `${betterRow?.[1] ?? 'He'} has no ${profile.name} score this season (not enough minutes, or not in its positions): use “Better in figures”.`
                  : betterBy === 'score'
                    ? `${profile.name} score above ${betterScore}${weigh ? ' (weighed by level)' : ''}.`
                    : `Better than him in at least ${betterNeed} of the ${profile.metrics.length} ${profile.name} figures (lower where lower is better).`}
            </>
          )}
        </span>
      ),
    },
    {
      id: 'minutes',
      label: 'Minutes',
      active: !!minMinutes,
      summary: `${minMinutes}+`,
      clear: () => minMinutesField.onSearch(''),
      editor: (
        <span className="grid gap-1 text-xs text-muted">
          <SearchInput
            inputMode="numeric"
            maxLength={4}
            placeholder="from"
            {...minMinutesField}
            className={`${numBox} w-24`}
          />
          In the season and competitions picked under Stats.
        </span>
      ),
    },
    ...(config.showHidden
      ? [
          {
            id: 'capa',
            label: 'CA / PA',
            active: !!(caMin || paMin || (caThen && caMove)),
            summary: [
              caMin && `CA ${caMin}+`,
              paMin && `PA ${paMin}+`,
              caThen &&
                caMove &&
                `CA ${Number(caMove) > 0 ? '+' : ''}${Number(caMove)} since ${caSinceText}`,
            ]
              .filter(Boolean)
              .join(' · '),
            clear: () => (
              caMinField.onSearch(''),
              paMinField.onSearch(''),
              caMoveField.onSearch('')
            ),
            editor: (
              <span className="grid gap-3">
                <span className="flex items-center gap-2 text-sm text-muted">
                  <SearchInput
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="CA"
                    {...caMinField}
                    className={numBox}
                  />
                  <SearchInput
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="PA"
                    {...paMinField}
                    className={numBox}
                  />
                  <span className="text-xs">at least</span>
                </span>
                {caThen ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                    <SearchInput
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="±"
                      {...caMoveField}
                      className={numBox}
                    />
                    <span className="text-xs">CA change since</span>
                    {caOptions.length > 1 ? (
                      <select
                        aria-label="CA change since"
                        value={caThen.start ? 'start' : String(caThen.season)}
                        onChange={(e) => setCaSince(e.target.value)}
                        className="min-h-10 rounded-lg border border-border bg-surface-2 px-2 text-sm text-text"
                      >
                        {caOptions.map((c) => (
                          <option key={c.value} value={c.value}>
                            {caBaseText(c, seasonText)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs">{caSinceText}</span>
                    )}
                    <span className="w-full text-xs">
                      10: gained at least 10 · −10: lost at least 10
                    </span>
                  </span>
                ) : (
                  <span className="text-xs text-muted">
                    CA change: from your next save import on (each import keeps every player&apos;s
                    CA).
                  </span>
                )}
              </span>
            ),
          },
        ]
      : []),
    ...(traitOptions.length
      ? [
          {
            id: 'traits',
            label: 'Traits',
            active: traits.length > 0,
            summary: traits.map((b) => traitNames(b, config.traitNames)[0]).join(', '),
            clear: () => setTraits([]),
            editor: (
              <CheckList
                inline
                value={traits}
                placeholder="Traits"
                onChange={setTraits}
                options={traitOptions.map((t) => ({ value: t.bit, label: t.name }))}
              />
            ),
            wide: true,
          },
        ]
      : []),
    {
      id: 'include',
      label: 'More',
      active: newgens || !!newSince || women || youth,
      summary: [
        newSince ? `new since ${isoDate(newSince)}` : newgens && 'newgens only',
        women && "women's clubs",
        youth && 'youth / reserve',
      ]
        .filter(Boolean)
        .join(' · '),
      clear: () => {
        setNewgens(false)
        setNewSince('')
        setWomen(false)
        setYouth(false)
      },
      editor: (
        <span className="grid gap-1">
          <MenuToggle
            checked={newgens}
            onChange={setNewgens}
            hint="Players the game made, by their IDs"
          >
            Newgens only
          </MenuToggle>
          <label className="flex min-h-10 flex-wrap items-center gap-2 px-2 text-sm">
            <span className="flex items-center gap-1">
              New since
              <InfoTip
                label="About New since"
                text="Only the newgens the game made after an earlier import, e.g. the youth intakes since then: the game numbers the players it makes in order, so they have higher IDs than any player at that import. Each import is kept from now on; before that, each season's first import and its latest."
              />
            </span>
            {newOptions.length ? (
              <select
                aria-label="New since"
                value={newSince}
                onChange={(e) => setNewSince(e.target.value)}
                className="min-h-10 rounded-lg border border-border bg-surface-2 px-2 text-sm text-text"
              >
                <option value="">Any time</option>
                {newOptions.map((m, i) => (
                  <option key={m.date} value={m.date}>
                    {i === 0 ? 'Last import · ' : ''}
                    {isoDate(m.date)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-muted">from your next save import on</span>
            )}
          </label>
          <MenuToggle checked={women} onChange={setWomen}>
            Include players at women&apos;s clubs
          </MenuToggle>
          <MenuToggle
            checked={youth}
            onChange={setYouth}
            hint="Their stats are from youth and reserve games"
          >
            Include youth and reserve team players
          </MenuToggle>
        </span>
      ),
    },
  ]

  return filterDefs
}
