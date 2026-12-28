"""ProjectFM: reads the managed club's squad from an FM save with fmsave (MIT).

Returns JSON with, per player (by FM Unique ID): feet, personality values, contract terms
and clauses, and this season's stats per competition kind. Also the club's scouts: their
attributes (Authority included) and scouting knowledge per nation.
"""
import json
import time
import re
import struct
from dataclasses import fields as _dc_fields, is_dataclass
from functools import lru_cache
from operator import add, attrgetter
from datetime import date, datetime, timedelta

import fmsave
from fmsave.readers import contracts as _contracts

# Squad numbers sit on contract records, which fmsave decodes but does not expose: note
# where each one is (by player pindex) while fmsave reads them. Found by ProjectFM in FM27
# saves: the byte 12 before a contract record's tag (255 = no number). A loaned or newly
# bought player has two records; the number is on the one at the club he plays for.
_CHAIN_RECORDS = []
_decode_chain_record = _contracts.ContractDecoder.decode_chain_record




_TRAINING_ROLES = re.compile(rb"\x01\x02([\x01-\x10])\x04\x05")
_TRAINING_KEEP = re.compile(rb"\x01\x01..[\x6c\xe0-\xff]\x07\x00\x00", re.S)
_TRAINING_INTENSITY = re.compile(rb"(?=[\xff\x00-\x02][\x10-\x20]\x00\x00\x00[\x10-\x20]\x00\x00\x00)")


def _date(raw):
    """FM's 4-byte date as ISO text: day of the year from 1 (low 9 bits; the rest is the time),
    then the year. None when unset (year 1900)."""
    day, year = struct.unpack("<HH", raw)
    day &= 0x1FF
    if year < 1950 or year > 2200 or not day:
        return None
    return (date(year, 1, 1) + timedelta(days=day - 1)).isoformat()


def _training(rec):
    """A player's individual training from his record in game_db, found by ProjectFM on the
    user's FM27 saves (27.1) by changing one setting at a time in game:

    - roles list "01 02 N 04" then N entries "05 <role u16> <date> ...": the last one is the
      in-possession role being trained (the u16 is role number x 64 + position number);
    - "01 03 <focus>": the training focus (FM's focus code, FF none);
    - "01 01 <date> 00 00 <oop i16>": the out-of-possession role (FM's out-of-possession role
      number minus 32; 50 is None);
    - then the intensity byte (FF automatic, 0 half, 1 normal, 2 double) and, 20 bytes on,
      the first day back from a rest (no pitch or gym work): 2 days set on 19 Dec is 22 Dec.
    Anything not found is left out."""
    out = {}
    m = _TRAINING_ROLES.search(rec, 0, 1400)
    if not m:
        return out
    at = m.start() + 4
    role = None
    for _ in range(m.group(1)[0]):
        if rec[at:at + 1] != b"\x05":
            break
        role = struct.unpack_from("<H", rec, at + 1)[0]
        more = rec[at + 23] if at + 23 < len(rec) else 1
        at += 24
        if more != 4:
            break
    if role is not None:
        out["ipRole"] = role
    keep = _TRAINING_KEEP.search(rec, at, at + 1200)
    if not keep:
        return out
    k = keep.end()
    out["oopRole"] = struct.unpack_from("<h", rec, k)[0]
    focus = rec.rfind(b"\x01\x03", max(at, k - 40), k)
    out["focus"] = None if focus < 0 or rec[focus + 2] == 0xFF else rec[focus + 2]
    inten = _TRAINING_INTENSITY.search(rec, k, k + 90)
    if inten:
        i = inten.start()
        out["intensity"] = {0xFF: "auto", 0: "half", 1: "normal", 2: "double"}[rec[i]]
        out["restUntil"] = _date(rec[i + 20:i + 24])
    return out


def _training_by_uid(save, uids):
    """Individual training of these players (by person uid)."""
    records = save._context.player_records()
    offsets = records.record_offsets
    out = {}
    with save._context.section("game_db") as game_db:
        for k, uid in enumerate(records.uids):
            if uid not in uids:
                continue
            end = offsets[k + 1] if k + 1 < len(offsets) else offsets[k] + 6000
            try:
                out[uid] = _training(bytes(game_db[offsets[k]:end]))
            except Exception:
                out[uid] = {}
    return out

def _pid(person):
    """A person's ID as FM shows it: the database unique ID. People the game made (newgens,
    regens) have none in fmsave, so they were left out everywhere; FM shows their record ID
    plus one (checked on three Fiorentina youth players: record 2002049883 is FM's
    2002049884, and so on), so they get that."""
    return person.unique_id if person.unique_id is not None else person.uid + 1

def _note_chain_record(self, game_db, offset, *args, **kwargs):
    # Whatever else fmsave passes (0.26 added offer_header_floor) goes through untouched
    selector = struct.unpack_from("<I", game_db, offset + self.selector_offset)[0]
    _CHAIN_RECORDS.append((selector - 1, game_db[offset - 12]))
    return _decode_chain_record(self, game_db, offset, *args, **kwargs)


_contracts.ContractDecoder.decode_chain_record = _note_chain_record

# Morale (1-20, as the ProjectFM Reader reads it) is the byte 97 into a player's record:
# matched all 46 players of the user's squad.
_MORALE_OFFSET = 97


_FIELD_NAMES = {}


_INT = frozenset((int,))
_NUM_NONE = frozenset((int, float, type(None)))
_PLAIN = frozenset((int, float, str, bool, type(None)))


def asdict(obj):
    """dataclasses.asdict for JSON: the same keys and values, without its deep copies (it was
    a sixth of the reading time)."""
    t = type(obj)
    names = _FIELD_NAMES.get(t)
    if names is None:
        names = _FIELD_NAMES[t] = tuple(f.name for f in _dc_fields(obj))
    out = {}
    for n in names:
        v = getattr(obj, n)
        if type(v) in _PLAIN:
            out[n] = v
            continue
        if is_dataclass(v) and not isinstance(v, type):
            v = asdict(v)
        elif isinstance(v, (list, tuple)):
            v = [asdict(x) if is_dataclass(x) and not isinstance(x, type) else x for x in v]
        out[n] = v
    return out


_KIND_TEXT = {}


def _kind(r):
    """_plain(r.kind), worked out once per kind."""
    k = r.kind
    try:
        return _KIND_TEXT[k]
    except KeyError:
        t = _KIND_TEXT[k] = _plain(k)
        return t
    except TypeError:  # not hashable
        return _plain(k)


def _plain(v):
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    label = getattr(v, "label", None)  # fmsave CodedValue: use the enum name, e.g. "regular_starter"
    if label is not None:
        return getattr(label, "name", str(label)).lower()
    if hasattr(v, "name") and hasattr(v, "value"):  # plain enum
        return v.name.lower()
    return str(v)


# Raised whenever extract() returns new data, so the app can spot an outdated copy
READER_VERSION = 55

JOB_SCOUT, JOB_CHIEF_SCOUT = 14, 44
_FF8 = b"\xff" * 8


def _knowledge(game_db, uid, nation_db_ids):
    """A staff member's scouting knowledge: [(nation database id, value 0-100)].

    Not read by fmsave. Found by ProjectFM in FM27 saves: after the person's header
    (uid twice) comes `01 01 <count>` and then `count` 39-byte entries:
    [?][04][nation u16][6 x 00][two 8-byte ids][value][date: day u16, year u16][8 x ff].
    Checked against FM27's staff screen for 5 scouts (100 = Complete).
    """
    head = game_db.find(struct.pack("<II", uid, uid))
    if head < 0:
        return []
    for p in range(head + 8, min(head + 600, len(game_db))):
        n = game_db[p]
        if not 1 <= n <= 100 or game_db[p - 2:p] != b"\x01\x01":
            continue
        out = []
        for k in range(n):
            e = p + 1 + 39 * k
            if game_db[e + 1] != 4 or game_db[e + 31:e + 39] != _FF8:
                break
            nation = struct.unpack_from("<H", game_db, e + 2)[0]
            out.append({"nation": nation_db_ids.get(nation), "value": game_db[e + 26]})
        if len(out) == n:
            return out
    return []


# Board members are not staff on FM's staff screen
_BOARD_JOBS = {4, 6, 8}


def _staff_candidates(save):
    """fmsave's staff candidates, read once per save; None when this fmsave has none."""
    def read():
        cands = getattr(save, "staff_candidates", None)
        return None if cands is None else list(cands())

    return _once("staff_candidates", read)


def _club_staff(save, club_uid):
    """(person, appointment) for each job held at the club, staff and board alike. From fmsave's
    staff candidates, which World Staff reads anyway (the same rows, in the same order, as its
    staff table on the 27.2 save: one read instead of two), else from the staff table."""
    cands = _staff_candidates(save)
    if cands is None:
        return [(s, s) for s in save.staff() if s.club_uid == club_uid]
    return [(c, a) for c in cands for a in c.appointments if a.club_uid == club_uid]


def _all_staff(save, club_uid):
    """Every member of the club's staff, all teams (FM's Coaching / Recruitment / Medical)."""
    nation_db_ids = {n.nation_id: n.database_id for n in save.nations()}
    out = []
    for s, a in _club_staff(save, club_uid):
        job = getattr(a.job, "raw", None)
        if job is None or job in _BOARD_JOBS:
            continue
        out.append({
            "uniqueId": _pid(s),
            "name": s.name,
            "lastName": getattr(s, "last_name", None),
            "commonName": getattr(s, "common_name", None),
            "age": s.age,
            "nation": nation_db_ids.get(s.nation_id) if s.nation_id is not None else None,
            "job": job,
            "team": a.team_slot or 0,
            "attributes": asdict(s.attributes) if is_dataclass(s.attributes) else None,
            "personality": asdict(s.personality) if is_dataclass(s.personality) else None,
            "contractEnd": a.contract_end.isoformat() if getattr(a, "contract_end", None) else None,
            "wage": getattr(a, "wage", None),
        })
    return out


# Staff attribute keys of the world staff file, in this order (the app maps them to labels)
_STAFF_KEYS = (
    "attacking", "defending", "fitness", "goalkeeping", "possession", "tactical", "technical",
    "set_pieces", "working_with_youngsters", "analysing_data", "judging_player_ability",
    "judging_player_potential", "judging_staff_ability", "negotiating", "tactical_knowledge",
    "physiotherapy", "sports_science", "adaptability", "authority", "determination",
    "motivating", "people_management",
)


def _world_staff(save, club_uid):
    """Every staff profile in the save, for World Staff: one compact row per person.

    Row: [unique id, name, age, nation db id, job code, club name, status, attributes,
    personality, contract end, weekly wage, own club]. Status: e employed, f free agent,
    u unknown. fmsave's staff candidates (FM's staff search, free agents included) when the
    reader has them, else the staff table (employed staff only).
    """
    nation_db_ids = {n.nation_id: n.database_id for n in save.nations()}

    def values(obj, keys):
        if not is_dataclass(obj):
            return None
        d = asdict(obj)
        return [d.get(k) for k in keys]

    rows = []
    seen = set()
    candidates = _staff_candidates(save)
    if candidates is not None:
        for c in candidates:
            if c.is_human_manager or not c.name or c.attributes is None:
                continue
            pid = _pid(c)
            if pid is None or pid in seen:
                continue
            app = c.appointments[0] if c.appointments else None
            job = getattr(app.job, "raw", None) if app is not None and app.job is not None else None
            if job in _BOARD_JOBS:
                continue
            seen.add(pid)
            emp = getattr(c.employment, "value", str(c.employment))
            rows.append([
                pid, c.name, c.age,
                nation_db_ids.get(c.nation_id) if c.nation_id is not None else None,
                job, app.club_name if app is not None else None,
                {"employed": "e", "free_agent": "f"}.get(emp, "u"),
                values(c.attributes, _STAFF_KEYS),
                values(c.personality, _PERSONALITY),
                app.contract_end.isoformat() if app is not None and app.contract_end else None,
                app.wage if app is not None else None,
                1 if app is not None and app.club_uid == club_uid else 0,
            ])
    else:
        for s in save.staff():
            job = getattr(s.job, "raw", None)
            if s.is_human_manager or not s.name or job is None or job in _BOARD_JOBS:
                continue
            pid = _pid(s)
            if pid is None or pid in seen:
                continue
            seen.add(pid)
            rows.append([
                pid, s.name, s.age,
                nation_db_ids.get(s.nation_id) if s.nation_id is not None else None,
                job, getattr(s, "club_name", None), "e",
                values(s.attributes, _STAFF_KEYS),
                values(s.personality, _PERSONALITY),
                s.contract_end.isoformat() if getattr(s, "contract_end", None) else None,
                getattr(s, "wage", None),
                1 if s.club_uid == club_uid else 0,
            ])
    return {
        "version": 1,
        "gameDate": save.info.game_date,
        "attrs": list(_STAFF_KEYS),
        "personality": list(_PERSONALITY),
        "rows": rows,
    }


