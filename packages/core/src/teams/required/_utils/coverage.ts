import "server-only";
import { addMonths } from "@zoonk/utils/calendar-day";
import { type PeopleDb } from "../../access/company-db";
import { findEarlierRows } from "../../people/_utils/earlier-rows";
import { isAwayOn } from "../../people/_utils/is-away";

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
  done: number;
  missing: MissingPerson[];
};

const NOBODY: Coverage = { all: 0, done: 0, missing: [] };

/**
 * A proof that's still good counts through the month its next round is open. One with no last day of its own is good
 * for as long as the company's own round is, as `giveMissing` counts it, and for good when nobody asks again.
 */
export async function readCoverage(
  db: PeopleDb,
  { today, trainingIds }: { today: Date; trainingIds: readonly string[] },
): Promise<(trainingId: string) => Coverage> {
  const ids = [...trainingIds];

  const where = { correctedBy: { none: {} }, trainingId: { in: ids } };

  const [people, inGroups, given, works, dated, undated] = await Promise.all([
    db.teamsPerson.findMany({
      select: { awayFrom: true, awayUntil: true, id: true, name: true, userId: true },
      where: { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } } },
    }),
    db.teamsGroupPerson.findMany({ select: { groupId: true, personId: true } }),
    db.teamsAssignment.findMany({
      select: {
        forEveryone: true,
        targets: { select: { groupId: true, personId: true } },
        trainingId: true,
      },
      where: { kind: "training", newsVersion: null, stoppedAt: null, trainingId: { in: ids } },
    }),
    db.teamsWork.findMany({
      select: {
        assignment: { select: { everyMonths: true } },
        dueOn: true,
        excusedUntil: true,
        excusedWhy: true,
        id: true,
        personId: true,
        startedOn: true,
        trainingId: true,
      },
      // What's done left a proof, and a company has a round of each for every year.
      where: { doneOn: null, kind: "training", trainingId: { in: ids } },
    }),
    db.teamsProof.groupBy({
      _max: { validUntil: true },
      by: ["trainingId", "personId"],
      where: { ...where, validUntil: { not: null } },
    }),
    db.teamsProof.groupBy({
      _max: { doneOn: true },
      by: ["trainingId", "personId"],
      where: { ...where, validUntil: null },
    }),
  ]);

  const nowOf = await findEarlierRows(db, people);

  const isNow = <Row extends { personId: string }>(row: Row): Row => ({
    ...row,
    personId: nowOf.get(row.personId) ?? row.personId,
  });

  const personOf = new Map(people.map((person) => [person.id, person]));
  const placesOf = Map.groupBy(inGroups, ({ personId }) => personId);
  const givingsOf = Map.groupBy(given, ({ trainingId }) => trainingId);
  const worksOf = Map.groupBy(works, ({ trainingId }) => trainingId);

  const datedOf = Map.groupBy(
    dated.map((row) => isNow(row)),
    ({ trainingId }) => trainingId,
  );

  const undatedOf = Map.groupBy(
    undated.map((row) => isNow(row)),
    ({ trainingId }) => trainingId,
  );

  type Open = (typeof works)[number] | undefined;

  /** One that's given to nobody is about whoever has a record of it. */
  const isGivenTo = (id: string, trainingId: string): boolean => {
    const givings = givingsOf.get(trainingId);
    const places = new Set(placesOf.get(id)?.map(({ groupId }) => groupId));

    return (
      !givings ||
      givings.some(
        ({ forEveryone, targets }) =>
          forEveryone ||
          targets.some(
            ({ groupId, personId }) => personId === id || (groupId !== null && places.has(groupId)),
          ),
      )
    );
  };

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
    const openOf = new Map(open.map((work) => [work.personId, work]));

    const proofs = [
      ...(datedOf.get(trainingId) ?? []).map(({ _max, personId }) => ({
        personId,
        until: _max.validUntil,
      })),
      ...(undatedOf.get(trainingId) ?? []).map(({ _max: { doneOn }, personId }) => {
        const every = openOf.get(personId)?.assignment.everyMonths;
        return { personId, until: doneOn && every ? addMonths(doneOn, every) : null };
      }),
    ];

    const reached = [
      ...new Set([...open, ...proofs].flatMap(({ personId }) => personOf.get(personId) ?? [])),
    ];

    const covered = new Set(
      proofs
        .filter(({ until }) => until === null || until >= today)
        .map(({ personId }) => personId),
    );

    const done = reached.filter(({ id }) => covered.has(id)).length;

    const missing = reached
      // Whoever changed teams isn't asked again, so theirs only ends.
      .filter(({ id }) => !covered.has(id) && (openOf.has(id) || isGivenTo(id, trainingId)))
      .map((person) => toMissing(person, openOf.get(person.id)))
      .toSorted(
        (a, b) =>
          Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity) || a.name.localeCompare(b.name),
      );

    const excused = missing.filter((person) => person.excused).length;

    return { all: done + missing.length - excused, done, missing };
  };

  const counted = new Map(ids.map((id) => [id, count(id)]));
  return (trainingId) => counted.get(trainingId) ?? NOBODY;
}
