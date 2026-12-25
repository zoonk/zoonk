import { getTestLearnerRefusal } from "../../../apps/api/scripts/_utils/test-learners.ts";
import {
  getActiveGoalLimit,
  getUsageRule,
} from "../../../packages/core/src/entitlements/limits.ts";
/* oxlint-disable no-console -- The runner reads the seeded route from stdout. */
import { PROFILE_QUESTIONS } from "../../../packages/core/src/profile/questions/profile-question-rules.ts";
import {
  type Goal,
  type Plan,
  closeDatabase,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "../../../packages/db/src/index.ts";
import { goalFixture, planFixture } from "../../../packages/testing/src/fixtures/goals.ts";
import {
  RENTING_SCENARIO,
  languageGoalFixture,
} from "../../../packages/testing/src/fixtures/language.ts";
import { mistakeFixture } from "../../../packages/testing/src/fixtures/learner.ts";
import { learningEventFixture } from "../../../packages/testing/src/fixtures/learning-events.ts";
import { onboardingDraftFixture } from "../../../packages/testing/src/fixtures/onboarding-drafts.ts";
import { itemFixture } from "../../../packages/testing/src/fixtures/skills.ts";
import { studySessionBlockFixture } from "../../../packages/testing/src/fixtures/study-sessions.ts";
import { usageRecordsFixture } from "../../../packages/testing/src/fixtures/usage.ts";
import { userFixture } from "../../../packages/testing/src/fixtures/users.ts";
import { MS_PER_DAY } from "../../../packages/utils/src/date.ts";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { seedClock } from "./seed-clock.mts";
import { seedCourseMatch, seedFocusQuestion } from "./seed-questions.mts";
import { seedFinishedGoal, seedFirstSet } from "./seed-sets.mts";

async function seed(state: string, email: string) {
  const refusal = getTestLearnerRefusal();

  if (refusal) {
    throw new Error(refusal);
  }

  if (!/^persona-[a-z]+-[a-f0-9]+@zoonk\.test$/u.test(email)) {
    throw new Error("Expected a fresh local persona");
  }

  const user = foundRow(await db.query.users.findFirst({ where: { email } }));

  const goal = foundRow(
    await db.query.goals.findFirst({ where: { userId: user.id }, with: { plan: true } }),
  );

  const userId = user.id;

  const write = SEEDS[state];

  if (!write) {
    throw new Error(`Unknown scenario fixture: ${state}`);
  }

  return write({ ...seedClock(goal.timezone ?? "UTC"), goal, state, userId });
}

export type SeedContext = ReturnType<typeof seedClock> & {
  goal: Goal & { plan: Plan | null };
  state: string;
  userId: string;
};

async function seedUnderstood({ userId }: SeedContext) {
  const draft = await onboardingDraftFixture({ userId });
  return `/start?draft=${draft.id}`;
}

async function seedPaused({ userId }: SeedContext) {
  await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.userId, userId));
  return "/today";
}

async function seedFailedPlan({ goal }: SeedContext) {
  await db
    .update(tables.plans)
    .set({ buildFailedAt: new Date(), graph: {} })
    .where(eq(tables.plans.goalId, goal.id))
    .returning({ id: tables.plans.id })
    .then(foundRow);

  await db.delete(tables.planItems).where(matching.planItems({ plan: { goalId: goal.id } }));
  const details = isJsonObject(goal.details) ? goal.details : {};
  const answered = Array.isArray(details.answered) ? details.answered : [];

  await db
    .update(tables.goals)
    .set({
      details: { ...details, answered: [...new Set([...answered, ...PROFILE_QUESTIONS])] },
      generationRunId: crypto.randomUUID(),
      planRevealedAt: null,
    })
    .where(eq(tables.goals.id, goal.id))
    .returning({ id: tables.goals.id })
    .then(foundRow);

  return `/start/${goal.id}`;
}

async function seedGoalLimit({ goal, userId }: SeedContext) {
  const owner = await userFixture();

  const sharedGoal = await goalFixture({
    primaryCourseId: goal.primaryCourseId,
    status: "paused",
    title: "Shared statistics plan",
    userId: owner.id,
  });

  const shared = await planFixture({
    goalId: sharedGoal.id,
    graph: isJsonObject(goal.plan?.graph) ? goal.plan.graph : {},
  });

  const count = await db.$count(tables.goals, matching.goals({ status: "active", userId }));

  await Promise.all(
    Array.from(
      { length: Math.max(0, (getActiveGoalLimit("free") ?? 0) - count) },
      async (_, index) => {
        const added = await goalFixture({ title: `Following ${index + 1}`, userId });
        return planFixture({ goalId: added.id });
      },
    ),
  );

  return `/plan-link/${shared.id}`;
}

