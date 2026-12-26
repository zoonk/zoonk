import { type Filter, tables } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { listTickers } from "../../required/_utils/duties";
import { readCompanyPart } from "../../required/company-part";
import { REQUIRED_TRAININGS } from "../../required/list-required";
import { LOOSE_RECORDS } from "../loose-records";
import { type Shown } from "./read-file";

/**
 * With none picked, whatever the company asks everybody it's about to take, by law or not, and a law's course it
 * took off its list, whose records stay. With no record of any of those, whatever has one: a file is never empty
 * while there are records.
 */
export async function pickTrainings(
  db: PeopleDb,
  { looseTitle, trainingIds }: Shown,
): Promise<{ hasLoose: boolean; where: Filter<"teamsTrainings"> }> {
  if (looseTitle) {
    return { hasLoose: true, where: { id: { in: [] } } };
  }

  if (trainingIds.length > 0) {
    return { hasLoose: false, where: { id: { in: [...trainingIds] } } };
  }

  const [required, laws, recorded, loose] = await Promise.all([
    db.query.teamsTrainings.findMany({
      columns: { cardId: true, companyFacts: true, id: true },
      where: REQUIRED_TRAININGS,
      with: { assignments: { columns: { id: true }, limit: 1 } },
    }),
    db.query.teamsTrainings.findMany({
      columns: { id: true },
      where: { cardId: { isNotNull: true }, state: "retired" },
    }),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId"] },
      matching.teamsProofs({ correctedBy: false, trainingId: { isNotNull: true } }),
    ),
    db.$count(tables.teamsProofs, matching.teamsProofs(LOOSE_RECORDS)),
  ]);

  const withRecords = new Set(recorded.flatMap(({ trainingId }) => trainingId ?? []));

  // A law that's only on the company's list says nothing of the company: it was never given and nothing was recorded.
  const isBare = ({ assignments, cardId, companyFacts, id }: (typeof required)[number]) =>
    cardId !== null &&
    assignments.length === 0 &&
    !withRecords.has(id) &&
    listTickers(readCompanyPart({ companyFacts })).length === 0;

  const usual = [
    ...required.filter((training) => !isBare(training)).map(({ id }) => id),
    ...laws.flatMap(({ id }) => (withRecords.has(id) ? [id] : [])),
  ];

  const isEmpty = loose === 0 && !usual.some((id) => withRecords.has(id));

  return {
    hasLoose: loose > 0,
    where: { id: { in: isEmpty ? [...new Set([...usual, ...withRecords])] : usual } },
  };
}
