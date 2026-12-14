import { clsx } from 'clsx'
import { CopyName } from '../../components/CopyName'
import { Face, Flag } from '../../components/Pictures'
import { PositionPills } from '../../components/PositionPills'
import { Link } from 'react-router-dom'
import { StatusChip } from '../../components/StatusChip'
import { TeamBadge } from '../../components/TeamBadge'
import { FIELD_INFO } from '../../data/attributeInfo'
import { attributeLabel } from '../../data/config'
import { playerMark } from '../../lib/loanStyle'
import { attrColor, formatAttr } from '../../lib/attributes'
import { PlanChips } from '../../components/Plans'
import { planOf } from '../../lib/plans'
import { STAR_KEYS } from './columns'
import { CaChange } from '../../components/CaSwings'
import { ScoreCell, SortHeader } from './parts'
import { TRAINING_COLS } from './trainingCells'
import { TrainingSelect, FocusCell } from './Training'
import { padDates } from '../../lib/format'

import type { SquadState } from './useSquad'

export function SquadTable({ s }: { s: SquadState }) {
  const {
    config,
    isPast,
    data,
    view,
    layout,
    role,
    sorts,
    setEditing,
    profileCols,
    selectedRole,
    fits,
    training,
    trait,
    setTrait,
    traitsOf,
    players,
    sections,
    extraView,
    extraCols,
    toggleSort,
  } = s
  return (
    <div
      className={clsx(
        'overflow-x-auto rounded-xl border border-border md:block',
        layout === 'table' ? 'block' : 'hidden',
      )}
    >
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-[2] bg-surface-2 text-left text-xs tracking-wide text-muted uppercase">
          {view === 'attributes' && (
            <tr className="border-b border-border">
              <th className="sticky left-0 z-[1] bg-surface-2 shadow-[inset_-1px_0_0_var(--color-border)]" />
              {sections.map((s, i) => (
                <th
                  key={i}
                  colSpan={s.attributes.length}
                  className="border-l-2 border-border px-2 pt-2 pb-1 text-center font-semibold text-text/80"
                >
                  {s.label}
                </th>
              ))}
            </tr>
          )}
          <tr>
            <SortHeader
              col="name"
              label="Player"
              info={FIELD_INFO.Player}
              sorts={sorts}
              onSort={toggleSort}
              sticky
            />
            {view === 'traits' ? (
              <>
                <SortHeader col="positions" label="Position" sorts={sorts} onSort={toggleSort} />
                <SortHeader
                  col="tr:count"
                  label="No."
                  title="Number of traits"
                  sorts={sorts}
                  onSort={toggleSort}
                />
                <th className="px-4 py-2 font-normal">Traits</th>
              </>
            ) : view === 'training' ? (
              <>
                <SortHeader col="positions" label="Position" sorts={sorts} onSort={toggleSort} />
                {TRAINING_COLS.map(([key, label]) => (
                  <SortHeader
                    key={key}
                    col={`t:${key}`}
                    label={label}
                    sorts={sorts}
                    onSort={toggleSort}
                  />
                ))}
              </>
            ) : view === 'roles' ? (
              <>
                <SortHeader
                  col="r:sel"
                  label={selectedRole?.name ?? 'Role'}
                  title={selectedRole?.name}
                  info={
                    selectedRole &&
                    `Key: ${selectedRole.key.join(', ')}. Preferred: ${selectedRole.preferred.join(', ')}.`
                  }
                  sorts={sorts}
                  onSort={toggleSort}
                />
                <SortHeader
                  col="r:ovr"
                  label="Overall"
                  info="How good he is in general from the attributes you can see, whatever the role (importance tiers in Settings › Role weights). CA, PA and hidden attributes never count."
                  sorts={sorts}
                  onSort={toggleSort}
                />
                <SortHeader
                  col="r:ip"
                  label="Best role in possession"
                  sorts={sorts}
                  onSort={toggleSort}
                />
                <SortHeader
                  col="r:oop"
                  label="Best role out of possession"
                  sorts={sorts}
                  onSort={toggleSort}
                />
              </>
            ) : extraView ? (
              extraCols.map((c) => (
                <SortHeader
                  key={c.key}
                  col={`x:${c.key}`}
                  label={c.short}
                  title={c.label || c.key}
                  info={c.description || undefined}
                  showTitleOnly
                  sorts={sorts}
                  onSort={toggleSort}
                  compact
                />
              ))
            ) : view === 'profile' ? (
              <>
                <SortHeader col="plan" label="Plan" sorts={sorts} onSort={toggleSort} />
                {profileCols.map((c) => (
                  <SortHeader
                    key={c.key}
                    col={c.key}
                    label={c.label}
                    info={FIELD_INFO[c.label]}
                    sorts={sorts}
                    onSort={toggleSort}
                  />
                ))}
              </>
            ) : (
              sections.flatMap((s) =>
                s.attributes.map((a, i) => (
                  <SortHeader
                    key={a}
                    col={a}
                    label={config.attributes[a]?.abbr || a.slice(0, 3)}
                    title={attributeLabel(config, a)}
                    info={config.attributes[a]?.description || undefined}
                    sorts={sorts}
                    onSort={toggleSort}
                    compact
                    separator={i === 0}
                  />
                )),
              )
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-surface tabular-nums">
          {players.map((p) => (
            <tr
              key={p.id}
              className={clsx(
                'group bg-surface hover:bg-surface-2',
                // Fade former players' cells (not the row: the frozen cell must stay opaque)
                !p.in_squad && '[&>td]:text-muted [&>td>*]:opacity-50',
              )}
              style={playerMark(p, config).row}
            >
              <td
                className="sticky left-0 z-[1] bg-surface px-2 py-2.5 whitespace-nowrap shadow-[inset_-1px_0_0_var(--color-border)] group-hover:bg-surface-2 md:px-4"
                style={playerMark(p, config).row}
              >
                <span className="inline-flex items-center gap-1 align-middle">
                  <Link
                    to={`/squad/${p.id}`}
                    className="inline-flex items-center gap-2 font-medium hover:text-accent"
                  >
                    <Face
                      id={p.fm_uid}
                      className="size-7 shrink-0 rounded-full bg-surface-2 ring-1 ring-white/10"
                    />
                    {/* Phones: a short name column, so the figures beside it can be seen */}
                    <span
                      className="max-w-[7.5rem] truncate md:max-w-none"
                      style={playerMark(p, config).name}
                      title={playerMark(p, config).title}
                    >
                      {p.name}
                    </span>
                  </Link>
                  <span className="hidden md:contents">
                    <CopyName name={p.name} />
                  </span>
                </span>{' '}
                <span className="hidden md:inline">
                  <TeamBadge player={p} /> <StatusChip code={p.extra.status} />{' '}
                  <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
                </span>
              </td>
              {view === 'traits' ? (
                <>
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted">{p.positions ?? '–'}</td>
                  <td className="px-4 py-2.5 text-center">{traitsOf.get(p.id)?.length ?? 0}</td>
                  <td className="min-w-72 px-4 py-2">
                    {(traitsOf.get(p.id) ?? []).length ? (
                      <span className="flex flex-wrap gap-1">
                        {(traitsOf.get(p.id) ?? []).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTrait(trait === t ? '' : t)}
                            title={
                              trait === t
                                ? 'Show all traits'
                                : `Only players who ${t.toLowerCase()}`
                            }
                            className={clsx(
                              'rounded-md border px-2 py-0.5 text-xs',
                              trait === t
                                ? 'border-accent bg-accent/15 text-text'
                                : 'border-border text-muted hover:text-text',
                            )}
                          >
                            {t}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <span className="text-muted">No traits</span>
                    )}
                  </td>
                </>
              ) : view === 'training' ? (
                <>
                  <td className="px-4 py-2.5 whitespace-nowrap text-muted">{p.positions ?? '–'}</td>
                  {TRAINING_COLS.map(([key]) => (
                    <td key={key} className="px-2 py-1.5 whitespace-nowrap">
                      {isPast ? (
                        <span className="px-2 text-muted">
                          {training.get(p.id)?.[key]?.text ?? '–'}
                        </span>
                      ) : key === 'focus' ? (
                        <FocusCell player={p} />
                      ) : (
                        <TrainingSelect player={p} field={key} />
                      )}
                    </td>
                  ))}
                </>
              ) : view === 'roles' ? (
                <>
                  <td className="px-4 py-2.5">
                    <ScoreCell score={fits.get(p.id)?.sel ?? null} />
                  </td>
                  <td className="px-4 py-2.5">
                    <ScoreCell score={fits.get(p.id)?.ovr ?? null} />
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <ScoreCell
                      score={fits.get(p.id)?.ip?.score ?? null}
                      label={fits.get(p.id)?.ip?.role.name}
                    />
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <ScoreCell
                      score={fits.get(p.id)?.oop?.score ?? null}
                      label={fits.get(p.id)?.oop?.role.name}
                    />
                  </td>
                </>
              ) : extraView ? (
                extraCols.map((c) => (
                  <td key={c.key} className="px-2 py-2.5 text-center whitespace-nowrap">
                    <span>{p.extra[c.key] ? padDates(p.extra[c.key]) : '–'}</span>
                  </td>
                ))
              ) : view === 'profile' ? (
                [
                  <td key="plan" className="px-4 py-1.5 whitespace-nowrap">
                    {planOf(p).kind || planOf(p).rivals.length ? (
                      <PlanChips player={p} squad={data} onEdit={() => setEditing(p)} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        aria-label={`Plan for ${p.name}`}
                        className="min-h-9 rounded-lg px-2 text-xs text-muted hover:bg-surface-2 hover:text-text"
                      >
                        + Plan
                      </button>
                    )}
                  </td>,
                ].concat(
                  profileCols.map((c) => (
                    <td key={c.key} className="px-4 py-2.5 whitespace-nowrap text-muted">
                      <span
                        className={
                          c.key === 'nation' ? 'inline-flex items-center gap-1.5' : undefined
                        }
                      >
                        {c.key === 'nation' && <Flag nation={p.nation} />}
                        {c.key === 'positions' ? (
                          <PositionPills text={p.positions} className="flex-nowrap" />
                        ) : c.key === 'height_cm' && p.height_cm ? (
                          `${p.height_cm} cm`
                        ) : STAR_KEYS.has(c.key) ? (
                          <>
                            {p.extra[c.label] ?? '–'}
                            {/* CA swing, as in World: small like the profile's +1 marks */}
                            {c.key === 'ca' && !!s.caDiff(p) && (
                              <CaChange
                                diff={s.caDiff(p)!}
                                className="ml-0.5 align-super text-[9px] font-normal"
                              />
                            )}
                          </>
                        ) : (
                          (c.get(p) ?? '–')
                        )}
                      </span>
                    </td>
                  )),
                )
              ) : (
                sections.flatMap((s) =>
                  s.attributes.map((a, i) => (
                    <td
                      key={a}
                      className={clsx(
                        'px-1.5 py-2.5 text-center font-semibold',
                        i === 0 && 'border-l-2 border-border',
                        attrColor(p.attributes[a]),
                      )}
                    >
                      <span>{formatAttr(p.attributes[a])}</span>
                    </td>
                  )),
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {players.length === 0 && (
        <p className="bg-surface px-4 py-6 text-center text-sm text-muted">
          No {view === 'attributes' ? role : 'players'} match.
        </p>
      )}
      {extraView && extraCols.length === 0 && players.length > 0 && (
        <p className="bg-surface px-4 py-6 text-center text-sm text-muted">
          No {extraView.label.toLowerCase()} data yet.{' '}
          <Link to="/import" className="text-accent underline">
            Import
          </Link>{' '}
          an FM {extraView.label.toLowerCase()} view.
        </p>
      )}
    </div>
  )
}
