import "server-only";
import { foundRow } from "@zoonk/db";
import { type Reads } from "../access/open-door";
import { findLaw, toPlace } from "../required/law-reader";
import { isTaughtInPerson } from "./_utils/list-needs";

/** Which of these only a person can teach, so nobody is asked to start one. */
export async function findTaughtInPerson(
  client: Reads<"teamsCompanies" | "teamsTrainings">,
  { trainingIds }: { trainingIds: readonly string[] },
): Promise<ReadonlySet<string>> {
  if (trainingIds.length === 0) {
    return new Set();
  }

  const [company, trainings] = await Promise.all([
    client.query.teamsCompanies.findFirst().then(foundRow),
    client.query.teamsTrainings.findMany({
      where: { id: { in: [...trainingIds] } },
      with: { editions: { columns: { id: true } }, situation: { columns: { channels: true } } },
    }),
  ]);

  const inPerson = trainings.filter((training) => {
    const law = findLaw(company, training);

    return isTaughtInPerson({
      card: law?.card ?? null,
      channels: training.situation?.channels ?? null,
      company,
      hasEditions: training.editions.length > 0,
      reader: law?.reader ?? { place: toPlace(company) },
      training,
    });
  });

  return new Set(inPerson.map(({ id }) => id));
}
