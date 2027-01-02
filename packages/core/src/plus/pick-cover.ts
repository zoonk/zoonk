import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { type ClaimSubject } from "../entitlements/_utils/find-sponsor";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { type Cover } from "../teams/cover/find-covers";

/** What a page is about when nothing says otherwise. Only a page may guess: what spends names its subject. */
export const CURRENT_GOAL = "currentGoal";

type Asked = {
  covers: readonly Cover[];
  /** What the use is for. Without one, only a company that covers anything pays. */
  subject?: ClaimSubject | typeof CURRENT_GOAL;
  userId: string;
};

async function findGoalLanguage(
  db: TransactionClient,
  { goalId, userId }: { goalId: string; userId: string },
): Promise<string | null> {
  const goal = await db.query.goals.findFirst({
    columns: { targetLanguage: true },
    where: { id: goalId, userId },
  });

  return goal?.targetLanguage ?? null;
}

/**
 * The lesson's own language, or its goal's when that goal's plan holds it: a goal sent with a lesson is the
 * client's word, and a language given never pays for a lesson of something else.
 */
async function findLessonLanguage(
  db: TransactionClient,
  { goalId, lessonId, userId }: { goalId?: string | null; lessonId: string; userId: string },
): Promise<string | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: { targetLanguage: true },
    where: { id: lessonId },
  });

  if (lesson?.targetLanguage || !goalId) {
    return lesson?.targetLanguage ?? null;
  }

  const held = await db.$count(
    tables.planItems,
    matching.planItems({ lessonId, plan: { goal: { id: goalId, userId } } }),
  );

  return held > 0 ? findGoalLanguage(db, { goalId, userId }) : null;
}

async function findLanguage(
  db: TransactionClient,
  { subject = {}, userId }: Omit<Asked, "covers">,
): Promise<string | null> {
  if (subject === CURRENT_GOAL) {
    const goalId = await findActiveGoalId(userId, undefined, db);
    return goalId ? findGoalLanguage(db, { goalId, userId }) : null;
  }

  const { goalId, language, lessonId } = subject;

  if (lessonId) {
    return findLessonLanguage(db, { goalId, lessonId, userId });
  }

  return goalId ? findGoalLanguage(db, { goalId, userId }) : (language ?? null);
}

/** The first company that pays for this use: a language it gave covers only what's in that language. */
export async function pickCover(
  db: TransactionClient,
  { covers, ...asked }: Asked,
): Promise<Cover | null> {
  const [first] = covers;

  if (!first || first.languages === null) {
    return first ?? null;
  }

  const language = await findLanguage(db, asked);

  return (
    covers.find(
      ({ languages }) => languages === null || (language !== null && languages.includes(language)),
    ) ?? null
  );
}
