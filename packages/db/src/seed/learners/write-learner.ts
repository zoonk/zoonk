import { type TransactionClient, eq, foundRow, matching, tables } from "../../index";
import { findSkillIds } from "../library/write-skills";
import { courseLookup } from "./course-lookup";
import { type SeedLearner } from "./types";
import { writeLearnerExtras } from "./write-extras";
import { type LearnerScope, learnerGoalId, writeGoal } from "./write-goal";
import { writeHistory } from "./write-history";
import { writeLanguageHistory } from "./write-language";
import { writeAttempts, writeLearnerSkills } from "./write-learning";
import { type SeededPast, writePastSessions } from "./write-past-sessions";
import { type SeededToday, clearSessions, toSeededToday } from "./write-session";
import { writeLearnerUser } from "./write-user";

/**
 * `today` and `past` wait for the plan: core then builds today's session and picks the questions of
 * past bosses and mocks.
 */
export type SeededLearner = {
  email: string;
  goalId: string;
  past: SeededPast;
  today: SeededToday | null;
  userId: string;
};

async function scopeGuestSeed({ learner, db, userId }: Omit<LearnerScope, "lookup" | "now">) {
  if (!learner.isAnonymous) {
    return learner;
  }

  const id = learnerGoalId(learner, learner.goal);

  const legacyGoal = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id },
    with: { activeProfile: { columns: { userId: true } } },
  });

  if (legacyGoal?.userId === userId) {
    const activeOwner = legacyGoal.activeProfile?.userId;

    if (!activeOwner || activeOwner === userId) {
      return learner;
    }

    await db
      .update(tables.goals)
      .set({ userId: activeOwner })
      .where(matching.goals({ activeProfile: { userId: activeOwner }, id, userId }));
  }

  return {
    ...learner,
    historyKey: learner.historyKey ?? learner.key,
    key: `${learner.key}:${userId}`,
  };
}

export async function writeLearner({
  learner,
  now,
  db,
}: {
  learner: SeedLearner;
  now: Date;
  db: TransactionClient;
}): Promise<SeededLearner> {
  const { course } = learner.goal;

  if (!learner.session && learner.attempts.some((attempt) => attempt.inSession)) {
    throw new Error(
      `${learner.name} has answers in today's session, which the seed doesn't write.`,
    );
  }

  const [userId, skillIds] = await Promise.all([
    writeLearnerUser({ db, learner, now }),
    findSkillIds({ course, db, language: learner.language }),
  ]);

  const scope: LearnerScope = {
    db,
    learner: await scopeGuestSeed({ db, learner, userId }),
    lookup: courseLookup(course, learner.language, skillIds),
    now,
    userId,
  };

  const goalId = await writeGoal(scope, learner.goal);

  await db
    .update(tables.userLearningProfiles)
    .set({ activeGoalId: goalId })
    .where(eq(tables.userLearningProfiles.userId, userId))
    .returning({ userId: tables.userLearningProfiles.userId })
    .then(foundRow);

  await clearSessions(scope, goalId);

  const [past] = await Promise.all([
    writePastSessions(scope, goalId),
    writeLearnerSkills(scope),
    writeAttempts(scope, { inSession: false, sessionId: null }),
    writeHistory(scope, goalId),
    writeLearnerExtras(scope, goalId),
    writeLanguageHistory({ ...scope, goalId }),
  ]);

  return {
    email: learner.email,
    goalId,
    past,
    today: learner.session ? toSeededToday(scope, { goalId, session: learner.session }) : null,
    userId,
  };
}
