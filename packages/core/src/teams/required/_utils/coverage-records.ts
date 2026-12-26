import { type Filter, type TeamsAssignment, foundRow, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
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
  isFirst: boolean;
  lawGroup: string | null;
  personId: string;
  trainingId: string | null;
  until: Date | null;
};

/** The last of each person's for each training. One we dated by a law comes with the day it was done alone. */
export async function readRecords(db: PeopleDb, ids: readonly string[]) {
  const [company, laws] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({
      columns: { cardId: true, id: true, lawPlace: true, lawSchedule: true },
      where: { cardId: { isNotNull: true }, id: { in: [...ids] } },
    }),
  ]);

  const where = {
    correctedBy: false,
    trainingId: { in: [...ids] },
  } satisfies Filter<"teamsProofs">;

  const byDay = {
    OR: [
      { validUntil: { isNull: true } },
      { isEndGiven: false, trainingId: { in: laws.map(({ id }) => id) } },
    ],
  } satisfies Filter<"teamsProofs">;

  const [dated, done] = await Promise.all([
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "validUntil" },
      matching.teamsProofs({ ...where, NOT: byDay }),
    ),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "doneOn" },
      matching.teamsProofs({ ...where, ...byDay }),
    ),
  ]);

  const records: CoverageRecord[] = [
    ...dated.map(({ lawGroup, max: until, personId, trainingId }) => ({
      doneOn: null,
      isFirst: false,
      lawGroup,
      personId,
      trainingId,
      until,
    })),
    ...done.map(({ count, max: doneOn, ...record }) => ({
      ...record,
      doneOn,
      isFirst: count === 1,
      until: null,
    })),
  ];

  return { company, laws: new Map(laws.map((law) => [law.id, law])), records };
}

/**
 * The sooner of what its law says today of whoever they are there, and the company's own round. Null: for good.
 * `groups` are the ones they were given it as, for a record that's for nobody in particular.
 */
export function findUntil(
  { doneOn, isFirst, lawGroup, until }: CoverageRecord,
  {
    company,
    groups,
    law,
    round,
  }: {
    company: PlacedCompany;
    groups: readonly (string | null)[];
    law: TrackedLaw | undefined;
    /** Of what they have open. */
    round: Pick<TeamsAssignment, "everyMonths" | "lawGroup"> | undefined;
  },
): Date | null {
  if (!doneOn) {
    return until;
  }

  const lawOf = (group: string | null) =>
    law ? readLawRound(company, { lawGroup: group, training: law }) : null;

  const theirs = lawGroup === null && groups.length > 0 ? groups : [lawGroup];

  const ends = [
    round && findOwnEnd({ everyMonths: round.everyMonths, law: lawOf(round.lawGroup) }, doneOn),
    ...theirs.map((group) => {
      const read = lawOf(group);
      return read && findLawEnd(read, { doneOn, isFirst });
    }),
  ].flatMap((end) => end ?? []);

  return ends.length > 0 ? earliest(...ends) : null;
}
