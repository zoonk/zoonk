import "server-only";
import { type PeopleDb } from "../../access/company-db";

type MissingPerson = {
  dueOn: Date | null;
  /** On leave, until when and why, as somebody said. They aren't counted until then. */
  excused: { until: Date; why: string | null } | null;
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

type Row = { dueOn: Date | null; id: string; personId: string; startedOn: Date | null };

/** On whom each training counts today. A proof that's still good counts through the month its next round is open. */
export async function readCoverage(
  db: PeopleDb,
  { today, trainingIds }: { today: Date; trainingIds: readonly string[] },
): Promise<(trainingId: string) => Coverage> {
  const ids = [...trainingIds];

  const [people, works, proofs] = await Promise.all([
    db.teamsPerson.findMany({
      select: { id: true, name: true },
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

  const names = new Map(people.map(({ id, name }) => [id, name]));
  const worksOf = Map.groupBy(works, ({ trainingId }) => trainingId);
  const proofsOf = Map.groupBy(proofs, ({ trainingId }) => trainingId);

  const isExcused = (work: (typeof works)[number]) =>
    work.excusedUntil !== null && work.excusedUntil >= today;

  const toMissing = (personId: string, open: (Row & (typeof works)[number]) | undefined) => ({
    dueOn: open?.dueOn ?? null,
    excused:
      open?.excusedUntil && isExcused(open)
        ? { until: open.excusedUntil, why: open.excusedWhy }
        : null,
    hasStarted: Boolean(open?.startedOn),
    id: personId,
    name: names.get(personId) ?? "",
    workId: open?.id ?? null,
  });

  const count = (trainingId: string): Coverage => {
    const given = worksOf.get(trainingId) ?? [];
    const kept = proofsOf.get(trainingId) ?? [];

    const reached = new Set(
      [...given, ...kept].flatMap(({ personId }) => (names.has(personId) ? [personId] : [])),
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
      .filter((id) => !covered.has(id))
      .map((id) => toMissing(id, openOf.get(id)))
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
