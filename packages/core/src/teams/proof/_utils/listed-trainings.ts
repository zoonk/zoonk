import "server-only";
import { type TransactionClient, asc, foundRow } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { type PeopleDb } from "../../access/company-db";
import { type Ticked, saySaidGroups } from "../../required/_utils/said-groups";
import { findLaw, toPlace } from "../../required/law-reader";
import { lockPeople } from "../../work/_utils/lock-people";

/** Where the company is, and what's on its list. */
export async function readListed(db: PeopleDb) {
  const [company, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({
      columns: { cardId: true, id: true, lawPlace: true, lawSchedule: true, title: true },
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { state: { ne: "retired" } },
    }),
  ]);

  return { company, language: company.languages[0], place: toPlace(company), trainings };
}

/** Of whoever is added to a law that asks about them. */
export async function sayWhoTheyAre(
  { db, tx }: { db: PeopleDb; tx: TransactionClient },
  {
    adding,
    organizationId,
    ticked,
  }: {
    adding: readonly { personId: string; trainingId: string | null }[];
    organizationId: string;
    ticked: Ticked;
  },
): Promise<void> {
  if (ticked.length === 0) {
    return;
  }

  const personIds = [...new Set(adding.map(({ personId }) => personId))].toSorted();
  const { company, trainings } = await readListed(db);
  await lockPeople(tx, { organizationId, personIds });

  await inTurn(trainings, async (training) => {
    const theirs = adding.filter(({ trainingId }) => trainingId === training.id);

    if (theirs.length > 0) {
      await saySaidGroups(db, {
        law: findLaw(company, training),
        personIds: [...new Set(theirs.map(({ personId }) => personId))],
        ticked,
      });
    }
  });
}
