import { type Filter, foundRow, tables } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { findLawHeld, toLawRead } from "../law-reader";
import { withGoodUntil } from "./good-until";

type CoverageRecord = {
  /** Null beside an end, which is all that counts then. */
  doneOn: Date | null;
  lawGroup: string | null;
  personId: string;
  trainingId: string | null;
  until: Date | null;
};

/** Whose end came from a law read another way than the company reads it today, so it's worked out again. */
async function listReadAnotherWay(
  db: PeopleDb,
  ids: readonly string[],
): Promise<Filter<"teamsProofs">[]> {
  const [company, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({
      where: { cardId: { isNotNull: true }, id: { in: [...ids] } },
    }),
  ]);

  return trainings.flatMap((training) => {
    const law = findLawHeld(company, training);

    return law
      ? [
          {
            isEndGiven: false,
            lawRead: { isNotNull: true, ne: toLawRead(law.reader) },
            trainingId: training.id,
            validUntil: { isNotNull: true },
          },
        ]
      : [];
  });
}

/** The last of each person's for each training, and every one whose end is worked out again. */
export async function readRecords(db: PeopleDb, ids: readonly string[]): Promise<CoverageRecord[]> {
  const where = {
    correctedBy: false,
    trainingId: { in: [...ids] },
  } satisfies Filter<"teamsProofs">;

  const another = await listReadAnotherWay(db, ids);

  const [dated, undated, again] = await Promise.all([
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "validUntil" },
      matching.teamsProofs({
        ...where,
        validUntil: { isNotNull: true },
        ...(another.length > 0 && { NOT: { OR: another } }),
      }),
    ),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId", "personId", "lawGroup"], max: "doneOn" },
      matching.teamsProofs({ ...where, validUntil: { isNull: true } }),
    ),
    another.length > 0
      ? db.query.teamsProofs.findMany({ where: { OR: another, correctedBy: false } })
      : [],
  ]);

  const workedOut = await withGoodUntil(db, again);

  return [
    ...dated.map(({ max: until, ...record }) => ({ ...record, doneOn: null, until })),
    ...undated.map(({ max: doneOn, ...record }) => ({ ...record, doneOn, until: null })),
    ...workedOut.map(({ validUntil: until, ...record }) => ({ ...record, until })),
  ];
}