def _scouts(save, club_uid):
    nation_db_ids = {n.nation_id: n.database_id for n in save.nations()}
    staff = [
        (s, a) for s, a in _club_staff(save, club_uid)
        if getattr(a.job, "raw", None) in (JOB_SCOUT, JOB_CHIEF_SCOUT)
    ]
    out = []
    with save._context.section("game_db") as game_db:
        for s, a in staff:
            out.append({
                "uniqueId": _pid(s),
                "name": s.name,
                "age": s.age,
                "chief": a.job.raw == JOB_CHIEF_SCOUT,
                "attributes": asdict(s.attributes) if is_dataclass(s.attributes) else None,
                "personality": asdict(s.personality) if is_dataclass(s.personality) else None,
                "knowledge": _knowledge(game_db, s.uid, nation_db_ids),
            })
    return out


@lru_cache(maxsize=None)
def _camel(name):
    return {"free_kick_taking": "FreeKicks"}.get(name) or "".join(w.title() for w in name.split("_"))


_POSITION = {"STC": "ST"}
_PERSONALITY = (
    "ambition", "loyalty", "professionalism", "adaptability",
    "pressure", "sportsmanship", "temperament", "controversy",
)


def _squad_numbers_and_morale(save):
    """{player uid: (squad number or None, morale or None)}."""
    _CHAIN_RECORDS.clear()
    list(save.contracts())
    if not _CHAIN_RECORDS:  # contracts were read earlier: read them again
        save._context._cache.clear()
        list(save.contracts())
    number_by_pindex = {}
    for pindex, number in _CHAIN_RECORDS:
        if 0 < number < 100:
            number_by_pindex[pindex] = number
    records = save._context.player_records()
    out = {}
    with save._context.section("game_db") as game_db:
        for k, uid in enumerate(records.uids):
            morale = game_db[records.record_offsets[k] + _MORALE_OFFSET]
            out[uid] = (number_by_pindex.get(records.pindexes[k]), morale if 1 <= morale <= 20 else None)
    return out


# What each step of the league finder decided (Check a player reads it; nothing else does)
_LEAGUE_DEBUG = {}


_LEAGUES_CACHE = {}


def _leagues_once(save):
    """_leagues for every club, worked out once per save (the World and the stats lines share it)."""
    key = id(save)
    if key not in _LEAGUES_CACHE:
        _LEAGUES_CACHE.clear()
        _LEAGUES_CACHE[key] = _leagues(save, list(save.clubs()))
    return _LEAGUES_CACHE[key]


def _leagues(save, clubs):
    """Each club's domestic league and every league's strength.

    A club's league is the largest league table it is in whose clubs mostly (80%+) come from
    one nation, so continental league phases and groups do not count. A league's strength is
    the average reputation of its clubs (the save stores no league reputation).
    League ids are FM's competition database ids (32 = Serie A).
    Returns ({club uid: league id}, {league id: {name, nation (FM database id), clubs, rep}}).
    """
    nation = {c.uid: c.nation_id for c in clubs}
    rep = {c.uid: c.reputation for c in clubs}
    _LEAGUE_DEBUG.clear()
    _LEAGUE_DEBUG.update({"how": {}, "fixtureTests": {}, "history": {}})
    nation_db = {n.nation_id: n.database_id for n in save.nations()}
    try:
        comp_name = {c.id: c.name for c in save.competitions()}
        comp_db = {c.id: c.database_id for c in save.competitions()}
    except Exception:
        comp_name, comp_db = {}, {}
    best = {}
    try:
        tables = list(save.league_tables())
    except Exception as e:  # FM 27.2 saves (fmsave 0.18): the other sources below still work
        tables = []
        _LEAGUE_DEBUG["tablesError"] = str(e)
    for t in tables:
        uids = [r.club_uid for r in t.rows if r.club_uid is not None and not r.team_slot]
        if len(uids) < 4 or t.competition_id is None:
            continue
        counts = {}
        for u in uids:
            counts[nation.get(u)] = counts.get(nation.get(u), 0) + 1
        if max(counts.values()) < 0.8 * len(uids):
            continue
        for u in uids:
            if u not in best or len(uids) > best[u][1]:
                best[u] = (t, len(uids))
    # Clubs in no table (a league whose new season's table is not made yet, as on 1 July):
    # their league from the season's fixtures. A league plays round robin, so each club meets
    # most others; a cup does not
    try:
        fixtures = list(save.fixtures())
    except Exception:
        fixtures = []
    games = {}
    for f in fixtures:
        if f.competition_id is None or f.home_club_uid is None or f.away_club_uid is None:
            continue
        if f.home_team_slot or f.away_team_slot:
            continue
        g = games.setdefault(f.competition_id, {})
        g.setdefault(f.home_club_uid, set()).add(f.away_club_uid)
        g.setdefault(f.away_club_uid, set()).add(f.home_club_uid)
    from_fixtures = {}
    for cid, g in games.items():
        uids = list(g)
        counts = {}
        for u in uids:
            counts[nation.get(u)] = counts.get(nation.get(u), 0) + 1
        met = sum(len(v) for v in g.values()) / len(uids)
        _LEAGUE_DEBUG["fixtureTests"][cid] = {
            "db": comp_db.get(cid), "clubs": len(uids),
            "nationShare": round(max(counts.values()) / len(uids), 2),
            "metAverage": round(met, 1), "metNeeded": round(0.8 * (len(uids) - 1), 1),
            "passed": len(uids) >= 4 and max(counts.values()) >= 0.8 * len(uids)
            and met >= 0.8 * (len(uids) - 1),
        }
        if len(uids) < 4:
            continue
        if max(counts.values()) < 0.8 * len(uids):
            continue
        if met < 0.8 * (len(uids) - 1):
            continue
        for u in uids:
            if u not in best and (u not in from_fixtures or len(uids) > from_fixtures[u][1]):
                from_fixtures[u] = (cid, len(uids))
    league_of, leagues = {}, {}
    groups = {u: (t.competition_id, [r.club_uid for r in t.rows if r.club_uid is not None
                                     and not r.team_slot], t.competition_name)
              for u, (t, _) in best.items()}
    for u, (cid, _) in from_fixtures.items():
        groups[u] = (cid, list(games[cid]), None)
    for u in best:
        _LEAGUE_DEBUG["how"][u] = "table"
    for u in from_fixtures:
        _LEAGUE_DEBUG["how"][u] = "fixtures"
    # Clubs still without a league (no table or fixtures read): the league they play in now,
    # from the players' match records
    try:
        for u, (cid, members) in _leagues_from_matches(save, groups, nation).items():
            groups[u] = (cid, members, None)
            _LEAGUE_DEBUG["how"][u] = "matches"
    except Exception as e:  # a bonus: the import never fails over it
        _LEAGUE_DEBUG["matchesError"] = str(e)
    _LEAGUE_DEBUG["beforeHistory"] = set(groups)
    # Clubs still without a league: the league their players played in last season, from
    # the save's player history (each line names its competition). Clubs sharing it share a
    # league; it is the league of a club that already has one, else the competition's id
    try:
        for u, (cid, members) in _leagues_from_history(save, groups, nation).items():
            groups[u] = (cid, members, None)
            _LEAGUE_DEBUG["how"][u] = "history"
    except Exception as e:  # a bonus: the import never fails over it
        _LEAGUE_DEBUG["historyError"] = str(e)
    _LEAGUE_MOVES.clear()
    for u, (cid, members, tname) in groups.items():
        lid = comp_db.get(cid) or cid
        league_of[u] = lid
        if _LEAGUE_DEBUG["how"].get(u) == "history":
            _LEAGUE_MOVES[_HISTORY_LEAGUE_BASE + cid] = lid
        if lid not in leagues:
            reps = [rep.get(m) for m in members if rep.get(m)]
            nats = [nation.get(m) for m in members]
            main = max(set(nats), key=nats.count) if nats else None
            leagues[lid] = {
                "nation": nation_db.get(main),
                "name": tname or comp_name.get(cid),
                "clubs": len(members),
                "rep": round(sum(reps) / len(reps)) if reps else None,
            }
    # Clubs the save gives no league: one group per nation ("league not in the save"),
    # women's clubs aside
    women = {c.uid for c in clubs if getattr(c.gender, "raw", None) == 1}
    for c in clubs:
        if c.uid in league_of or c.uid in women or c.nation_id is None:
            continue
        ndb = nation_db.get(c.nation_id)
        if ndb is None:
            continue
        lid = _NO_LEAGUE_BASE + ndb
        league_of[c.uid] = lid
        _LEAGUE_DEBUG["how"][c.uid] = "nation"
        d = leagues.setdefault(lid, {"nation": ndb, "name": "League not in the save",
                                     "clubs": 0, "rep": None, "notInSave": True, "_reps": []})
        d["clubs"] += 1
        if rep.get(c.uid):
            d["_reps"].append(rep[c.uid])
    for d in leagues.values():
        reps = d.pop("_reps", None)
        if reps:
            d["rep"] = round(sum(reps) / len(reps))
    return league_of, {str(k): v for k, v in leagues.items()}


