import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type ClaimSubject } from "../entitlements/_utils/find-sponsor";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { type Cover } from "../teams/cover/find-covers";

type Asked = {
  covers: readonly Cover[];
  /** What the use is for. Without one it's for the goal they're on. */
  subject?: ClaimSubject;
  userId: string;
};

async function findLanguage(
  db: TransactionClient,
  { subject = {}, userId }: Omit<Asked, "covers">,
): Promise<string | null> {
  const { goalId, language, lessonId } = subject;

  if (language !== undefined) {
    return language;
  }

  if (!goalId && lessonId) {
    const lesson = await db.lesson.findUnique({
      select: { targetLanguage: true },
      where: { id: lessonId },
    });

    return lesson?.targetLanguage ?? null;
  }

  const id = goalId ?? (await findActiveGoalId(userId, undefined, db));

  const goal = id
    ? await db.goal.findFirst({ select: { targetLanguage: true }, where: { id, userId } })
    : null;

  return goal?.targetLanguage ?? null;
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
