import "server-only";
import { type PeopleDb } from "../../access/company-db";
import { isAwayOn } from "../../people/_utils/is-away";

/**
 * Why somebody isn't counted. `isAway`: they're out, from everything, until the day they're back or until somebody
 * says so (null). Otherwise it's this one training, until a day and with why, as somebody said.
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
  /** Everybody it was given to who works there, but whoever is excused. */
  all: number;
  done: number;
  missing: MissingPerson[];
};

const NOBODY: Coverage = { all: 0, done: 0, missing: [] };

/** On whom each training counts today. A proof that's still good counts through the month its next round is open. */
export async function readCoverage(
  db: PeopleDb,
  { today, trainingIds }: { today: Date; trainingIds: readonly string[] },
): Promise<(trainingId: string) => Coverage> {
  const ids = [...trainingIds];

  const [people, works, proofs] = await Promise.all([
    db.teamsPerson.findMany({
      select: { awayFrom: true, awayUntil: true, id: true, name: true },
      where: { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } } },
    }),
    db.teamsWork.findMany({
      select: {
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
      _count: { id: true, validUntil: true },
      _max: { validUntil: true },
      by: ["trainingId", "personId"],
      where: { correctedBy: { none: {} }, trainingId: { in: ids } },
    }),
  ]);

  const personOf = new Map(people.map((person) => [person.id, person]));
  const worksOf = Map.groupBy(works, ({ trainingId }) => trainingId);
  const proofsOf = Map.groupBy(proofs, ({ trainingId }) => trainingId);

  type Open = (typeof works)[number] | undefined;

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
    const given = worksOf.get(trainingId) ?? [];
    const kept = proofsOf.get(trainingId) ?? [];

    const reached = new Set(
      [...given, ...kept].flatMap(({ personId }) => personOf.get(personId) ?? []),
    );

    const covered = new Set(
      kept
        // One with no last day is good for good.
        .filter(
          ({ _count, _max: { validUntil } }) =>
            _count.validUntil < _count.id || (validUntil !== null && validUntil >= today),
        )
        .map(({ personId }) => personId),
    );

    const openOf = new Map(given.map((work) => [work.personId, work]));

    const missing = [...reached]
      .filter(({ id }) => !covered.has(id))
      .map((person) => toMissing(person, openOf.get(person.id)))
      .toSorted(
        (a, b) =>
          Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity) || a.name.localeCompare(b.name),
      );

    const excused = missing.filter((person) => person.excused).length;

    return { all: reached.size - excused, done: reached.size - missing.length, missing };
  };

  const counted = new Map(ids.map((id) => [id, count(id)]));
  return (trainingId) => counted.get(trainingId) ?? NOBODY;
}