def _league_report(save):
    """Every club's league, today and under the proposed rule (history: first-team lines
    only, empty numbers 65535 ignored), with the evidence: what changes, which clubs have
    no league, what the leagues with a table carry, what each history number is. Changes
    nothing; Import > League report."""
    clubs = list(save.clubs())
    women = {c.uid for c in clubs if getattr(c.gender, "raw", None) == 1}
    cname = {c.uid: c.name for c in clubs}
    cnation = {c.uid: c.nation_id for c in clubs}
    crep = {c.uid: c.reputation or 0 for c in clubs}
    nation_db = {n.nation_id: n.database_id for n in save.nations()}
    comp_db = {c.id: c.database_id for c in save.competitions()}
    league_of, leagues = _leagues(save, clubs)
    how = dict(_LEAGUE_DEBUG.get("how", {}))
    before = set(_LEAGUE_DEBUG.get("beforeHistory", set()))

    rows = [r for r in save.player_season_history()
            if _played(r) and _plain(r.kind) == "league" and getattr(r, "club_uid", None) is not None]
    years = {}
    for r in rows:
        years[r.season_year] = years.get(r.season_year, 0) + 1
    last = max(years, key=years.get) if years else None
    first, other = {}, {}
    for r in rows:
        if r.season_year != last:
            continue
        d = first if (getattr(r, "team_slot", 0) or 0) == 0 else other
        v = d.setdefault(r.club_uid, {})
        v[r.competition_reference] = v.get(r.competition_reference, 0) + 1

    # The proposed rule: a club's number is its first team's, empty numbers aside
    picked = {}
    for u, v in first.items():
        v = {k: n for k, n in v.items() if k != 65535}
        if v:
            picked[u] = max(v, key=v.get)
    clubs_of = {}
    for u, num in picked.items():
        clubs_of.setdefault(num, []).append(u)
    proposed = {u: league_of[u] for u in before if u in league_of}
    number_league = {}
    for num, members in clubs_of.items():
        nats = [cnation.get(m) for m in members]
        share = max(nats.count(n) for n in set(nats)) / len(members)
        known = [league_of[m] for m in members if m in before and m in league_of]
        lid = max(set(known), key=known.count) if known else _HISTORY_LEAGUE_BASE + num
        ok = len(members) >= 4 and share >= 0.8
        number_league[num] = {"league": lid if ok else None, "clubs": len(members),
                              "nationShare": round(share, 2),
                              "skipped": None if ok else ("fewer than 4 clubs"
                                                          if len(members) < 4
                                                          else "clubs from several nations")}
        if ok:
            for m in members:
                if m not in before:
                    proposed[m] = lid

    def club(u):
        return {"club": cname.get(u), "uid": u, "nation": nation_db.get(cnation.get(u)),
                "reputation": crep.get(u)}

    considered = [u for u in set(league_of) | set(first) | set(other) if u not in women]
    changes = sorted(
        (dict(club(u), now=league_of.get(u), nowHow=how.get(u), proposed=proposed.get(u),
              firstTeamNumbers=first.get(u), otherTeamNumbers=other.get(u))
         for u in considered if league_of.get(u) != proposed.get(u)),
        key=lambda x: -(x["reputation"] or 0))
    no_league = sorted(
        (dict(club(u), firstTeamNumbers=first.get(u), otherTeamNumbers=other.get(u),
              reason="no first-team league lines" if u not in first
              else "only empty numbers" if u not in picked
              else number_league.get(picked[u], {}).get("skipped"))
         for u in considered if proposed.get(u) is None),
        key=lambda x: -(x["reputation"] or 0))[:300]

    # Leagues found from a table or fixtures: the numbers their clubs' first teams carry
    by_league = {}
    for u in before:
        lid = league_of.get(u)
        if lid is None:
            continue
        nums = first.get(u, {})
        top = max(nums, key=nums.get) if nums else None
        d = by_league.setdefault(lid, {"league": lid, "how": how.get(u), "clubs": 0,
                                       "firstTeamNumbers": {}})
        d["clubs"] += 1
        d["firstTeamNumbers"][top] = d["firstTeamNumbers"].get(top, 0) + 1
    tables = sorted(by_league.values(), key=lambda x: -x["clubs"])

    numbers = []
    for num, members in sorted(clubs_of.items(), key=lambda x: -len(x[1])):
        nats = [nation_db.get(cnation.get(m)) for m in members]
        top_nations = sorted(set(nats), key=nats.count, reverse=True)[:3]
        numbers.append(dict(
            number=num, **number_league[num],
            nations=[{"nation": n, "clubs": nats.count(n)} for n in top_nations],
            topClubs=[cname.get(m) for m in sorted(members, key=lambda m: -crep.get(m, 0))[:5]],
            competitionListFmId=comp_db.get(num), inCompetitionList=num in comp_db,
        ))
    return {
        "historyYear": last,
        "summary": {
            "clubsConsidered": len(considered),
            "withLeagueNow": sum(1 for u in considered if league_of.get(u) is not None),
            "withLeagueProposed": sum(1 for u in considered if proposed.get(u) is not None),
            "wouldChange": len(changes),
            "leaguesNow": len(leagues),
            "historyNumbers": len(clubs_of),
        },
        "changes": changes,
        "noLeagueProposed": no_league,
        "leaguesWithTableOrFixtures": tables,
        "historyNumbers": numbers,
    }


def _check_player(save, name, season_stats, last_season_rows):
    """Everything the save holds for players whose name contains `name`: the player record
    and every stats line, this season's and archived (Import > Check a player)."""
    want = name.strip().lower()
    people = [p for p in save.players() if p.name and want in p.name.lower()][:5]
    uids = {p.uid for p in people}
    moved = {id(r) for r in last_season_rows}

    def line(r, archived):
        d = {k: _plain(getattr(r, k, None)) for k in (
            "kind", "team_id", "club_uid", "club_name", "team_slot", "minutes", "starts",
            "substitute_appearances", "goals", "assists", "rated_appearances", "average_rating")}
        if archived:
            d["season_year"] = getattr(r, "season_year", None)
            d["competition_reference"] = getattr(r, "competition_reference", None)
        else:
            d["filed_as"] = "season just finished" if id(r) in moved else "this season"
        return d

    history = list(save.player_season_history())
    club_ids = {getattr(p, "team_club_uid", None) or p.club_uid for p in people}

    # The league finder's path for each club (run here only for the check)
    try:
        league_of, _ = _leagues(save, list(save.clubs()))
        debug = dict(_LEAGUE_DEBUG)
    except Exception as e:
        league_of, debug = {}, {"error": str(e)}
    try:
        comps_of_club = {}
        for f in save.fixtures():
            for c in (f.home_club_uid, f.away_club_uid):
                if c in club_ids:
                    comps_of_club.setdefault(c, set()).add(f.competition_id)
    except Exception:
        comps_of_club = {}

    def finder(club):
        if club is None:
            return None
        if "error" in debug:
            return debug
        hist = debug.get("history", {})
        picked = hist.get("picked", {}).get(club)
        return {
            "league": league_of.get(club),
            "how": debug["how"].get(club),
            "hadLeagueBeforeHistory": club in debug.get("beforeHistory", set()),
            "fixtureTests": [
                dict(debug["fixtureTests"][cid], competition=cid)
                for cid in comps_of_club.get(club, ()) if cid in debug["fixtureTests"]
            ],
            "historyYear": hist.get("year"),
            "historyVotes": hist.get("votes", {}).get(club),
            "historyPicked": picked,
            "historyGroup": hist.get("groups", {}).get(picked) if picked is not None else None,
            "historyError": debug.get("historyError"),
        }

    # Where the save lists each player's club: what the league finder looks at
    def club_places(club):
        if club is None:
            return None
        out = {"tables": [], "fixtures": {}, "historyLeagueLines": {}}
        try:
            comp_db = {c.id: c.database_id for c in save.competitions()}
        except Exception:
            comp_db = {}
        for t in save.league_tables():
            rows = [r for r in t.rows if r.club_uid is not None]
            if any(r.club_uid == club for r in rows):
                out["tables"].append({
                    "competition": t.competition_id, "db": comp_db.get(t.competition_id),
                    "clubs": len(rows),
                    "slot": [r.team_slot for r in rows if r.club_uid == club][:1],
                })
        try:
            for f in save.fixtures():
                if club in (f.home_club_uid, f.away_club_uid):
                    k = str(f.competition_id)
                    d = out["fixtures"].setdefault(k, {"db": comp_db.get(f.competition_id),
                                                        "games": 0, "seasons": []})
                    d["games"] += 1
                    if f.season_start_year not in d["seasons"]:
                        d["seasons"].append(f.season_start_year)
        except Exception as e:
            out["fixtures"] = {"error": str(e)}
        for r in history:
            if getattr(r, "club_uid", None) == club and _plain(r.kind) == "league":
                k = f"{r.season_year}:{r.competition_reference}"
                out["historyLeagueLines"][k] = out["historyLeagueLines"].get(k, 0) + 1
        # The club's history lines side by side: with a number, and empty (65535)
        def line(r):
            return {
                "player": getattr(r, "player_name", None), "year": r.season_year,
                "kind": _plain(r.kind), "number": r.competition_reference,
                "team": r.team_id, "slot": getattr(r, "team_slot", None),
                "starts": getattr(r, "starts", None),
                "subs": getattr(r, "substitute_appearances", None),
                "minutes": r.minutes, "goals": getattr(r, "goals", None),
            }
        mine = [r for r in history if getattr(r, "club_uid", None) == club]
        empty = [r for r in mine if r.competition_reference == 65535]
        full = [r for r in mine if r.competition_reference != 65535]
        by_kind = {}
        for r in mine:
            k = f"{'empty' if r.competition_reference == 65535 else 'number'}:{_plain(r.kind)}"
            by_kind[k] = by_kind.get(k, 0) + 1
        out["historyLinesByKind"] = by_kind
        out["emptyLineExamples"] = [line(r) for r in empty[:15]]
        out["numberedLineExamples"] = [line(r) for r in full[:8]]
        return out

    return {
        "leagueFinder": {str(c): finder(c) for c in club_ids},
        "clubs": {str(c): club_places(c) for c in {
            getattr(p, "team_club_uid", None) or p.club_uid for p in people}},
        "players": [{
            "uid": p.uid, "id": _pid(p), "name": p.name, "club_uid": p.club_uid,
            "club_name": p.club_name, "team_id": getattr(p, "team_id", None),
            "team_slot": p.team_slot, "team_club_uid": getattr(p, "team_club_uid", None),
            "team_club_name": getattr(p, "team_club_name", None),
        } for p in people],
        "thisSeason": [line(r, False) for r in season_stats if r.player_uid in uids],
        "archived": [line(r, True) for r in history if r.player_uid in uids],
    }


# League ids readers before 43 made up for history leagues (1,000,000,000 + the number), and the
# save's empty value
_HISTORY_LEAGUE_BASE = 1_000_000_000
_EMPTY_NUMBER = 65535
# Clubs the save gives no league, grouped by nation: 2,000,000,000 + the nation's FM ID
_NO_LEAGUE_BASE = 2_000_000_000
# League ids that changed (an old made-up id → the real one), for the user's league names
_LEAGUE_MOVES = {}


def _leagues_from_matches(save, groups, nation):
    """{club uid: (league competition id, member clubs)} for clubs not in `groups`, from the
    players' match records: the club as the opponent in a league match. League competitions
    are the ones the player history files league lines under. A club's league is the one of
    most of its matches in the 60 days up to its latest league match, so last season's league
    no longer counts once the new one has started (a promoted club)."""
    league_comps = {
        r.competition_reference for r in save.player_season_history()
        if _plain(r.kind) == "league" and r.competition_reference not in (None, _EMPTY_NUMBER)
    }
    if not league_comps:
        return {}
    seen = {}  # club -> [(date, competition id)]
    for m in save.player_match_stats():
        cid, club = m.competition_id, m.opponent_club_uid
        if cid not in league_comps or club is None or club in groups or (m.opponent_team_slot or 0):
            continue
        seen.setdefault(club, []).append((m.date, cid))
    comp_of = {}
    for club, games in seen.items():
        latest = max(d for d, _ in games)
        votes = {}
        for d, cid in games:
            if (latest - d).days <= 60:
                votes[cid] = votes.get(cid, 0) + 1
        comp_of[club] = max(votes, key=votes.get)
    clubs_of = {}
    for u, cid in comp_of.items():
        clubs_of.setdefault(cid, []).append(u)
    out = {}
    _LEAGUE_DEBUG["matches"] = {}
    for cid, members in clubs_of.items():
        nats = [nation.get(m) for m in members]
        share = max(nats.count(n) for n in set(nats)) / len(members)
        _LEAGUE_DEBUG["matches"][cid] = {"clubs": len(members), "nationShare": round(share, 2)}
        # A domestic league: 4+ clubs, mostly (80%+) from one nation
        if len(members) < 4 or share < 0.8:
            continue
        for u in members:
            out[u] = (cid, members)
    return out


