import "server-only";
import { desc } from "@zoonk/db";
import { type z } from "zod";
import { type OwnDb } from "../../access/own-db";
import { type DrawnPerson, readDrawnPerson } from "../../pictures/drawn-person";
import { readPictures } from "../../pictures/read-pictures";
import { type thingSchema } from "../../pictures/thing-contract";

const FINISHED = 4;

/** What they finished last, each once however often they took it. */
export async function readFinished(
  database: OwnDb,
  open: readonly { situationId: string | null; trainingId: string | null }[],
): Promise<z.output<typeof thingSchema>[]> {
  const works = await database.query.teamsWorks.findMany({
    orderBy: (row) => [desc(row.doneOn), desc(row.id)],
    where: { doneOn: { isNotNull: true }, kind: { in: ["situation", "training"] } },
  });

  const isOpen = new Set(open.flatMap(({ situationId, trainingId }) => [situationId, trainingId]));

  const about = [...new Set(works.map((work) => work.trainingId ?? work.situationId))]
    .filter((id) => id !== null && !isOpen.has(id))
    .slice(0, FINISHED);

  const last = about.flatMap(
    (id) => works.find(({ situationId, trainingId }) => (trainingId ?? situationId) === id) ?? [],
  );

  const [trainings, situations] = await Promise.all([
    database.query.teamsTrainings.findMany({
      where: { id: { in: last.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
    database.query.teamsSituations.findMany({
      where: { id: { in: last.flatMap(({ situationId }) => situationId ?? []) } },
    }),
  ]);

  const pictureOf = await readPictures([...trainings, ...situations]);

  return last.flatMap(({ id, situationId, trainingId }) => {
    const training = trainings.find((one) => one.id === trainingId);
    const situation = situations.find((one) => one.id === situationId);
    const title = training?.title ?? situation?.title;

    return title
      ? [
          {
            id,
            kind: training ? ("training" as const) : ("situation" as const),
            picture: pictureOf(training, situation),
            title,
            who: readDrawnPerson(situation),
          },
        ]
      : [];
  });
}

export async function findPracticePeople(
  database: OwnDb,
  situationIds: readonly string[],
): Promise<ReadonlyMap<string, DrawnPerson | null>> {
  const situations = await database.query.teamsSituations.findMany({
    where: { id: { in: [...situationIds] } },
  });

  return new Map(situations.map((one) => [one.id, readDrawnPerson(one)]));
}
