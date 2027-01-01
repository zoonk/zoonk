import { tables } from "@zoonk/db";
import "server-only";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { byName } from "../../people/_utils/by-name";
import { isAwayOn } from "../../people/_utils/is-away";
import { worksBy } from "../../people/_utils/works-by";
import { findUntil, readRecords } from "./coverage-records";

/**
 * `isAway`: they're out, from everything, until the day they're back or until somebody says so (null).
 * Otherwise it's this one training, until a day and with why, as somebody said.
 */
type Excused = { isAway: boolean; until: Date | null; why: string | null };

type MissingPerson = {
  /** The teams they're in. */
  groupIds: string[];
  dueOn: Date | null;
  excused: Excused | null;
  hasStarted: boolean;
  id: string;
  name: string;
  workId: string | null;
};

/** `until` is the last day it's good. Null: for good. */
type CoveredPerson = {
  doneOn: Date | null;
  groupIds: string[];
  id: string;
  /** False: nobody asked them, so their record is on its own and never fills the count of whoever was asked. */
  isCounted: boolean;
  name: string;
  until: Date | null;
};

export type Coverage = {
  /** Everybody there who's asked for it, or whose record is still good, but whoever is excused. */
  all: number;
  /** Whose record is still good, by the row they have now. */
  covered: CoveredPerson[];
  done: number;
  /**
   * Somebody was asked for it. False too when all there is are classes somebody recorded, which asked nobody: then
   * `all` is whoever has a record.
   */
  isAsked: boolean;
  missing: MissingPerson[];
  /** Whoever is there and has a record of it, good or not anymore. */
  recorded: number;
};

const NOBODY: Coverage = { all: 0, covered: [], done: 0, isAsked: false, missing: [], recorded: 0 };

function findLatest(records: readonly { doneOn: Date }[]): Date | null {
  return records.length > 0
    ? new Date(Math.max(...records.map(({ doneOn }) => Number(doneOn))))
    : null;
}

/** Whoever is in two of the groups a law names has a record for each. One for nobody in particular is for any. */
function hasEach(
  good: readonly { lawGroup: string | null }[],
  owed: readonly (string | null)[],
): boolean {
  return good.length > 0 && owed.every((group) => good.some((record) => isForGroup(record, group)));
}

function isForGroup({ lawGroup }: { lawGroup: string | null }, group: string | null): boolean {
  return group === null || lawGroup === null || lawGroup === group;
}

/** The last of their records for each group they owe, and the first of those to end. Null: for good. */
function findGoodUntil(
  good: readonly { lawGroup: string | null; until: Date | null }[],
  owed: readonly (string | null)[],
): Date | null {
  const ends = (owed.length > 0 ? owed : [null]).flatMap((group) => {
    const theirs = good.filter((record) => isForGroup(record, group)).map(({ until }) => until);
    return theirs.includes(null) ? [] : [Math.max(...theirs.map(Number))];
  });

  return ends.length > 0 ? new Date(Math.min(...ends)) : null;
}

/** Who's there, what was given of these and to whom, what's open of it, and how many of each giving were in a class. */
function readAsked(db: PeopleDb, { ids, today }: { ids: string[]; today: Date }) {
  return Promise.all([
    db.query.teamsPeople.findMany({
      columns: {
        awayFrom: true,
        awayUntil: true,
        id: true,
        lawGroups: true,
        name: true,
        userId: true,
      },
      where: worksBy(today),
      with: { stays: { columns: { id: true }, limit: 1, where: { toDay: { isNull: true } } } },
    }),
    db.query.teamsGroupPeople.findMany({ columns: { groupId: true, personId: true } }),
    db.query.teamsAssignments.findMany({
      columns: { apart: true, forEveryone: true, id: true, lawGroup: true, trainingId: true },
      where: {
        kind: "training",
        newsVersion: { isNull: true },
        stoppedAt: { isNull: true },
        trainingId: { in: [...ids] },
      },
      with: { targets: { columns: { groupId: true, personId: true } } },
    }),
    db.query.teamsWorks.findMany({
      columns: {
        dueOn: true,
        excusedUntil: true,
        excusedWhy: true,
        id: true,
        lawGroup: true,
        personId: true,
        startedOn: true,
        taughtOn: true,
        trainingId: true,
      },
      where: { doneOn: { isNull: true }, kind: "training", trainingId: { in: [...ids] } },
      with: { assignment: { columns: { everyMonths: true, lawGroup: true } } },
    }),
    db.$groups(
      tables.teamsWorks,
      { by: ["assignmentId"] },
      matching.teamsWorks({
        kind: "training",
        taughtOn: { isNotNull: true },
        trainingId: { in: [...ids] },
      }),
    ),
  ]);
}