def _leagues_from_history(save, groups, nation):
    """{club uid: (league competition id, member clubs)} for clubs not in `groups`, from the
    league lines of last season's player history (the year with most lines)."""
    rows = [r for r in save.player_season_history()
            if _played(r) and _plain(r.kind) == "league" and getattr(r, "club_uid", None) is not None]
    if not rows:
        return {}
    years = {}
    for r in rows:
        years[r.season_year] = years.get(r.season_year, 0) + 1
    last = max(years, key=years.get)
    # Each club's competition: the one most of its players' lines name
    # A club's league is its first team's (a B or youth team's lines must not outvote it),
    # and 65535 is the save's empty value, not a competition
    votes = {}
    for r in rows:
        if (r.season_year == last and (getattr(r, "team_slot", 0) or 0) == 0
                and r.competition_reference != _EMPTY_NUMBER):
            v = votes.setdefault(r.club_uid, {})
            v[r.competition_reference] = v.get(r.competition_reference, 0) + 1
    comp_of = {u: max(v, key=v.get) for u, v in votes.items()}
    _LEAGUE_DEBUG["history"] = {"year": last, "votes": votes, "picked": comp_of}
    clubs_of = {}
    for u, ref in comp_of.items():
        clubs_of.setdefault(ref, []).append(u)
    # The competition's league where clubs of it already have one (most of them agree)
    known = {}
    for ref, members in clubs_of.items():
        ids = [groups[u][0] for u in members if u in groups]
        if ids:
            known[ref] = max(set(ids), key=ids.count)
    out = {}
    _LEAGUE_DEBUG["history"]["groups"] = {}
    for ref, members in clubs_of.items():
        nats = [nation.get(m) for m in members]
        share = max(nats.count(n) for n in set(nats)) / len(members)
        _LEAGUE_DEBUG["history"]["groups"][ref] = {
            "clubs": len(members), "nationShare": round(share, 2),
            "knownLeague": known.get(ref),
            "skipped": "fewer than 4 clubs" if len(members) < 4
            else "clubs from several nations" if share < 0.8 else None,
        }
        if len(members) < 4:
            continue
        if share < 0.8:
            continue
        # The number is the competition's id in the save (Ligue 1: 11, FM ID 16)
        cid = known.get(ref, ref)
        for u in members:
            if u not in groups:
                out[u] = (cid, members)
    return out


def _dump(save, club_uid, club_name, extras, loaned_out=frozenset(), reserve_of=None, joining=None):
    """Every player in the same shape as a ProjectFM Reader dump.json (players only).

    Nations are FM database ids (`natDb`); the app turns them into names.
    """
    nation_db_ids = {n.nation_id: n.database_id for n in save.nations()}
    # Club Unique IDs (the game database ids, as picture sites use them) and reputations
    try:
        clubs = list(save.clubs())
        club_ids = {c.uid: c.unique_id for c in clubs}
        club_rep = {c.uid: c.reputation for c in clubs}
        # Women's clubs (their youth intakes make women players)
        women_clubs = {c.uid for c in clubs if getattr(c.gender, "raw", None) == 1}
        # Based in: the nation whose football association the club belongs to (Toronto FC:
        # Canada, though it plays in the US league); older fmsave: the league's nation
        club_nation = {
            c.uid: nation_db_ids.get(getattr(c, "fa_nation_id", None) or c.nation_id)
            for c in clubs
        }
    except Exception:
        clubs, club_ids, club_rep, club_nation, women_clubs = [], {}, {}, {}, set()
    try:
        league_of, leagues = _leagues_once(save) if clubs else ({}, {})
    except Exception:
        league_of, leagues = {}, {}
    contracts = {}
    for c in save.contracts():
        contracts.setdefault(c.player_uid, c)
    players = []
    for p in save.players():
        if not p.name or _pid(p) is None:
            continue
        rep = p.reputation.world if p.reputation else None
        if p.club_uid is None and (rep is None or rep == 0xFFFF):
            continue
        c = contracts.get(p.uid)
        a = p.attributes
        attrs = {_camel(k): v for k, v in (asdict(a).items() if is_dataclass(a) else ())}
        pos = p.positions
        nats = [p.nation_id, *p.second_nation_ids]
        # The club he plays at: the club storing his registered team. A women's team (FM27
        # files it under the men's club, which "controls" it) or another affiliate's team has
        # its own club, league and gender; club_uid would be the controlling club
        team_club = getattr(p, "team_club_uid", None)
        at = team_club if team_club is not None else p.club_uid
        at_name = (getattr(p, "team_club_name", None) or p.club_name) if team_club is not None \
            else p.club_name
        row = {
            "id": _pid(p),
            "name": p.name,
            "lastName": p.last_name,
            "commonName": p.common_name,
            "age": p.age,
            "natDb": [nation_db_ids.get(n) for n in nats if n is not None],
            "club": at_name,
            "clubId": club_ids.get(at) if at is not None else None,
            "clubRep": club_rep.get(at) if at is not None else None,
            "league": league_of.get(at) if at is not None else None,
            "basedDb": club_nation.get(at) if at is not None else None,
            "dob": p.birth_date.isoformat() if p.birth_date else None,
            "ca": p.ability.current if p.ability else None,
            "pa": p.ability.potential if p.ability else None,
            "height": p.height_cm or None,
            "posArr": [_POSITION.get(x, x) for x in (*p.natural_positions, *p.accomplished_positions)],
            # The team he plays for: as FM registers him, or (another club's player FM gives
            # no team) the reserve or youth team most of his minutes were for
            # A team another club stores for the club controlling it is a B team (Espanyol B)
            # or a women's team: a B team is a reserve team, a women's team is not
            "teamType": (p.team_slot or (
                (reserve_of or {}).get(p.uid, 0) if p.club_uid != club_uid else 0))
            if team_club is None or p.club_uid == club_uid
            else (0 if (at in women_clubs or p.club_uid in women_clubs) else (p.team_slot or 1)),
            "footLeft": p.left_foot,
            "footRight": p.right_foot,
            "condition": p.raw_condition,
            "posRatings": {_POSITION.get(k.upper(), k.upper()): v for k, v in asdict(pos).items()}
            if is_dataclass(pos) else None,
            "attrs": attrs,
            "value": p.transfer_value,
            "wage": c.wage if c else None,
            "expires": c.end.isoformat() if c and c.end else None,
            "worldRep": rep,
        }
        if at in women_clubs or p.club_uid in women_clubs:
            row["women"] = True
        # The managed club's players out on loan at other clubs
        if p.uid in loaned_out:
            row["loanedOut"] = True
        # Joining the managed club: the agreed move's start date
        if joining and p.uid in joining:
            row["joining"] = joining[p.uid].isoformat()
        number, morale = extras.get(p.uid, (None, None))
        if number is not None:
            row["squadNo"] = number
        if morale is not None:
            row["morale"] = morale
        if p.personality is not None:
            for k in _PERSONALITY:
                row[k] = getattr(p.personality, k, None)
        traits = [t.raw for t in (getattr(p, "traits", None) or ())]
        if traits:
            row["traits"] = traits
        players.append(row)
    return {
        "leagues": leagues,
        "meta": {
            "game": "FM27",
            "gameDate": save.info.game_date,
            "myClub": club_name,
            "currency": "GBP",
            "source": "FM save",
            "projectfm": 1,
            # Which reader made the file (World tells when it is too old for a filter)
            "reader": READER_VERSION,
        },
        "players": players,
        "staff": [],
    }


def _raw(v):
    """A CodedValue's raw number (FM's own code), or None."""
    return getattr(v, "raw", None) if v is not None else None


# Competitions with more fixtures than this (world friendlies) keep only the club's games
_MAX_ALL_FIXTURES = 1500


def _competitions(save, club_uid, club_name):
    """Every competition the first team plays in this season: its fixtures and results,
    stages (cup rounds, groups) and per-player match stats."""
    fixtures = list(save.fixtures())
    try:
        events = _fixture_events(save)
    except Exception:  # a bonus: the competitions still import without goal times
        events = {}
    mine = [
        f for f in fixtures
        if (f.home_club_uid == club_uid and (f.home_team_slot or 0) == 0)
        or (f.away_club_uid == club_uid and (f.away_team_slot or 0) == 0)
    ]
    comp_ids = {f.competition_id for f in mine if f.competition_id is not None}
    comps = {c.id: c for c in save.competitions() if c.id in comp_ids}
    stages = [s for s in save.stages() if s.competition_id in comp_ids]
    by_comp = {}
    for f in fixtures:
        if f.competition_id in comp_ids:
            by_comp.setdefault(f.competition_id, []).append(f)

    # Each club's country (FM nation id, as flags use), for the continental competitions
    nation_db = {n.nation_id: n.database_id for n in save.nations()}
    all_clubs = list(save.clubs())
    club_nation = {c.uid: nation_db.get(c.nation_id) for c in all_clubs if c.nation_id is not None}
    # The clubs' Unique IDs (crests): fmsave's club key differs for most clubs (Bari 1109 is
    # Unique ID 1110 in the user's save)
    club_unique = {c.uid: c.unique_id for c in all_clubs}

    def fixture_row(f):
        return {
            "stage": f.stage_id,
            "round": _raw(f.round),
            "roundIndex": f.round_index,
            "date": f.date.isoformat() if f.date else None,
            "time": f.kick_off_time.strftime("%H:%M") if f.kick_off_time else None,
            "season": f.season_start_year,
            "home": f.home_club_uid,
            "homeName": f.home_club_name,
            "homeShort": f.home_club_short_name,
            "homeSlot": f.home_team_slot,
            "away": f.away_club_uid,
            "awayName": f.away_club_name,
            "awayShort": f.away_club_short_name,
            "awaySlot": f.away_team_slot,
            "hg": f.home_goals,
            "ag": f.away_goals,
            "played": f.played,
            "neutral": f.is_neutral_venue,
            "stadium": f.stadium_name,
            "leg": f.unknown.get("leg") if f.unknown else None,
            # FM's phase of the competition: in the Champions League (checked on the user's
            # save against the real draw) 0 = Champions Path, 1 = League Path, 2 = league
            # phase, 3 = knockout rounds
            "phase": f.unknown.get("phase") if f.unknown else None,
            "homeNation": club_nation.get(f.home_club_uid),
            "homeId": club_unique.get(f.home_club_uid),
            "awayId": club_unique.get(f.away_club_uid),
            "awayNation": club_nation.get(f.away_club_uid),
            **events.get((f.home_team_id, f.away_team_id, f.date), {}),
        }

    out = []
    for cid, comp in comps.items():
        fx = by_comp.get(cid, [])
        only_mine = len(fx) > _MAX_ALL_FIXTURES
        if only_mine:
            fx = [f for f in fx if f in mine]
        out.append({
            "id": cid,
            "databaseId": comp.database_id,
            "onlyMine": only_mine,
            "stages": [
                {"id": s.id, "round": _raw(s.round), "group": s.group_id, "previous": s.previous_stage_id}
                for s in stages if s.competition_id == cid
            ],
            "fixtures": [fixture_row(f) for f in sorted(fx, key=lambda f: (f.date or 0, f.kick_off_time or 0))],
        })

    # Per-player match stats in these competitions (FM keeps them for the teams it follows)
    players = {p.uid: p for p in save.players()}
    stats = []
    for m in save.player_match_stats():
        if m.competition_id not in comp_ids:
            continue
        p = players.get(m.player_uid)
        stats.append({
            "comp": m.competition_id,
            "date": m.date.isoformat(),
            "uniqueId": _pid(p) if p else None,
            "name": m.player_name,
            "club": p.club_uid if p else None,
            "clubName": p.club_short_name if p else None,
            "opponent": m.opponent_club_uid,
            "minutes": m.minutes,
            "leftAt": m.left_at_minute,
            "goals": m.goals,
            "assists": m.assists,
            "rating": m.rating,
            "position": _raw(m.position),
            # The position played: a one-bit mask in the same bit order as tactic positions
            # (checked on the user's save against 1,800 rows: each bit's players play there)
            "pos": _match_position(_raw(m.position)),
            "entered": getattr(m, "entered_at_minute", None),
            "passes": m.passes_attempted,
            "passesDone": m.passes_completed,
        })
    seasons = [f.season_start_year for f in mine if f.season_start_year]
    try:
        squads = _matchday_squads(save, club_uid, [f for fx in by_comp.values() for f in fx])
    except Exception:
        squads = []
    try:
        injuries = _injuries(save, club_uid)
    except Exception:
        injuries = []
    return {
        "squads": squads,
        "injuries": injuries,
        "club": club_uid,
        "clubName": club_name,
        "season": max(set(seasons), key=seasons.count) if seasons else None,
        "competitions": out,
        "playerMatches": stats,
    }


