import "server-only";
import { type TeamsPerson, type TransactionClient } from "@zoonk/db";
import { PRACTICE_MINUTES } from "../../../practice/practice-minutes";
import { type SystemDb } from "../../access/system-db";
import { countMinutes } from "../../lessons/given";
import { getEditions } from "../../trainings/get-edition";
import { findTaughtInPerson } from "../../work/find-taught-in-person";
import { findWhatWaits } from "../../work/give-missing";

export type Waiting = {
  id: string;
  isRequired: boolean;
  kind: "situation" | "training";
  minutes: number | null;
  title: string;
};

/**
 * Whoever holds the link reads them, so what a colleague typed isn't here: "Coffee with Ruth" names somebody.
 */
export async function readWhatWaits(
  { client, tx }: { client: SystemDb; tx: TransactionClient },
  person: Pick<TeamsPerson, "id" | "language" | "organizationId">,
): Promise<Waiting[]> {
  const { id: personId, language, organizationId } = person;

  const everything = await findWhatWaits(tx, {
    now: new Date(),
    organizationId,
    personIds: [personId],
  });

  const inPerson = await findTaughtInPerson(client, {
    trainingIds: everything.flatMap(({ trainingId }) => trainingId ?? []),
    tx,
  });

  // A class waits for whoever teaches it.
  const waiting = everything.filter(({ trainingId }) => !trainingId || !inPerson.has(trainingId));

  const idsOf = (key: "situationId" | "trainingId") => [
    ...new Set(waiting.flatMap((work) => work[key] ?? [])),
  ];

  const [trainings, situations, editions] = await Promise.all([
    client.query.teamsTrainings.findMany({ where: { id: { in: idsOf("trainingId") } } }),
    client.query.teamsSituations.findMany({ where: { id: { in: idsOf("situationId") } } }),
    getEditions(
      {
        asked: idsOf("trainingId").map((trainingId) => ({ language, trainingId })),
        organizationId,
      },
      tx,
    ),
  ]);

  const editionOf = new Map(idsOf("trainingId").map((id, index) => [id, editions[index]]));

  return waiting.flatMap(({ kind, situationId, trainingId }): Waiting[] => {
    const training = kind === "training" && trainings.find(({ id }) => id === trainingId);
    const situation = kind === "situation" && situations.find(({ id }) => id === situationId);

    if (training) {
      const edition = editionOf.get(training.id);

      const minutes =
        countMinutes(edition?.lessons ?? []) + (training.situationId ? PRACTICE_MINUTES : 0);

      return [
        {
          id: training.id,
          isRequired: training.cardId !== null,
          kind: "training",
          minutes: minutes || null,
          title: edition?.title ?? training.title,
        },
      ];
    }

    return situation
      ? [
          {
            id: situation.id,
            isRequired: false,
            kind: "situation",
            minutes: PRACTICE_MINUTES,
            title: situation.title,
          },
        ]
      : [];
  });
}
