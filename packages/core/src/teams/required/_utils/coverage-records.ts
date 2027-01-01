import { type Filter, type TeamsAssignment, foundRow, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { isFirstClass } from "../../work/_utils/first-class";
import {
  type PlacedCompany,
  type TrackedLaw,
  findLawEnd,
  findOwnEnd,
  readLawRound,
} from "../law-reader";

type CoverageRecord = {
  /** Null beside an end somebody read off a paper, or of a course no law asks for. */
  doneOn: Date | null;
  lawGroup: string | null;
  personId: string;
  trainingId: string | null;
  until: Date | null;
};

/** The last of each person's for each training. One we dated by a law comes with the day it was done alone. */
export async function readRecords(
  db: PeopleDb,
  { ids, rows }: { ids: readonly string[]; rows?: readonly string[] },
) {
  const [company, laws] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({
      columns: { cardId: true, id: true, lawPlace: true, lawSchedule: true },
      where: { cardId: { isNotNull: true }, id: { in: [...ids] } },
    }),
  ]);

  const lawIds = laws.map(({ id }) => id);

  const where = {
    correctedBy: false,
    trainingId: { in: [...ids] },
    ...(rows && { personId: { in: [...rows] } }),
  } satisfies Filter<"teamsProofs">;

  const byDay = {
    OR: [{ validUntil: { isNull: true } }, { isEndGiven: false, trainingId: { in: lawIds } }],
  } satisfies Filter<"teamsProofs">;

  const [dated, first] = await Promise.all([
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "validUntil" },
      matching.teamsProofs({ ...where, NOT: byDay }),
    ),
    // The earliest of each says as much as all of them of whether one came before.
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "doneOn", min: ["doneOn"] },
      matching.teamsProofs(where),
    ),
  ]);

  // With no end written on any of them, the last of each is among the ones just read.
  const done =
    dated.length > 0
      ? await db.$groups(
          tables.teamsProofs,
          { by: ["trainingId", "personId", "lawGroup"], max: "doneOn" },
          matching.teamsProofs({ ...where, ...byDay }),
        )
      : first;

  const records: CoverageRecord[] = [
    ...dated.map(({ lawGroup, max: until, personId, trainingId }) => ({
      doneOn: null,
      lawGroup,
      personId,
      trainingId,
      until,
    })),
    ...done.map(({ lawGroup, max: doneOn, personId, trainingId }) => ({
      doneOn,
      lawGroup,
      personId,
      trainingId,
      until: null,
    })),
  ];

  const latestOf = first.flatMap(({ max: doneOn, personId, trainingId }) =>
    doneOn ? [{ doneOn, personId, trainingId }] : [],
  );

  const ofLaws = new Set<string | null>(lawIds);

  // Only a law asks whether one came before.
  const earliestOf = first.flatMap(({ lawGroup, min: { doneOn }, personId, trainingId }) =>
    doneOn && ofLaws.has(trainingId) ? [{ doneOn, lawGroup, personId, trainingId }] : [],
  );

  return {
    company,
    earliestOf,
    latestOf,
    laws: new Map(laws.map((law) => [law.id, law])),
    records,
  };
}

/**
 * The sooner of what its law says today of whoever they are there, and the company's own round. Null: for good.
 * `groups` are the ones they were given it as, for a record that's for nobody in particular.
 */
export function findUntil(
  { doneOn, lawGroup, trainingId, until }: CoverageRecord,
  {
    company,
    groups,
    law,
    records,
    round,
    said,
  }: {
    company: PlacedCompany;
    groups: readonly (string | null)[];
    law: TrackedLaw | undefined;
    /** The earliest of theirs, for each group. */
    records: Parameters<typeof isFirstClass>[1];
    /** Of what they have open. */
    round: Pick<TeamsAssignment, "everyMonths" | "lawGroup"> | undefined;
    /** What the company said of them that a law asks about. */
    said: readonly string[];
  },
): Date | null {
  if (!doneOn) {
    return until;
  }

  const lawOf = (group: string | null) =>
    law ? readLawRound(company, { lawGroup: group, said, training: law }) : null;

  const theirs = lawGroup === null && groups.length > 0 ? groups : [lawGroup];

  const ends = [
    round && findOwnEnd({ everyMonths: round.everyMonths, law: lawOf(round.lawGroup) }, doneOn),
    ...theirs.map((group) => {
      const read = lawOf(group);

      return (
        read &&
        findLawEnd(read, {
          doneOn,
          isFirst: isFirstClass({ doneOn, lawGroup: group, trainingId }, records),
        })
      );
    }),
  ].flatMap((end) => end ?? []);

  return ends.length > 0 ? earliest(...ends) : null;
}