# Tactic position bits (fmsave names 11 of them; 5 and 6 are the wing-backs, 10 is M (C)).
# The app decodes the whole stored number (with its left/right flags) from Settings > FM codes.
def _match_position(mask):
    """FM position code of a match row's one-bit position mask, or None."""
    if not isinstance(mask, int) or mask <= 0 or mask & (mask - 1):
        return None
    return _TACTIC_POSITION.get(mask.bit_length() - 1)


_TACTIC_POSITION = {
    0: "GK", 2: "DR", 3: "DL", 4: "DC", 5: "WBR", 6: "WBL", 7: "DM", 8: "MR", 9: "ML", 10: "MC",
    11: "AMR", 12: "AML", 13: "AMC", 14: "ST",
}


def _slot_codes(role_bits, trail_bits, settings):
    """A slot block's role number, player instruction bits and marked position.

    fmsave slices the block as: first key (8 bytes), units of 24 bytes, trail (4 bytes). FM
    writes it as: count, then per entry a role key (8 bytes) followed by its player
    instructions (02 02 02, 8-byte bits, FF, 4-byte marked position), then 4 zero bytes and
    the active role number (8 bytes). So a unit's head byte and first field are an entry's
    instruction bits, its second field holds the marked position and the next entry's key; the
    last unit's top word and the trail hold the active role number. The entry whose key is
    the active role carries the instructions in use.
    """
    if not settings:
        role = ((role_bits or 0) >> 32) | ((trail_bits or 0) << 32)
        return str(role), None, None
    last = settings[-1]
    role = last.second_bits_high | ((trail_bits or 0) << 32)
    keys = [role_bits or 0] + [u.second_bits_middle | (u.second_bits_high << 32) for u in settings[:-1]]
    mask = 0xFFFFFFFBF91FFFFF
    pick = next((i for i, k in enumerate(keys) if k & mask == role & mask), len(settings) - 1)
    unit = settings[pick]
    bits = unit.head_byte | (unit.first_bits << 8)
    return str(role), str(bits), unit.second_bits_low


def _tactics(save, club_uid):
    """The first team's tactics (formation, style, mentality, roles, instructions) and selection."""
    players = {p.uid: _pid(p) for p in save.players() if p.club_uid == club_uid}
    out = []
    for t in save.tactics():
        if t.club_uid != club_uid or (t.team_slot or 0) != 0:
            continue
        slots = []
        for s in t.slots:
            raw = [_raw(x) for x in s.in_possession_positions]
            raw_oop = [_raw(x) for x in s.out_of_possession_positions]
            u = s.unknown or {}
            role, pi, _ = _slot_codes(u.get("in_possession_role_bits"), u.get("in_possession_trail_bits"),
                                      s.in_possession_settings)
            role_oop, pi_oop, mark_oop = _slot_codes(u.get("out_of_possession_role_bits"),
                                                     u.get("out_of_possession_trail_bits"),
                                                     s.out_of_possession_settings)
            slots.append({
                "number": s.number,
                "position": _TACTIC_POSITION.get(raw[0]) if raw else None,
                "positionOop": _TACTIC_POSITION.get(raw_oop[0]) if raw_oop else None,
                "mask": s.in_possession_mask,
                "maskOop": s.out_of_possession_mask,
                "role": role,
                "roleOop": role_oop,
                "pi": pi,
                "piOop": pi_oop,
                "markOop": mark_oop,
            })
        out.append({
            "index": t.index,
            "name": t.name,
            "style": t.style_name,
            "mentality": _plain(t.mentality),
            "instructionCodes": [v for k, v in sorted((t.unknown or {}).items()) if k.startswith("team_instruction_")],
            "slots": slots,
        })
    selection = [
        {"slot": s.slot, "substitute": s.substitute, "uniqueId": players.get(s.player_uid), "name": s.player_name}
        for s in save.selections()
        if s.club_uid == club_uid and (s.team_slot or 0) == 0
    ]
    return {"tactics": out, "selection": selection}


def _substitutions(report, squads):
    """Who replaced whom, from the list of the managed team's touchline actions at the end of
    its match reports (found by ProjectFM in FM27 saves). A substitution is: 04, time (u32),
    team (0 home, 1 away), minute, slot going off, slot coming on, where slots are the order of
    the squad's player records (0-10 the starting XI). Kept only when both players' own records
    agree (one went off and the other came on at that minute). Only the managed team's
    substitutions are in this list.
    """
    import re

    sides = (squads.home, squads.away)
    tail = max(sides[0][-1], sides[1][-1]) + 250
    found = []
    seen = set()
    for m in re.finditer(rb"(?=\x04(.{4})([\x00\x01])(.)(.)(.))", report[tail:], re.S):
        team, minute, off, on = m.group(2)[0], m.group(3)[0], m.group(4)[0], m.group(5)[0]
        side = sides[team]
        if not minute or off == on or off >= len(side) or not 11 <= on < len(side) or (team, on) in seen:
            continue
        if report[side[off] - 33] == minute and report[side[on] - 29] == minute:
            seen.add((team, on))
            found.append((team, off, on))
    return found


# FM27 27.1.0 put 5 more bytes in each player record of a match report, right after byte +35
# from the anchor (found by ProjectFM on the user's 27.1.0 save: records 222 -> 227 bytes, the
# match rating moved from +36 to +41, everything before +35 unchanged; the team block before
# each squad, read backwards from its first record, is the same). fmsave 0.14 only knows
# the 27.0 layout, so reports are framed with it first and with it moved by 5 bytes if that
# fails.
_REPORT_INSERT_AT = 35
_REPORT_INSERT = 5


def _shifted_layout(layout, by):
    import dataclasses

    def move(o):
        return o + by if o >= _REPORT_INSERT_AT else o

    changes = {
        "record_bytes": layout.record_bytes + by,
        "event_count_offset": move(layout.event_count_offset),
        "player_fields": tuple((n, t, move(o)) for n, t, o in layout.player_fields),
    }
    for name in ("distance_field", "progressive_passes_field"):
        t, o = getattr(layout, name)
        changes[name] = (t, move(o))
    return dataclasses.replace(layout, **changes)


def _matchday_squads(save, club_uid, fixtures):
    """Both matchday squads of every match FM keeps a report for, with each player's stats.

    Player records found by ProjectFM in FM27 reports (fmsave frames the records; offsets
    from each record's anchor): player record index + 1 (u32) at -99, goals -80, xG (f32)
    -75, shots -59, on target -58, yellow -37, red -36, assists -44, minute subbed off -33
    (0 = played on), minute came on -29 (0 = started or unused), passes attempted -14 and
    completed -13, tackles -8 / won -7, aerial challenges -5 / won -4, match rating (u16,
    x100) +36 (+41 from 27.1.0). The first eleven records of a squad are the starting XI. Checked against
    fmsave's own per-player match rows on 267 players (exact) and the subs on 771 team sheets.
    """
    import re
    from fmsave.readers import team_match_stats as T
    from fmsave._layouts import MatchReportLayout, find_layout
    from fmsave.readers._common import MATCH_REPORTS_SECTION

    if save.info.game != "FM27":
        return []
    # The report layout of this save's build (or the closest earlier one with the same schema)
    info = save._context.info
    schema = info.section_schemas.get(MATCH_REPORTS_SECTION)
    if schema is None:
        return []
    layout = find_layout(MatchReportLayout, MATCH_REPORTS_SECTION, schema, info.build).layout
    by_key = {}
    for f in fixtures:
        if f.played:
            by_key[(f.home_team_id, f.away_team_id, f.date)] = f
    if not by_key:
        return []
    by_uid = {p.uid: p for p in save.players()}
    records = save._context.player_records()
    person = {}
    for k, uid in enumerate(records.uids):
        p = by_uid.get(uid)
        person[records.pindexes[k] + 1] = (_pid(p) if p else None, p.name if p else None)
    try:
        named = _named_team_stats(save)
    except Exception:
        named = {}
    seed = re.compile(b"(?=" + re.escape(layout.anchor_run) + b")")
    # fmsave 0.18.3 takes the anchor run itself (bytes), earlier ones a compiled pattern
    import inspect
    takes_bytes = "seed_run" in inspect.signature(T._squads).parameters
    # 27.0 layout, then the 27.1 one (5 more bytes per player record)
    layouts = [(layout, 0), (_shifted_layout(layout, _REPORT_INSERT), _REPORT_INSERT)]
    out = []

    def player(report, a, starter, shift):
        def b(o):
            return report[a + o]

        uid, name = person.get(struct.unpack_from("<I", report, a - 99)[0], (None, None))
        rating = struct.unpack_from("<H", report, a + 36 + shift)[0]
        # Unused substitutes carry a default rating: they did not play
        if not starter and not report[a - 29]:
            rating = 0
        return {
            "id": uid,
            "name": name,
            "start": starter,
            "rating": rating / 100 if 0 < rating <= 1000 else None,
            "goals": b(-80),
            "assists": b(-44),
            "on": b(-29) or None,
            "off": b(-33) or None,
            "shots": b(-59),
            "onTarget": b(-58),
            "xg": round(struct.unpack_from("<f", report, a - 75)[0], 2),
            "passes": b(-14),
            "passesDone": b(-13),
            "tackles": b(-8),
            "tacklesWon": b(-7),
            "aerials": b(-5),
            "headersWon": b(-4),
            "yellow": b(-37),
            "red": b(-36),
            # Position played (one-bit mask at +10, starters and substitutes; checked on 800
            # line-ups of the user's save)
            "pos": _match_position(struct.unpack_from("<H", report, a + 10)[0]),
        }

    with save._context.section("match_stats_cfg") as section:
        for start, size in T.index_entries(section, layout, "save"):
            report = T._decompress(memoryview(section)[start:start + size], layout)
            head = T._header(report, layout) if report else None
            if head is None:
                continue
            f = by_key.get((head.home_team_id, head.away_team_id, head.kick_off.date()))
            if f is None:
                continue
            squads = shift = None
            for lay, by in layouts:
                squads = T._squads(report, lay, lay.anchor_run if takes_bytes else seed)
                if squads is not None:
                    shift = by
                    break
            if squads is None:
                continue
            sides = {}
            for side, anchors in (("home", squads.home), ("away", squads.away)):
                sides[side] = [player(report, a, i < 11, shift) for i, a in enumerate(anchors)]
            # Team stats: fmsave's when it framed this report, else worked out the same way
            # with the layout that framed it (27.1 reports)
            home_team = named.get((head.home_team_id, head.away_team_id, f.date, True))
            away_team = named.get((head.home_team_id, head.away_team_id, f.date, False))
            if home_team is None or away_team is None:
                try:
                    home_team, away_team = _team_rows(T, report, squads, lay)
                except Exception:
                    pass
            for team, off_slot, on_slot in _substitutions(report, squads):
                lineup = sides["home" if team == 0 else "away"]
                went, came = lineup[off_slot], lineup[on_slot]
                came["for"] = went["name"]
                went["replacedBy"] = came["name"]
            out.append({
                "date": f.date.isoformat(),
                "home": f.home_club_uid,
                "away": f.away_club_uid,
                "homeTeam": home_team,
                "awayTeam": away_team,
                "homePlayers": sides["home"],
                "awayPlayers": sides["away"],
                # Older app versions read these
                "homeSquad": [p["id"] for p in sides["home"] if p["id"]],
                "awaySquad": [p["id"] for p in sides["away"] if p["id"]],
                "homeXI": [p["id"] for p in sides["home"] if p["start"] and p["id"]],
                "awayXI": [p["id"] for p in sides["away"] if p["start"] and p["id"]],
                "homeBench": [p["id"] for p in sides["home"] if not p["start"] and p["id"]],
                "awayBench": [p["id"] for p in sides["away"] if not p["start"] and p["id"]],
                "names": {str(p["id"]): p["name"] for p in sides["home"] + sides["away"] if p["id"]},
            })
    return out


