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
  dueOn: Date | null;
  excused: Excused | null;
  hasStarted: boolean;
  id: string;
  name: string;
  workId: string | null;
};

export type Coverage = {
  /** Everybody there who's asked for it, or whose record is still good, but whoever is excused. */
  all: number;
  /** Whose record is still good, by the row they have now. */
  coveredIds: string[];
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

const NOBODY: Coverage = {
  all: 0,
  coveredIds: [],
  done: 0,
  isAsked: false,
  missing: [],
  recorded: 0,
};

/** Whoever is in two of the groups a law names has a record for each. One for nobody in particular is for any. */
function hasEach(
  good: readonly { lawGroup: string | null }[],
  owed: readonly (string | null)[],
): boolean {
  return (
    good.length > 0 &&
    owed.every(
      (group) =>
        group === null || good.some(({ lawGroup }) => lawGroup === null || lawGroup === group),
    )
  );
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

  const [[people, inGroups, given, works, taught], { company, earliestOf, laws, records }] =
    await Promise.all([readAsked(db, { ids, today }), readRecords(db, ids)]);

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

  const arriving = people.filter(({ stays }) => stays.length === 0);

  type Open = (typeof works)[number] | undefined;

  const listGivings = (id: string, trainingId: string) => {
    const places = placesOf.get(id);

    return (givingsOf.get(trainingId) ?? []).filter(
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

    const proofs = (recordsOf.get(trainingId) ?? []).map((record) => ({
      lawGroup: record.lawGroup,
      personId: record.personId,
      until: findUntil(record, {
        company,
        groups: listGivings(record.personId, trainingId).map(({ lawGroup }) => lawGroup),
        law: laws.get(trainingId),
        records: theirEarliest.get(record.personId) ?? [],
        round: openOf.get(record.personId)?.assignment,
        said: personOf.get(record.personId)?.lawGroups ?? [],
      }),
    }));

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

    const isCovered = (id: string): boolean => {
      const good = goodOf.get(id) ?? [];

      const owed = [
        ...(allOf.get(id) ?? []).map(({ lawGroup }) => lawGroup),
        ...listGivings(id, trainingId).map(({ apart, lawGroup }) => (apart ? lawGroup : null)),
      ];

      return hasEach(good, owed);
    };

    const coveredIds = reached.filter(({ id }) => isCovered(id)).map(({ id }) => id);
    const covered = new Set(coveredIds);

    const isAsked =
      open.some(({ taughtOn }) => taughtOn === null) ||
      (givingsOf.get(trainingId) ?? []).some((giving) => !isOnlyRecorded(giving));

    // A record of somebody nobody asked is on its own, and never fills the count of whoever was.
    const done = coveredIds.filter(
      (id) => !isAsked || openOf.has(id) || listGivings(id, trainingId).length > 0,
    ).length;

    const missing = reached
      // Whoever changed teams isn't asked again, so theirs only ends.
      .filter(({ id }) => !covered.has(id) && (openOf.has(id) || isGivenTo(id, trainingId)))
      .map((person) => toMissing(person, openOf.get(person.id)))
      .toSorted(
        (a, b) => Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity) || byName(a, b),
      );

    const excused = missing.filter((person) => person.excused).length;

    const recorded = new Set(
      proofs.flatMap(({ personId }) => (personOf.has(personId) ? [personId] : [])),
    ).size;

    return { all: done + missing.length - excused, coveredIds, done, isAsked, missing, recorded };
  };

  const counted = new Map(ids.map((id) => [id, count(id)]));
  return (trainingId) => counted.get(trainingId) ?? NOBODY;
}
