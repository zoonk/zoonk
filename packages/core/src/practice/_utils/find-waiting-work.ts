import { type OwnDb } from "../../teams/access/own-db";

export async function findWaitingWork(db: OwnDb, situationId: string): Promise<string | null> {
  const [works, trainings] = await Promise.all([
    db.teamsWork.findMany({
      orderBy: [{ dueOn: "asc" }, { id: "asc" }],
      where: { doneOn: null, practicedOn: null },
    }),
    db.teamsTraining.findMany({ where: { situationId } }),
  ]);

  const courses = new Set(trainings.map(({ id }) => id));

  const work = works.find(
    (given) =>
      given.situationId === situationId || (given.trainingId && courses.has(given.trainingId)),
  );

  return work?.id ?? null;
}