# Goal and shoot-out events (found by ProjectFM in FM27 saves). Each played fixture has a
# result packet stored just before the NEXT fixture record (fmsave reads its score). Packet:
# 1f, ..., +5 home goals, +7 home shoot-out goals (ff = none), +9 away goals, +11 away
# shoot-out goals, +25 event count (u32), then 16-byte events: scorer (u32), assister
# (i32, -1 none) as player record index + 1, time (u32), side (0 home, 1 away), type, minute, added minutes.
# Types: 0 goal, 1 own goal (counts for the side, scorer from the other team), 2 penalty,
# 3 not a goal (likely a missed penalty), 4 / 5 shoot-out kick scored / missed. Checked
# on 1,700 fixtures (goals add up to the score) and Cremonese 1-1 Sampdoria (6-5 pens).
def _fixture_events(save):
    import fmsave._save as S
    from fmsave.readers import fm27_span as span_mod

    if save.info.game != "FM27":
        return {}
    span = save.experimental_span()
    limits = span_mod.Fm27SpanLimits()
    frames = S.read_region_frames_bounded(
        save._require_open(),
        S.SPAN_REGION,
        maximum_frames=limits.maximum_frames,
        maximum_decompressed_bytes=limits.maximum_span_bytes,
        maximum_frame_output_bytes=limits.maximum_frame_bytes,
    )
    data, _ = span_mod._buffer_frames(frames, limits)
    owner = {}
    for c in span.fixtures:
        nxt = span_mod._next_core(data, c.offset, len(data), limits)
        if nxt and nxt[1]:
            owner[nxt[0]] = c.offset + 54
    # Event person ids are the player's record index + 1
    by_uid = {p.uid: p.name for p in save.players()}
    records = save._context.player_records()
    names = {records.pindexes[k] + 1: by_uid.get(uid) for k, uid in enumerate(records.uids)}
    out = {}
    for f in span.fixtures:
        pk = owner.get(f.offset)
        if pk is None or data[pk] != 31:
            continue
        hg, ag = data[pk + 5], data[pk + 9]
        if max(hg, ag) > 40:
            continue
        n = struct.unpack_from("<I", data, pk + 25)[0]
        evs = []
        for k in range(min(n, 60)):
            at = pk + 29 + 16 * k
            scorer, assist = struct.unpack_from("<Ii", data, at)
            evs.append([
                data[at + 12], data[at + 13], data[at + 14], data[at + 15],
                names.get(scorer), names.get(assist) if assist >= 0 else None,
            ])
        row = {}
        if evs:
            row["events"] = evs
        hp, ap = data[pk + 7], data[pk + 11]
        if hp != 255 and ap != 255:
            row["pens"] = [hp, ap]
        if row:
            out[(f.home_team_id, f.away_team_id, f.date)] = row
    return out


# Team match stats as the save reader reads them (checked on the user's 27.0.1 saves: every
# number matched FM's match stats screens for Venezia and Ravenna); each block is only used
# when its passes agree with ProjectFM's own reading of the same report.
_NAMED_STATS = (
    "shots", "shots_on_target", "blocked_shots", "shots_outside_box", "clear_cut_chances",
    "woodwork", "fouls_made", "offsides", "yellow_cards", "red_cards", "crosses_attempted",
    "crosses_completed", "tackles_attempted", "tackles_completed",
    "aerial_challenges_attempted", "headers_won", "distance_km", "expected_goals",
    "non_penalty_expected_goals", "corners", "passes_attempted", "passes_completed",
    "final_third_passes", "progressive_passes", "possession_percent",
    "ball_distribution_percent",
)


def _team_rows(T, report, squads, layout):
    """Both teams' match stats from a framed report, as fmsave's team_match_stats works them out."""
    home = T._team_values(report, squads.home, squads.detailed, layout)
    away = T._team_values(report, squads.away, squads.detailed, layout)
    hp, ap = T._possession(int(home["passes_completed"] or 0), int(away["passes_completed"] or 0))
    hb, ab = T._shares_half_up(
        int(home.pop("ball_distribution_units") or 0), int(away.pop("ball_distribution_units") or 0)
    )
    rows = []
    for values, possession, ball in ((home, hp, hb), (away, ap, ab)):
        values = dict(values, possession_percent=possession, ball_distribution_percent=ball)
        d = {}
        for k in _NAMED_STATS:
            v = values.get(k)
            d[k] = round(v, 3) if isinstance(v, float) else v
        rows.append(d)
    return rows[0], rows[1]


def _named_team_stats(save):
    if save.info.game != "FM27":
        return {}
    rows = list(save.team_match_stats())
    out = {}
    for r in rows:
        d = {}
        for k in _NAMED_STATS:
            v = getattr(r, k, None)
            d[k] = round(v, 3) if isinstance(v, float) else v
        out[(r.home_team_id, r.away_team_id, r.date, r.is_home)] = d
    return out


def _injuries(save, club_uid):
    """Injuries recorded for the club's players (date, cause, severity; no duration)."""
    players = {p.uid: _pid(p) for p in save.players() if p.club_uid == club_uid}
    out = []
    for i in save.injuries():
        if i.club_uid != club_uid or i.player_uid not in players:
            continue
        out.append({
            "uniqueId": players[i.player_uid],
            "date": i.date.isoformat() if i.date else None,
            "cause": _plain(i.cause) if i.cause is not None else None,
            "severity": _plain(i.severity) if i.severity is not None else None,
            "type": i.type_name,
        })
    return out


# FM27 numbers on each season line that fmsave does not read, by their offset in the line
# (current season) or in the archive unit (past seasons; line offset + 13). All checked
# against the game: team goals, team goals conceded, games won and lost (while the player
# was on the pitch: in-game Team Goals, Tcon, Games Won/Lost), pressures (past seasons:
# fmsave leaves them out of FM27 history) and FM's four pass pairs per player (short,
# medium, long passes and switches of play; FM's own names, the save's order of short and
# medium is not shown anywhere in the game: short first is the best fit, as midfielders
# lead the first and centre-backs the second)
_EXTRA_U16 = (
    ("team_goals", 19), ("team_goals_conceded", 21), ("games_won", 23), ("games_lost", 25),
    ("short_passes_attempted", 139), ("short_passes_completed", 141),
    ("medium_passes_attempted", 143), ("medium_passes_completed", 145),
    ("long_passes_attempted", 147), ("long_passes_completed", 149),
    ("switches_attempted", 151), ("switches_completed", 153),
)
_EXTRA_HISTORY_ONLY = (("pressures_attempted", 121), ("pressures_completed", 123))
_EXTRA_FIELDS = tuple(n for n, _ in _EXTRA_U16) + ("games_drawn",)
# id(row) -> (row, {field: value}); rows are fmsave's cached ones, so later reads match
_EXTRA = {}


def _read_extras(save):
    """Reads this season's and past seasons' lines once while noting where each line sits,
    and keeps the numbers fmsave leaves out. Lines and rows come in the same order (one row
    per line); if the counts differ nothing is kept."""
    if save.info.game != "FM27":
        return
    from fmsave.readers import season_stats as _ss, season_history as _sh

    def keep(rows, seen, base, history):
        if not seen or len(seen) != len(rows):
            return
        for r, (body, at) in zip(rows, seen):
            vals = {n: struct.unpack_from("<H", body, at + off + base)[0] for n, off in _EXTRA_U16}
            if history:
                for n, off in _EXTRA_HISTORY_ONLY:
                    vals[n] = struct.unpack_from("<H", body, at + off + base)[0]
            apps = (getattr(r, "starts", 0) or 0) + (getattr(r, "substitute_appearances", 0) or 0)
            vals["games_drawn"] = max(0, apps - vals["games_won"] - vals["games_lost"])
            _EXTRA[id(r)] = (r, vals)

    seen = []
    real = _ss._decode

    def spy(body, offset, line_reader, rating_scale):
        seen.append((body, offset))
        return real(body, offset, line_reader, rating_scale)

    _ss._decode = spy
    try:
        rows = list(save.player_season_stats())
    except Exception:
        rows = []
    finally:
        _ss._decode = real
    keep(rows, seen, 0, False)

    seen2 = []
    meta = _sh._METADATA

    class _Spy:
        size = meta.size

        def unpack_from(self, buf, at):
            seen2.append((buf, at - 1))
            return meta.unpack_from(buf, at)

    _sh._METADATA = _Spy()
    try:
        rows = list(save.player_season_history())
    except Exception:
        rows = []
    finally:
        _sh._METADATA = meta
    keep(rows, seen2, 13, True)


def _extra(r, name):
    """A number fmsave leaves out (see _EXTRA_U16), or None."""
    e = _EXTRA.get(id(r))
    return e[1].get(name) if e and e[0] is r else None


# Season stats kept for every player in the game (the World stats), by competition kind
_WORLD_STAT_KINDS = ("overall", "league", "cup", "continental")
_WORLD_STAT_SKIP = {
    "player_uid", "player_name", "kind", "team_id", "club_uid", "club_name",
    "club_short_name", "team_slot", "minutes_since_last_goal",
    # Archived seasons (fmsave's player season history)
    "season_year", "competition_reference",
}
# Archived seasons read from the save's history: the most recent ones only
_HISTORY_YEARS = 3


def _value(r, name):
    """A line's number: fmsave's, else the one read beside it (pressures of past seasons)."""
    v = getattr(r, name, None)
    return _extra(r, name) if v is None else v


def _played(r):
    """The line counts: minutes, or (archived lines of some leagues keep no minutes)
    appearances."""
    return bool(r.minutes or (getattr(r, "starts", 0) or 0)
                or (getattr(r, "substitute_appearances", 0) or 0))


# Lookups shared by the World stats of every season read (cleared for each save)
_SAVE_CACHE = {}


def _once(name, make):
    if name not in _SAVE_CACHE:
        _SAVE_CACHE[name] = make()
    return _SAVE_CACHE[name]


def _line_leagues(save, rows):
    """{id(line): league id} for league lines: the competition the line names (FM database
    id, as the World's leagues), else the one most lines of the same club and team name that
    season, else (first team) the club's league today. None when not known (a reserve team's
    line naming nothing)."""
    def comps():
        try:
            return {c.id: c.database_id for c in save.competitions()}
        except Exception:
            return {}

    def leagues():
        try:
            return _leagues_once(save)[0]
        except Exception:
            return {}

    comp_db = _once("comp_db", comps)
    league_of = _once("league_of", leagues)
    rows = [r for r in rows if _kind(r) == "league"]
    named, votes = {}, {}
    for r in rows:
        ref = getattr(r, "competition_reference", None)
        lid = comp_db.get(ref) if ref is not None and ref != _EMPTY_NUMBER else None
        if lid is None:
            continue
        named[id(r)] = lid
        key = (getattr(r, "season_year", None), r.club_uid, getattr(r, "team_slot", 0) or 0)
        v = votes.setdefault(key, {})
        v[lid] = v.get(lid, 0) + 1
    out = {}
    for r in rows:
        if id(r) in named:
            out[id(r)] = named[id(r)]
            continue
        slot = getattr(r, "team_slot", 0) or 0
        v = votes.get((getattr(r, "season_year", None), r.club_uid, slot))
        if v:
            out[id(r)] = max(v, key=v.get)
        elif slot == 0 and r.club_uid in league_of:
            out[id(r)] = league_of[r.club_uid]
        else:
            out[id(r)] = None
    return out


def _left_this_season(history):
    """Lines FM archived this season when a player left a club mid-season (Hojlund, Napoli to
    Real Madrid in January 2028: his 14 Serie A goals are a 2027 history line, not a line of
    this season's stats). Per competition: the lines of years after its last full archive (the
    latest year with at least half its biggest year's lines). Lines naming no competition are
    left out (65535 names none)."""
    def comp_of(r):
        c = getattr(r, "competition_reference", None)
        return None if c is None or c >= 0xFFFF else c  # 65535: none

    counts = {}
    for r in history:
        comp = comp_of(r)
        if comp is None or not r.season_year:
            continue
        by = counts.setdefault(comp, {})
        by[r.season_year] = by.get(r.season_year, 0) + 1
    last_full = {}
    for comp, by in counts.items():
        top = max(by.values())
        last_full[comp] = max(y for y, n in by.items() if n * 2 >= top)
    return [r for r in history
            if r.season_year and comp_of(r) is not None
            and r.season_year > last_full[comp_of(r)]]


