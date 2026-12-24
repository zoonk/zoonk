import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type FixScope } from "../../content-fixes/_utils/fix-scope";
import { systemDb } from "../access/system-db";
import { addEdition, createTraining } from "./create-training";

function isTeams(scope: FixScope) {
  return scope.kind === "company" && scope.product === "teams";
}

/** Why a course can't be another language of a training. Null when it can. */
export async function findJoinProblem(
  db: TransactionClient,
  { language, scope, trainingId }: { language: string; scope: FixScope; trainingId: string },
): Promise<string | null> {
  const training =
    scope.kind === "company" && isTeams(scope)
      ? await systemDb(db, scope.organizationId).teamsTraining.findFirst({
          include: { editions: true },
          where: { cardId: null, id: trainingId, state: { not: "retired" } },
        })
      : null;

  if (!training) {
    return `trainingId: nothing of yours has the id ${trainingId}.`;
  }

  return training.editions.some((edition) => edition.language === language)
    ? `trainingId: that training already has a course in ${language}. Change that one.`
    : null;
}

/** Why a course can't be taken out: somebody has it, and what they started they finish. */
export async function findGivenProblem(
  db: TransactionClient,
  { courseId, scope }: { courseId: string; scope: FixScope },
): Promise<string | null> {
  const given =
    scope.kind === "company" && isTeams(scope)
      ? await systemDb(db, scope.organizationId).teamsTraining.count({
          where: { editions: { some: { courseId } }, works: { some: {} } },
        })
      : 0;

  return given > 0 ? "People at the company have this course. A person retires it in Zoonk." : null;
}

/**
 * A course an AI or a person sent whole becomes a training in the write that makes it, as a draft, so nothing
 * of a Teams company is a course that can't be found or given. Any other kind of company has none.
 */
export async function makeCourseTraining(
  tx: TransactionClient,
  {
    courseId,
    deciderId,
    organizationId,
    title,
    trainingId,
  }: {
    courseId: string;
    deciderId?: string;
    organizationId: string;
    title: string;
    trainingId?: string;
  },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  if ((await db.teamsCompany.count()) === 0) {
    return;
  }

  const course = { id: courseId };

  const keeper = await db.teamsPerson.findFirst({
    where: { leftOn: null, userId: deciderId ?? null },
  });

  const made = trainingId
    ? await addEdition(tx, { course, organizationId, trainingId })
    : await createTraining(tx, { course, keeperId: keeper?.id, organizationId, title });

  if (made.status !== "created") {
    throw new Error(`A new course couldn't be given: ${made.status}`);
  }
}
