import { desc } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { notThere } from "../../access/teams-answer";
import { EDITIONS_IN_ORDER } from "../../trainings/in-order";

export async function findTraining(client: PeopleDb, trainingId: string) {
  const training = await client.query.teamsTrainings.findFirst({
    where: { id: trainingId },
    with: {
      editions: { ...EDITIONS_IN_ORDER, where: { readyAt: { isNotNull: true } } },
      keeper: { columns: { id: true, name: true } },
    },
  });

  return training ?? notThere();
}

/** The last time everybody was told what changed in a course. */
export function findNews(client: PeopleDb, trainingId: string) {
  return client.query.teamsAssignments
    .findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { kind: "news", stoppedAt: { isNull: true }, trainingId },
    })
    .then((row) => row ?? null);
}