/**
 * A proof that's still good counts through the month its next round is open. One with no last day of its own is good
 * for as long as the company's own round is, as `giveMissing` counts it, and for good when nobody asks again.
 */
export async function readCoverage(
  db: PeopleDb,
  { today, trainingIds }: { today: Date; trainingIds: readonly string[] },
): Promise<(trainingId: string) => Coverage> {
  const ids = [...trainingIds];

  const [
    [people, inGroups, given, works, taught],
    { company, earliestOf, latestOf, laws, records },
  ] = await Promise.all([readAsked(db, { ids, today }), readRecords(db, ids)]);

  const nowOf = await db.findEarlier(people);

  const isNow = <Row extends { personId: string }>(row: Row): Row => ({
    ...row,
    personId: nowOf.get(row.personId) ?? row.personId,
  });

  const personOf = new Map(people.map((person) => [person.id, person]));

  const placesOf = new Map(
    [...Map.groupBy(inGroups, ({ personId }) => personId)].map(([personId, places]) => [
      personId,
      new Set(places.map(({ groupId }) => groupId)),
    ]),
  );

  const givingsOf = Map.groupBy(given, ({ trainingId }) => trainingId);
  const worksOf = Map.groupBy(works, ({ trainingId }) => trainingId);

  const recordsOf = Map.groupBy(
    records.map((row) => isNow(row)),
    ({ trainingId }) => trainingId,
  );

  const theirEarliest = Map.groupBy(
    earliestOf.map((row) => isNow(row)),
    ({ personId }) => personId,
  );

  const latestIn = Map.groupBy(
    latestOf.map((row) => isNow(row)),
    ({ trainingId }) => trainingId,
  );

  const listGroupIds = (id: string): string[] => [...(placesOf.get(id) ?? [])];

  const arriving = people.filter(({ stays }) => stays.length === 0);

  type Open = (typeof works)[number] | undefined;

  const listGivings = (id: string, trainingId: string) => {
    const all = givingsOf.get(trainingId) ?? [];

    if (all.every(({ forEveryone }) => forEveryone)) {
      return all;
    }

    const places = placesOf.get(id);

    return all.filter(
      ({ forEveryone, targets }) =>
        forEveryone ||
        targets.some(
          ({ groupId, personId }) => personId === id || (groupId !== null && places?.has(groupId)),
        ),
    );
  };

  const taughtIn = new Map(taught.map(({ assignmentId, count: many }) => [assignmentId, many]));

  /** Recording a class of somebody who wasn't asked makes a giving of its own, with only their signature left at most. */
  const isOnlyRecorded = ({ forEveryone, id, targets }: (typeof given)[number]): boolean =>
    !forEveryone &&
    targets.every(({ groupId }) => groupId === null) &&
    (taughtIn.get(id) ?? 0) >= targets.length;

  /** One that's given to nobody is about whoever has a record of it. */
  const isGivenTo = (id: string, trainingId: string): boolean =>
    !givingsOf.has(trainingId) || listGivings(id, trainingId).length > 0;

  const toExcused = (person: (typeof people)[number], open: Open): Excused | null => {
    if (isAwayOn(today, person)) {
      return { isAway: true, until: person.awayUntil, why: null };
    }

    return open?.excusedUntil && open.excusedUntil >= today
      ? { isAway: false, until: open.excusedUntil, why: open.excusedWhy }
      : null;
  };

  const toMissing = (person: (typeof people)[number], open: Open): MissingPerson => ({
    dueOn: open?.dueOn ?? null,
    excused: toExcused(person, open),
    groupIds: listGroupIds(person.id),
    hasStarted: Boolean(open?.startedOn),
    id: person.id,
    name: person.name,
    workId: open?.id ?? null,
  });

  const count = (trainingId: string): Coverage => {
    const open = worksOf.get(trainingId) ?? [];
    const allOf = Map.groupBy(open, ({ personId }) => personId);
    // Somebody in two of the groups a law names may have two open, and the first is what they're asked.
    const openOf = new Map(
      open
        .toSorted((a, b) => Number(b.dueOn ?? Infinity) - Number(a.dueOn ?? Infinity))
        .map((work) => [work.personId, work]),
    );

    const latest = Map.groupBy(latestIn.get(trainingId) ?? [], ({ personId }) => personId);
    const law = laws.get(trainingId);

    const proofs = (recordsOf.get(trainingId) ?? []).map((record) => {
      const { lawGroup, personId } = record;
      const round = openOf.get(personId)?.assignment;

      // With neither a law nor a round of the company's own, only an end somebody wrote on it ends it.
      const until =
        law || round
          ? findUntil(record, {
              company,
              groups: listGivings(personId, trainingId).map((giving) => giving.lawGroup),
              law,
              records: theirEarliest.get(personId) ?? [],
              round,
              said: personOf.get(personId)?.lawGroups ?? [],
            })
          : record.until;

      return { lawGroup, personId, until };
    });

    const reached = [
      ...new Set([
        ...[...open, ...proofs].flatMap(({ personId }) => personOf.get(personId) ?? []),
        // Whoever waits for the plan is asked once they're in, and counts from now.
        ...arriving.filter(({ id }) => listGivings(id, trainingId).length > 0),
      ]),
    ];

    const goodOf = Map.groupBy(
      proofs.filter(({ until }) => until === null || until >= today),
      ({ personId }) => personId,
    );

    const listOwed = (id: string) => [
      ...(allOf.get(id) ?? []).map(({ lawGroup }) => lawGroup),
      ...listGivings(id, trainingId).map(({ apart, lawGroup }) => (apart ? lawGroup : null)),
    ];

    const isCovered = (id: string): boolean => hasEach(goodOf.get(id) ?? [], listOwed(id));

    const isAsked =
      open.some(({ taughtOn }) => taughtOn === null) ||
      (givingsOf.get(trainingId) ?? []).some((giving) => !isOnlyRecorded(giving));

    const covered: CoveredPerson[] = reached
      .filter(({ id }) => isCovered(id))
      .map(({ id, name }) => ({
        doneOn: findLatest(latest.get(id) ?? []),
        groupIds: listGroupIds(id),
        id,
        isCounted: !isAsked || openOf.has(id) || listGivings(id, trainingId).length > 0,
        name,
        until: findGoodUntil(goodOf.get(id) ?? [], listOwed(id)),
      }));

    const coveredIds = new Set(covered.map(({ id }) => id));
    const done = covered.filter(({ isCounted }) => isCounted).length;

    const missing = reached
      // Whoever changed teams isn't asked again, so theirs only ends.
      .filter(({ id }) => !coveredIds.has(id) && (openOf.has(id) || isGivenTo(id, trainingId)))
      .map((person) => toMissing(person, openOf.get(person.id)))
      .toSorted(
        (a, b) => Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity) || byName(a, b),
      );

    const excused = missing.filter((person) => person.excused).length;

    const recorded = new Set(
      proofs.flatMap(({ personId }) => (personOf.has(personId) ? [personId] : [])),
    ).size;

    return { all: done + missing.length - excused, covered, done, isAsked, missing, recorded };
  };

  const counted = new Map(ids.map((id) => [id, count(id)]));
  return (trainingId) => counted.get(trainingId) ?? NOBODY;
}
