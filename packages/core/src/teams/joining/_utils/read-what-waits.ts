import "server-only";
import { type TeamsPerson, prisma } from "@zoonk/db";
import { PRACTICE_MINUTES } from "../../../practice/practice-minutes";
import { type SystemDb } from "../../access/system-db";
import { countMinutes } from "../../lessons/given";
import { getEditions } from "../../trainings/get-edition";
import { findWhatWaits } from "../../work/give-missing";

const MOST_SHOWN = 3;

export type Waiting = {
  id: string;
  /** A law asks for it. */
  isRequired: boolean;
  kind: "situation" | "training";
  minutes: number | null;
  title: string;
};

/**
 * The first courses and practices somebody finds once they come in. Whoever holds the link reads them, so what a
 * colleague typed isn't here: "Coffee with Ruth" names somebody.
 */
export async function readWhatWaits(
  db: SystemDb,
  person: Pick<TeamsPerson, "id" | "language" | "organizationId">,
): Promise<Waiting[]> {
  const { id: personId, language, organizationId } = person;
  const waiting = await findWhatWaits(prisma, { now: new Date(), organizationId, personId });

  const idsOf = (key: "situationId" | "trainingId") => [
    ...new Set(waiting.flatMap((work) => work[key] ?? [])),
  ];

  const [trainings, situations, editions] = await Promise.all([
    db.teamsTraining.findMany({ where: { id: { in: idsOf("trainingId") } } }),
    db.teamsSituation.findMany({ where: { id: { in: idsOf("situationId") } } }),
    getEditions({
      asked: idsOf("trainingId").map((trainingId) => ({ language, trainingId })),
      organizationId,
    }),
  ]);

  const editionOf = new Map(idsOf("trainingId").map((id, index) => [id, editions[index]]));

  return waiting
    .flatMap(({ kind, situationId, trainingId }): Waiting[] => {
      const training = kind === "training" && trainings.find(({ id }) => id === trainingId);
      const situation = kind === "situation" && situations.find(({ id }) => id === situationId);

      if (training) {
        const edition = editionOf.get(training.id);
        const minutes = countMinutes(edition?.lessons ?? []) || null;

        return [
          {
            id: training.id,
            isRequired: training.cardId !== null,
            kind: "training",
            minutes,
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
    })
    .slice(0, MOST_SHOWN);
}
