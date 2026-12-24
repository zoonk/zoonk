import { type TransactionClient, and, found } from "../../../index";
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

async function scopeGuestSeed({ learner, prisma, userId }: Omit<LearnerScope, "lookup" | "now">) {
  if (!learner.isAnonymous) {
    return learner;
  }

  const id = learnerGoalId(learner, learner.goal);

  const legacyGoal = await prisma.orm.public.Goal.where({ id })
    .select("userId")
    .include("activeProfile", (activeProfile) => activeProfile.select("userId"))
    .first();

  if (legacyGoal?.userId === userId) {
    const activeOwner = legacyGoal.activeProfile?.userId;

    if (!activeOwner || activeOwner === userId) {
      return learner;
    }

    await prisma.orm.public.Goal.where((row) =>
      and(
        row.activeProfile.some((activeProfile) => activeProfile.userId.eq(activeOwner)),
        row.id.eq(id),
        row.userId.eq(userId),
      ),
    ).updateAndCount({ userId: activeOwner });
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
  prisma,
}: {
  learner: SeedLearner;
  now: Date;
  prisma: TransactionClient;
}): Promise<SeededLearner> {
  const { course } = learner.goal;

  if (!learner.session && learner.attempts.some((attempt) => attempt.inSession)) {
    throw new Error(
      `${learner.name} has answers in today's session, which the seed doesn't write.`,
    );
  }

  const [userId, skillIds] = await Promise.all([
    writeLearnerUser({ learner, now, prisma }),
    findSkillIds({ course, language: learner.language, prisma }),
  ]);

  const scope: LearnerScope = {
    learner: await scopeGuestSeed({ learner, prisma, userId }),
    lookup: courseLookup(course, learner.language, skillIds),
    now,
    prisma,
    userId,
  };

  const goalId = await writeGoal(scope, learner.goal);

  await found(
    prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({ activeGoalId: goalId }),
  );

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