def _world_stats(save, rows, left=()):
    """Every player's season stats in a compact table: field names once, then one row per
    player and competition kind ([unique id, kind index, values in field order]). Rows of
    one player at several clubs (a transfer or loan this season) are added together; the
    average rating is weighted by rated appearances."""
    from dataclasses import fields

    if not rows:
        return None
    names = [f.name for f in fields(rows[0]) if f.name not in _WORLD_STAT_SKIP
             and f.name not in set(getattr(type(rows[0]), "COMPUTED_FIELDS", ()) or ())]
    # Minutes for a club's reserve or youth team (team slot 1+), so the app can tell
    # stats from youth games apart from first-team ones
    if _EXTRA:
        names += [n for n in _EXTRA_FIELDS if n not in names]
    names = [n for n in names if n != "reserve_minutes"] + ["reserve_minutes"]
    unique = _once("unique", lambda: {p.uid: _pid(p) for p in save.players()})
    # One line per player, team and competition kind: FM keeps a loan and the permanent
    # contract that follows it at the same club as two sets of lines carrying the same season
    # (Garnacho at Aston Villa, 2026/27); the larger copy counts once. Different teams in one
    # season (a real move) still add up
    one = {}
    left_ids = {id(r) for r in left}
    for r in [*rows, *left]:
        key = (r.player_uid, getattr(r, "team_id", None), _kind(r))
        old = one.get(key)
        if old is None or (r.minutes or 0, getattr(r, "starts", 0) or 0) > (
                old.minutes or 0, getattr(old, "starts", 0) or 0):
            one[key] = r
    rows = list(one.values())
    # League lines by league too, so the app can tell which league the minutes were in
    try:
        line_league = _line_leagues(save, rows)
    except Exception:
        line_league = {}
    by_league = {}
    # The club of each player's games in each league: the one with most of his minutes there
    # (a player who moved within a league keeps the club he played most for)
    club_of_line = {}
    acc = {}
    ri, ai = names.index("rated_appearances"), names.index("average_rating")
    # The values of a line in field order, fast: fmsave's fields at once, then (missing or
    # left out by fmsave) the numbers read beside it, as _value
    read = names[:-1]
    have = {f.name for f in fields(rows[0])}
    own = [n for n in read if n in have]  # fmsave's fields
    getter = attrgetter(*own)
    pad = [None] * (len(read) - len(own))  # numbers fmsave has no field for (read beside)
    if read[:len(own)] != own or not own:  # not fmsave's fields first: one by one
        getter = None
    # Lines of clubs left this season, by player: they count in "all competitions" too
    left_vals = {}
    for r in rows:
        kind = _kind(r)
        if kind not in _WORLD_STAT_KINDS:
            continue
        uid = unique.get(r.player_uid)
        if uid is None or not _played(r):
            continue
        key = (uid, _WORLD_STAT_KINDS.index(kind))
        try:
            if getter is None:
                raise AttributeError
            got = getter(r)
            vals = (list(got) if len(own) > 1 else [got]) + pad
        except AttributeError:  # a line of another kind (this season's beside the archive)
            vals = [getattr(r, n, None) for n in read]
        if None in vals:
            e = _EXTRA.get(id(r))
            if e and e[0] is r:
                ex = e[1]
                vals = [ex.get(n) if v is None else v for n, v in zip(read, vals)]
        vals.append(r.minutes if (getattr(r, "team_slot", 0) or 0) > 0 else 0)
        types = set(map(type, vals))
        if types <= _INT:
            pass
        elif types <= _NUM_NONE:  # None (not read) and NaN count as 0
            vals = [0 if v is None or v != v else v for v in vals]
        else:
            vals = [v if isinstance(v, (int, float)) and v == v else 0 for v in vals]
        if kind == "league":
            lkey = (uid, line_league.get(id(r)) or 0)
            cu = getattr(r, "club_uid", None)
            if cu is not None:
                mins = club_of_line.setdefault(lkey, {})
                mins[cu] = mins.get(cu, 0) + (r.minutes or 0) + 1
            old = by_league.get(lkey)
            if old is None:
                by_league[lkey] = list(vals)
            else:
                ra, rb = old[ri], vals[ri]
                rating = (old[ai] * ra + vals[ai] * rb) / (ra + rb) if ra + rb else 0
                by_league[lkey] = list(map(add, old, vals))
                by_league[lkey][ai] = rating
        if left_ids and id(r) in left_ids and kind != "overall":
            left_vals.setdefault(uid, []).append(vals)
        if key in acc:
            old = acc[key]
            ra, rb = old[ri], vals[ri]
            rating = (old[ai] * ra + vals[ai] * rb) / (ra + rb) if ra + rb else 0
            acc[key] = list(map(add, old, vals))
            acc[key][ai] = rating
        else:
            acc[key] = vals
    # A player with no "all competitions" line (archived seasons often keep only league, cup
    # and continental lines: Hugo Caroz's 2026/27) gets their sum, as FM's Overall (Club)
    overall = _WORLD_STAT_KINDS.index("overall")
    has_overall = {uid for uid, k in acc if k == overall}
    for (uid, k), vals in list(acc.items()):
        if k == overall or uid in has_overall:
            continue
        cur = acc.get((uid, overall))
        if cur is None:
            acc[(uid, overall)] = list(vals)
            continue
        ra, rb = cur[ri], vals[ri]
        rating = (cur[ai] * ra + vals[ai] * rb) / (ra + rb) if ra + rb else 0
        acc[(uid, overall)] = [a + b for a, b in zip(cur, vals)]
        acc[(uid, overall)][ai] = rating
    # A player with an "all competitions" line now: add the clubs he left this season
    for uid, more in left_vals.items():
        if uid not in has_overall:
            continue
        for vals in more:
            cur = acc[(uid, overall)]
            ra, rb = cur[ri], vals[ri]
            rating = (cur[ai] * ra + vals[ai] * rb) / (ra + rb) if ra + rb else 0
            acc[(uid, overall)] = [a + b for a, b in zip(cur, vals)]
            acc[(uid, overall)][ai] = rating
    out = []
    for (uid, k), vals in acc.items():
        out.append([uid, k, *[round(v, 2) if type(v) is float else v for v in vals]])
    # Each player's league: one league → {unique id: league}; several (a move, or lines whose
    # league is not known: 0) → his league lines split by league
    leagues_of = {}
    for uid, lid in by_league:
        leagues_of.setdefault(uid, []).append(lid)
    league, split = {}, []
    for uid, lids in leagues_of.items():
        if len(lids) == 1 and lids[0]:
            league[str(uid)] = lids[0]
            continue
        for lid in lids:
            if lid:
                split.append([uid, lid, *[round(v, 2) if type(v) is float else v
                                          for v in by_league[(uid, lid)]]])
    # "unique id:league" -> [club Unique ID (crest), club name] for every league line
    def club_info():
        try:
            return {c.uid: (c.unique_id, c.name) for c in save.clubs()}
        except Exception:
            return {}

    info = _once("club_info", club_info)
    clubs = {}
    for (uid, lid), mins in club_of_line.items():
        if not lid:
            continue
        cu = max(mins, key=mins.get)
        uniq, name = info.get(cu, (None, None))
        if name:
            clubs[f"{uid}:{lid}"] = [uniq, name]
    return {"kinds": list(_WORLD_STAT_KINDS), "fields": names, "rows": out,
            "league": league, "split": split, "clubs": clubs, "reader": READER_VERSION}


def _world_history(save, club_uid, last_season_rows=(), skip_years=()):
    """Archived season stats (the save's player history), one World stats table per year, for
    the most recent years. The year's meaning (start or end of the season) is not confirmed,
    so the most recent year of the user's own players is given too: the app lines it up with
    the season just finished."""
    rows = list(save.player_season_history())
    if not rows:
        return None
    years = sorted({r.season_year for r in rows if r.season_year}, reverse=True)[:_HISTORY_YEARS]
    mine = [r.season_year for r in rows
            if getattr(r, "club_uid", None) == club_uid and _played(r) and r.season_year]
    out, about = {}, {}
    counts = {}
    for r in rows:
        if r.season_year:
            counts[r.season_year] = counts.get(r.season_year, 0) + 1
    last = max(counts, key=counts.get) if counts else None
    # Years the app already holds in the current format (it sends them): not built again. The
    # newest years never are skipped: the season just finished still fills up
    skip = set(skip_years or ()) - {last, max(years) if years else None}
    skipped = []
    for y in years:
        year_rows = [r for r in rows if r.season_year == y]
        # The season just finished also holds the "this season" stats of teams whose league
        # has not moved them into the history yet
        if y == last:
            year_rows += list(last_season_rows)
        table = None if y in skip else _world_stats(save, year_rows)
        if y in skip:
            skipped.append(y)
        if table:
            out[str(y)] = table
        # What each year holds, so the user can tell which season it is
        about[str(y)] = {
            "players": len({r.player_uid for r in year_rows if _played(r)}),
            # Players whose lines have appearances but no minutes (kept since reader 35)
            "noMinutes": len({r.player_uid for r in year_rows if _played(r) and not r.minutes}),
            "mine": len({r.player_uid for r in year_rows
                         if getattr(r, "club_uid", None) == club_uid and _played(r)}),
        }
    return {"years": out, "latestMine": max(mine) if mine else None, "about": about,
            "skipped": skipped}


def _loan_spell(c, today=None):
    """The latest record of another club without terms of its own (the loan spell), or None.
    With today, only a spell that has started."""
    try:
        return next(
            (
                e
                for e in reversed(list(c.chain or ()))
                if not e.has_terms
                and e.club_uid is not None
                and e.club_uid != c.club_uid
                and (today is None or e.start is None or e.start <= today)
            ),
            None,
        )
    except Exception:
        return None


def _owner_and_spell(c, today):
    """(owner, spell) from a contract's chain: the owner is the record with terms that started
    most recently (a player bought and loaned on keeps the seller's record too: Zé Lucas,
    PSG's from 1 January and Fiorentina's from 8 January 2028, at Palermo); the spell is the
    latest started record of another club without terms since then (where he plays on loan).
    Records that start after today (agreed moves) do not count. Either can be None."""
    try:
        chain = list(c.chain or ())
        started = lambda e: e.start is None or today is None or e.start <= today
        key = lambda e: e.start or date.min
        owned = [e for e in chain if e.has_terms and e.club_uid is not None and started(e)]
        if not owned:
            return None, None
        owner = max(owned, key=key)
        spells = [
            e for e in chain
            if not e.has_terms and e.club_uid is not None and e.club_uid != owner.club_uid
            and started(e) and (owner.start is None or e.start is None or e.start >= owner.start)
        ]
        return owner, (max(spells, key=key) if spells else None)
    except Exception:
        return None, None


def _loan_info(c, club_uid, loaned_out=False, today=None):
    """A loan to or from the club: who owns him, where he plays, the dates and the wage the
    borrowing club pays. fmsave flags most loans; a few (Pote at Fiorentina, owned by
    Sporting) only show as a chain record of the managed club without terms of its own."""
    try:
        if loaned_out:
            owner, at = _owner_and_spell(c, today)
            if owner is not None and owner.club_uid == club_uid and at is not None:
                return {
                    "from": owner.club_name,
                    "at": at.club_name,
                    "start": at.start,
                    "end": c.loan_end if c.on_loan else None,
                    "wage": at.wage,
                }
        spell = _loan_spell(c)
        loan_in = spell and c.club_uid != club_uid and spell.club_uid == club_uid
        if not c.on_loan and not loan_in and not (loaned_out and spell):
            return None
        return {
            "from": c.loan_parent_club_name or c.club_name,
            "at": spell.club_name if spell else None,
            "start": c.loan_start or (spell.start if spell else None),
            "end": c.loan_end,
            "wage": spell.wage if spell else None,
        }
    except Exception:
        return None


