import "server-only";
import { type TransactionClient, sameAs, tables } from "@zoonk/db";
import { type FixScope } from "../../content-fixes/_utils/fix-scope";
import { systemDb } from "../access/system-db";
import { isAsked } from "../required/_utils/is-asked";
import { readPlacedCompany } from "../required/law-facts";
import { addEdition, createTraining } from "./create-training";

function isTeams(scope: FixScope) {
  return scope.kind === "company" && scope.product === "teams";
}

export async function findJoinProblem(
  db: TransactionClient,
  { language, scope, trainingId }: { language: string; scope: FixScope; trainingId: string },
): Promise<string | null> {
  const training =
    scope.kind === "company" && isTeams(scope)
      ? await systemDb(db, scope.organizationId).query.teamsTrainings.findFirst({
          where: { cardId: { isNull: true }, id: trainingId, state: { ne: "retired" } },
          with: { editions: true },
        })
      : null;

  if (!training) {
    return `trainingId: nothing of yours has the id ${trainingId}.`;
  }

  return training.editions.some((edition) => edition.language === language)
    ? `trainingId: that training already has a course in ${language}. Change that one.`
    : null;
}

/**
 * The law asks the company for it, or people have it and whoever asks doesn't run the company. Null when it
 * can be taken out.
 */
export async function findArchiveProblem(
  db: TransactionClient,
  { courseId, scope }: { courseId: string; scope: FixScope },
): Promise<string | null> {
  if (scope.kind !== "company" || !isTeams(scope)) {
    return null;
  }

  const teams = systemDb(db, scope.organizationId);

  const training = await teams.query.teamsTrainings.findFirst({
    where: { editions: { courseId }, state: { ne: "retired" } },
    with: { works: { columns: { id: true }, limit: 1 } },
  });

  if (!training) {
    return null;
  }

  if (isAsked(await readPlacedCompany(teams), training)) {
    return "A law asks the company for this course, so it stays. If that law isn't about the company, somebody who runs it changes its answers in Required.";
  }

  return training.works.length > 0 && !scope.runs
    ? "People at the company have this course, so only somebody who runs the company takes it out."
    : null;
}

/**
 * In the write that makes the course, as a draft, so nothing of a Teams company is a course that can't be
 * found or given. Any other kind of company has none.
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

  if ((await db.$count(tables.teamsCompanies)) === 0) {
    return;
  }

  const course = { id: courseId };

  const keeper = await db.query.teamsPeople.findFirst({
    where: { leftOn: { isNull: true }, userId: sameAs(deciderId ?? null) },
  });

  const made = trainingId
    ? await addEdition(tx, { course, organizationId, trainingId })
    : await createTraining(tx, { course, keeperId: keeper?.id, organizationId, title });

  if (made.status !== "created") {
    throw new Error(`A new course couldn't be given: ${made.status}`);
  }
}
