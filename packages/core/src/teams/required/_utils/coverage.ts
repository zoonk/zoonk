import { type Filter, foundRow, tables } from "@zoonk/db";
import "server-only";
import { findRoundEnd } from "../../../requirements/clocks";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { isAwayOn } from "../../people/_utils/is-away";
import { type PlacedCompany, findSeason } from "../law-reader";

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
  missing: MissingPerson[];
};

const WHO_IS_THERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
  stays: { toDay: { isNull: true } },
} satisfies Filter<"teamsPeople">;

const NOBODY: Coverage = { all: 0, coveredIds: [], done: 0, missing: [] };

/** One with no last day of its own is good for as long as the company's round is. Null: for good. */
function findUntil(
  doneOn: Date | null,
  {
    company,
    round,
  }: { company: PlacedCompany; round: Parameters<typeof findSeason>[1] | undefined },
): Date | null {
  const months = round?.assignment.everyMonths;

  return doneOn && round && months
    ? findRoundEnd(doneOn, { months, season: findSeason(company, round) })
    : null;
}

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

/**
 * A proof that's still good counts through the month its next round is open. One with no last day of its own is good
 * for as long as the company's own round is, as `giveMissing` counts it, and for good when nobody asks again.
 */
export async function readCoverage(
  db: PeopleDb,
  { today, trainingIds }: { today: Date; trainingIds: readonly string[] },
): Promise<(trainingId: string) => Coverage> {
  const ids = [...trainingIds];

  const where = { correctedBy: false, trainingId: { in: ids } } satisfies Filter<"teamsProofs">;

  const [company, people, inGroups, given, works, dated, undated] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsPeople.findMany({
      columns: { awayFrom: true, awayUntil: true, id: true, name: true, userId: true },
      where: WHO_IS_THERE,
    }),
    db.query.teamsGroupPeople.findMany({ columns: { groupId: true, personId: true } }),
    db.query.teamsAssignments.findMany({
      columns: { apart: true, forEveryone: true, lawGroup: true, trainingId: true },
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
        trainingId: true,
      },
      where: { doneOn: { isNull: true }, kind: "training", trainingId: { in: [...ids] } },
      with: {
        assignment: { columns: { everyMonths: true, lawGroup: true } },
        training: { columns: { cardId: true, lawPlace: true, lawSchedule: true } },
      },
    }),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "validUntil" },
      matching.teamsProofs({ ...where, validUntil: { isNotNull: true } }),
    ),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "doneOn" },
      matching.teamsProofs({ ...where, validUntil: { isNull: true } }),
    ),
  ]);

  const nowOf = await db.findEarlier(people);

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

  const listGivings = (id: string, trainingId: string) => {
    const places = new Set(placesOf.get(id)?.map(({ groupId }) => groupId));

    return (givingsOf.get(trainingId) ?? []).filter(
      ({ forEveryone, targets }) =>
        forEveryone ||
        targets.some(
          ({ groupId, personId }) => personId === id || (groupId !== null && places.has(groupId)),
        ),
    );
  };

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

    const proofs = [
      ...(datedOf.get(trainingId) ?? []).map(({ lawGroup, max: until, personId }) => ({
        lawGroup,
        personId,
        until,
      })),
      ...(undatedOf.get(trainingId) ?? []).map(({ lawGroup, max: doneOn, personId }) => ({
        lawGroup,
        personId,
        until: findUntil(doneOn, { company, round: openOf.get(personId) }),
      })),
    ];

    const reached = [
      ...new Set([...open, ...proofs].flatMap(({ personId }) => personOf.get(personId) ?? [])),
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
    const done = coveredIds.length;

    const missing = reached
      // Whoever changed teams isn't asked again, so theirs only ends.
      .filter(({ id }) => !covered.has(id) && (openOf.has(id) || isGivenTo(id, trainingId)))
      .map((person) => toMissing(person, openOf.get(person.id)))
      .toSorted(
        (a, b) =>
          Number(a.dueOn ?? Infinity) - Number(b.dueOn ?? Infinity) || a.name.localeCompare(b.name),
      );

    const excused = missing.filter((person) => person.excused).length;

    return { all: done + missing.length - excused, coveredIds, done, missing };
  };

  const counted = new Map(ids.map((id) => [id, count(id)]));
  return (trainingId) => counted.get(trainingId) ?? NOBODY;
}
