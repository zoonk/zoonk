import "server-only";
import { type TeamsPerson, type TransactionClient } from "@zoonk/db";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { type SystemDb } from "../../access/system-db";
import { readPictures } from "../../pictures/read-pictures";
import { getEditions } from "../../trainings/get-edition";
import { findTaughtInPerson } from "../../work/find-taught-in-person";
import { findWhatWaits } from "../../work/give-missing";

export type Waiting = {
  id: string;
  isRequired: boolean;
  kind: "situation" | "training";
  picture: LessonIcon | null;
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

  const pictureOf = await readPictures([...trainings, ...situations]);
  const editionOf = new Map(idsOf("trainingId").map((id, index) => [id, editions[index]]));

  return waiting.flatMap(({ kind, situationId, trainingId }): Waiting[] => {
    const training = kind === "training" && trainings.find(({ id }) => id === trainingId);
    const situation = kind === "situation" && situations.find(({ id }) => id === situationId);

    // One of ours that's still being written is theirs once it's there.
    if (training && editionOf.get(training.id)?.isReady === false) {
      return [];
    }

    if (training) {
      return [
        {
          id: training.id,
          isRequired: training.cardId !== null,
          kind: "training",
          picture: pictureOf(training),
          title: editionOf.get(training.id)?.title ?? training.title,
        },
      ];
    }

    return situation
      ? [
          {
            id: situation.id,
            isRequired: false,
            kind: "situation",
            picture: pictureOf(situation),
            title: situation.title,
          },
        ]
      : [];
  });
}