def _joining(c, club_uid, today):
    """The start date of an agreed move to the club, or None: the latest contract record with
    terms that starts after the game date is the club's (the same rule as the agreed contract
    shown on the player: Drăguşin and Njie to Fiorentina, checked in game)."""
    try:
        recs = [e for e in (c.chain or ()) if e.has_terms and e.start and today and e.start > today]
    except Exception:
        return None
    if not recs:
        return None
    last = max(recs, key=lambda e: e.start)
    return last.start if last.club_uid == club_uid else None


def _future_moves(c, today):
    """Contracts agreed to start later (a loan with an obligation to buy, or a transfer already
    agreed): club, start, end and wage. Read from chain records with terms that start after
    the game date (unconfirmed in game)."""
    out = []
    try:
        for e in c.chain or ():
            if e.has_terms and e.start and today and e.start > today:
                out.append({"club": e.club_name, "start": e.start, "end": e.end, "wage": e.wage})
    except Exception:
        pass
    return out


def extract(path, check=None, report=False, out_path=None, skip_years=None, part="all"):
    """The save as JSON text; with out_path, written to that file instead (returns None).

    part: "all"; or, for two readers at once, "main" (everything but competitions, staff and
    scouts) and "side" (only those): together the same as "all"."""
    # Seconds each part of the reading took (shown in the import result)
    timings, clock = {}, [time.perf_counter()]

    def mark(name):
        now = time.perf_counter()
        timings[name] = round(now - clock[0], 1)
        clock[0] = now

    _SAVE_CACHE.clear()
    if isinstance(skip_years, str):  # from the app: JSON text
        skip_years = json.loads(skip_years)
    with fmsave.open(path) as save:
        if part == "side":
            clubs = save.managed_clubs()
            if not clubs:
                raise ValueError("No managed club found in this save.")
            out = {"reader": READER_VERSION}
            _side(save, clubs[0].club_uid, clubs[0].club_name, out, mark)
            out["timings"] = timings
            return _write(out, out_path)
        # First, so the contract records are noted the one time fmsave reads them
        try:
            extras = _squad_numbers_and_morale(save)
        except Exception:  # a bonus: never lose the import over it
            extras = {}
        clubs = save.managed_clubs()
        if not clubs:
            raise ValueError("No managed club found in this save.")
        try:
            _EXTRA.clear()
            _read_extras(save)
        except Exception:  # a bonus: never lose the import over it
            _EXTRA.clear()
        club_uid = clubs[0].club_uid
        players = list(save.players().where(club_uid=club_uid))
        # By player, not by the contract's club: that is empty on some contracts
        try:
            contracts = list(save.contracts())
            contracts_error = None
        except Exception as e:  # never lose the squad import over one part of the save
            contracts, contracts_error = [], str(e)
        mine = {p.uid for p in players}
        # Players the club owns who are out on loan: fmsave's flag, or (registered elsewhere)
        # the club's contract is the latest one in effect and he has a spell at another club
        # since it started
        today = save.info.game_date

        def ours_on_loan(c):
            if c.club_uid == club_uid and c.on_loan:
                return True
            if c.player_uid in mine:
                return False
            owner, spell = _owner_and_spell(c, today)
            return owner is not None and owner.club_uid == club_uid and spell is not None

        loaned_out = {c.player_uid for c in contracts if ours_on_loan(c)}
        # Players at other clubs with an agreed move to the club (shown in the squad as joining)
        joining = {}
        for c in contracts:
            if c.player_uid in mine or c.player_uid in loaned_out:
                continue
            d = _joining(c, club_uid, today)
            if d is not None:
                joining[c.player_uid] = d
        if (loaned_out | set(joining)) - mine:
            try:
                players += [p for p in save.players()
                            if (p.uid in loaned_out or p.uid in joining) and p.uid not in mine]
            except Exception:
                loaned_out, joining = set(), {}
        uid_to_unique = {p.uid: _pid(p) for p in players}
        out = {
            "reader": READER_VERSION,
            "club": clubs[0].club_name,
            "gameDate": save.info.game_date,
            "players": [],
            "contracts": [],
            "stats": [],
        }
        try:
            training = _training_by_uid(save, {p.uid for p in players})
        except Exception:
            training = {}
        for p in players:
            out["players"].append({
                "uniqueId": _pid(p),
                # Individual training (role, focus, intensity, rest), as far as it was found
                "training": training.get(p.uid) or None,
                "name": p.name,
                # The player's real name when the save keeps one (Pote: Pedro António Pereira
                # Gonçalves), else first plus last name
                "legalName": getattr(p, "legal_name", None),
                "fullName": getattr(p, "full_name", None),
                "leftFoot": p.left_foot,
                "rightFoot": p.right_foot,
                "personality": asdict(p.personality) if is_dataclass(p.personality) else None,
                # Trait bit numbers (FM's player traits); names are the app's
                "traits": [t.raw for t in (getattr(p, "traits", None) or ())],
            })
        if contracts_error:
            out["contractsError"] = contracts_error
        for c in contracts:
            uid = uid_to_unique.get(c.player_uid)
            if uid is None:
                continue
            out["contracts"].append({
                "uniqueId": uid,
                "wage": c.wage,
                "start": c.start,
                "end": c.end,
                "squadStatus": c.squad_status,
                "kind": c.kind,
                "onLoan": c.on_loan,
                "club": c.club_name,
                "loan": _loan_info(c, club_uid, c.player_uid in loaned_out, today),
                "future": _future_moves(c, save.info.game_date),
                "clauses": [
                    {"kind": cl.kind, "value": getattr(cl, "value", None)} for cl in (c.clauses or ())
                ],
            })
        mark("squad and contracts")
        try:
            season_stats = list(save.player_season_stats())
        except Exception as e:
            season_stats = []
            out["statsError"] = str(e)
        mark("season stats")
        # FM moves a league's stats into the players' history when that league's new season
        # starts, league by league. Until then a team's "this season" stats are still the
        # season just finished. A team with no history line for the season just finished has
        # not moved on yet: its current stats belong to that season, not the new one
        last_season_rows = []
        try:
            history = list(save.player_season_history())
            counts = {}
            for r in history:
                if r.season_year:
                    counts[r.season_year] = counts.get(r.season_year, 0) + 1
            if counts:
                finished = max(counts, key=counts.get)
                moved_on = {r.team_id for r in history
                            if r.season_year == finished and r.team_id is not None}
                if moved_on:
                    last_season_rows = [r for r in season_stats
                                        if r.team_id is not None and r.team_id not in moved_on]
                    keep = set(map(id, last_season_rows))
                    season_stats_now = [r for r in season_stats if id(r) not in keep]
                    out["statsSplit"] = {"lastSeasonYear": finished,
                                         "lastSeasonRows": len(last_season_rows),
                                         "thisSeasonRows": len(season_stats_now)}
                    season_stats_world = season_stats_now
                else:
                    season_stats_world = season_stats
            else:
                season_stats_world = season_stats
        except Exception as e:
            season_stats_world = season_stats
            out["statsSplitError"] = str(e)
        try:
            try:
                left = _left_this_season(history)
            except Exception:  # no history read: nothing to add
                left = ()
            out["worldStats"] = _world_stats(save, season_stats_world, left)
        except Exception as e:  # a bonus: never lose the import over it
            out["worldStats"] = None
            out["worldStatsError"] = str(e)
        mark("world stats")
        try:
            out["worldHistory"] = _world_history(save, club_uid, last_season_rows, skip_years)
        except Exception as e:  # FM27's history layout is not confirmed: never lose the import
            out["worldHistory"] = None
            out["worldHistoryError"] = str(e)
        if report:
            try:
                out["leagueReport"] = _league_report(save)
            except Exception as e:
                out["leagueReport"] = {"error": str(e)}
        if check:
            try:
                out["check"] = _check_player(save, check, season_stats, last_season_rows)
                # And what the app's stats files got for them
                ids = {p["id"] for p in out["check"]["players"]}
                ws = out.get("worldStats") or {}
                out["check"]["thisSeasonFile"] = {
                    "fields": ws.get("fields"),
                    "rows": [r for r in ws.get("rows", []) if r[0] in ids]}
                wh = (out.get("worldHistory") or {}).get("years", {})
                out["check"]["pastSeasonFiles"] = {
                    y: [r for r in t["rows"] if r[0] in ids] for y, t in wh.items()}
            except Exception as e:
                out["check"] = {"error": str(e)}
        for st in season_stats:
            uid = uid_to_unique.get(st.player_uid)
            # This season's rows for your players at your club (not earlier clubs)
            if uid is None or st.club_uid not in (club_uid, None):
                continue
            row = asdict(st)
            e = _EXTRA.get(id(st))
            if e and e[0] is st:
                row.update(e[1])
            row["uniqueId"] = uid
            out["stats"].append(row)
        mark("past seasons")
        # Players who played most of their minutes (this season, else the season just
        # finished) for a reserve or youth team: that team's slot
        reserve_of = {}
        try:
            for rows in (season_stats_world, last_season_rows):
                mins, res = {}, {}
                # All competitions where the save has that line, else the league's
                kinds = {_plain(r.kind) for r in rows}
                kind = "overall" if "overall" in kinds else "league"
                for r in rows:
                    if _plain(r.kind) != kind or not _played(r):
                        continue
                    mins[r.player_uid] = mins.get(r.player_uid, 0) + r.minutes
                    slot = getattr(r, "team_slot", 0) or 0
                    if slot > 0:
                        best = res.get(r.player_uid, (0, slot))
                        res[r.player_uid] = (best[0] + r.minutes, slot)
                for uid, total in mins.items():
                    if uid in reserve_of:
                        continue
                    got = res.get(uid)
                    reserve_of[uid] = got[1] if got and got[0] > total / 2 else 0
        except Exception:
            reserve_of = {}
        out["dump"] = _dump(save, club_uid, clubs[0].club_name, extras, frozenset(loaned_out),
                            reserve_of, joining)
        # League ids that changed since readers before 43 (for the user's league names)
        out["leagueIdMoves"] = {str(k): v for k, v in _LEAGUE_MOVES.items() if k != v}
        mark("world players and leagues")
        try:
            out["tactics"] = _tactics(save, club_uid)
        except Exception as e:
            out["tactics"] = None
            out["tacticsError"] = str(e)
        mark("tactics")
        if part != "main":
            _side(save, club_uid, clubs[0].club_name, out, mark)
        out["timings"] = timings
        return _write(out, out_path)


def _write(out, out_path):
    text = json.dumps(out, default=_plain)
    if out_path is None:
        return text
    # In pieces: the browser gets the result as a file, never as one giant string
    # (a 312-million-character string reached the browser as garbage)
    del out
    step = 16 * 1024 * 1024
    with open(out_path, "wb") as f:
        for i in range(0, len(text), step):
            f.write(text[i : i + step].encode("utf-8"))
    return None


def _side(save, club_uid, club_name, out, mark):
    """Competitions, staff and scouts (the second reader's part)."""
    try:
        out["competitions"] = _competitions(save, club_uid, club_name)
    except Exception as e:  # never lose the rest of the import over it
        out["competitions"] = None
        out["competitionsError"] = str(e)
    mark("competitions")
    try:
        out["staff"] = _all_staff(save, club_uid)
    except Exception as e:
        out["staff"] = []
        out["staffError"] = str(e)
    try:
        out["worldStaff"] = _world_staff(save, club_uid)
    except Exception as e:  # a bonus: never lose the import over it
        out["worldStaff"] = None
        out["worldStaffError"] = str(e)
    try:
        out["scouts"] = _scouts(save, club_uid)
    except Exception as e:  # scouts are a bonus: never lose the squad import over them
        out["scouts"] = []
        out["scoutsError"] = str(e)
    mark("staff and scouts")


if __name__ == "__main__":
    import sys

    print(extract(sys.argv[1]))
