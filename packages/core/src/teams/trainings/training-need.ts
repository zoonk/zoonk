import "server-only";
import { type TransactionClient, asc, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readBrief } from "./brief";

type TrainingCourse = { id: string; organizationId: string; title: string };

export async function readTrainingNeed(
  client: TransactionClient,
  { id, organizationId, title }: TrainingCourse,
): Promise<{ summary: string; title: string }> {
  const training = await systemDb(client, organizationId).query.teamsTrainings.findFirst({
    where: { editions: { courseId: id } },
  });

  const { questions, words } = readBrief(training?.brief);

  const answers = questions.flatMap(({ answer, question }) =>
    answer === null ? [] : [`${question} ${answer}`],
  );

  return { summary: [words || title, ...answers].join("\n"), title };
}

export async function listCourseRules(
  { organizationId }: { organizationId: string },
  courseId: string,
): Promise<{ id: string; words: string }[]> {
  const points = await systemDb(db, organizationId).query.teamsPoints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { settledById: { isNull: true }, training: { editions: { courseId } } },
    with: { training: { columns: { brief: true } } },
  });

  return points.flatMap(({ id, key, training, words }) =>
    readBrief(training.brief).aside.includes(key)
      ? []
      : [{ id, words: words.replaceAll(/\s+/gu, " ") }],
  );
}

export async function listPickedDocuments({
  organizationId,
  trainingId,
}: {
  organizationId: string;
  trainingId: string;
}): Promise<string[]> {
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { id: trainingId },
  });

  return readBrief(training?.brief).documentIds;
}
