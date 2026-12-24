import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readBrief } from "./brief";

type TrainingCourse = { id: string; organizationId: string; title: string };

/** What its writer starts from: the sentence somebody typed, and what they answered about it. */
export async function readTrainingNeed(
  db: TransactionClient,
  { id, organizationId, title }: TrainingCourse,
): Promise<{ summary: string; title: string }> {
  const training = await systemDb(db, organizationId).teamsTraining.findFirst({
    where: { editions: { some: { courseId: id } } },
  });

  const { questions, words } = readBrief(training?.brief);

  const answers = questions.flatMap(({ answer, question }) =>
    answer === null ? [] : [`${question} ${answer}`],
  );

  return { summary: [words || title, ...answers].join("\n"), title };
}

/** The rules its lessons have to teach, as its documents say them. None for a course that isn't a team's. */
export async function listCourseRules(
  { organizationId }: { organizationId: string },
  courseId: string,
): Promise<string[]> {
  const points = await systemDb(prisma, organizationId).teamsPoint.findMany({
    include: { training: { select: { brief: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { settledById: null, training: { editions: { some: { courseId } } } },
  });

  return points.flatMap(({ key, training, words }) =>
    readBrief(training.brief).aside.includes(key) ? [] : [words.replaceAll(/\s+/gu, " ")],
  );
}

/** The documents somebody picked for it, whether or not they were read yet. */
export async function listPickedDocuments({
  organizationId,
  trainingId,
}: {
  organizationId: string;
  trainingId: string;
}): Promise<string[]> {
  const training = await systemDb(prisma, organizationId).teamsTraining.findFirst({
    where: { id: trainingId },
  });

  return readBrief(training?.brief).documentIds;
}
