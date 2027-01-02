import { asc } from "@zoonk/db";
import { type OwnDb } from "../../teams/access/own-db";

export async function findWaitingWork(db: OwnDb, situationId: string): Promise<string | null> {
  const [works, trainings] = await Promise.all([
    db.query.teamsWorks.findMany({
      orderBy: (row) => [asc(row.dueOn), asc(row.id)],
      where: { doneOn: { isNull: true }, practicedOn: { isNull: true } },
    }),
    db.query.teamsTrainings.findMany({ where: { situationId } }),
  ]);

  const courses = new Set(trainings.map(({ id }) => id));

  const work = works.find(
    (given) =>
      given.situationId === situationId || (given.trainingId && courses.has(given.trainingId)),
  );

  return work?.id ?? null;
}