async function seedUploads({ userId }: SeedContext) {
  const count = getUsageRule({ kind: "upload", tier: "free" }).rolling30Days ?? 0;

  await usageRecordsFixture({
    count,
    createdAt: new Date(Date.now() - MS_PER_DAY),
    kind: "upload",
    userId,
  });

  return "/start";
}

async function seedUnit({ state, userId }: SeedContext) {
  const language = await languageGoalFixture({ userId });

  await db
    .update(tables.userLearningProfiles)
    .set({ activeGoalId: language.goal.id })
    .where(eq(tables.userLearningProfiles.userId, userId))
    .returning({ userId: tables.userLearningProfiles.userId })
    .then(foundRow);

  if (state === "unit") {
    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ chapterId: language.arriving.id, planId: language.plan.id }));

    return `/content/units/${language.arriving.id}`;
  }

  const conversation = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        chapterId: language.renting.id,
        goalId: language.goal.id,
        kind: "practice",
        language: language.goal.language,
        level: "A2",
        minutes: 2,
        scenario: RENTING_SCENARIO,
        targetLanguage: "en",
        titleSnapshot: RENTING_SCENARIO.title,
        userId,
      })
      .returning(),
  );

  return `/conversation/${conversation.id}`;
}

async function findOrCreateSession(day: { goalId: string; localDate: Date; userId: string }) {
  await db.insert(tables.studySessions).values(day).onConflictDoNothing();

  return foundRow(
    await db.query.studySessions.findFirst({ where: { ...day, localDate: { eq: day.localDate } } }),
  );
}

async function seedChallenge({ goal, localDate, now, state, userId }: SeedContext) {
  const boss = foundRow(
    await db.query.planItems.findFirst({
      orderBy: { position: "asc" },
      where: { kind: "boss", plan: { goalId: goal.id } },
    }),
  );

  if (state === "lost") {
    const [session] = await Promise.all([
      findOrCreateSession({ goalId: goal.id, localDate, userId }),
      db
        .update(tables.planItems)
        .set({ completedAt: now, status: "done" })
        .where(
          matching.planItems({
            planId: boss.planId,
            position: { lt: boss.position },
            status: "todo",
          }),
        ),
    ]);

    await db
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(eq(tables.planItems.id, boss.id))
      .returning({ id: tables.planItems.id })
      .then(foundRow);

    const block = await studySessionBlockFixture({
      completedAt: now,
      finishedOn: localDate,
      kind: "checkpoint",
      payload: {
        checkpoint: { kind: "boss", mock: false, passMark: 5, timeLimitMinutes: null },
        planItemId: boss.id,
      },
      sessionId: session.id,
      status: "completed",
    });

    await learningEventFixture({
      contentIds: {
        planItemId: boss.id,
        studySessionBlockId: block.id,
        studySessionId: session.id,
      },
      correctAnswers: 0,
      endedAt: now,
      incorrectAnswers: 3,
      kind: "checkpoint",
      localDate,
      userId,
      weekday: localDate.getUTCDay(),
    });
  }

  return `/challenge/${boss.id}`;
}

async function seedMistakes({ goal, userId }: SeedContext) {
  const planItem = foundRow(
    await db.query.planItems.findFirst({
      where: { plan: { goalId: goal.id }, skillId: { isNotNull: true } },
    }),
  );

  const skill = foundRow(
    await db.query.skills.findFirst({ where: { id: planItem.skillId ?? "" } }),
  );

  const item = await itemFixture({ skillId: skill.id });
  await mistakeFixture({ itemId: item.id, skillId: skill.id, userId });
  return "/mistakes";
}

const SEEDS: Record<string, (context: SeedContext) => Promise<string>> = {
  call: seedUnit,
  challenge: seedChallenge,
  "course-match": seedCourseMatch,
  "failed-lesson": seedFirstSet,
  "failed-plan": seedFailedPlan,
  "finished-goal": seedFinishedGoal,
  "first-set": seedFirstSet,
  "focus-match": seedFocusQuestion,
  "focus-select-all": seedFocusQuestion,
  "goal-limit": seedGoalLimit,
  lost: seedChallenge,
  mistakes: seedMistakes,
  paused: seedPaused,
  understood: seedUnderstood,
  unit: seedUnit,
  uploads: seedUploads,
};

try {
  console.log(JSON.stringify({ path: await seed(process.argv[2] ?? "", process.argv[3] ?? "") }));
} finally {
  await closeDatabase();
}
