import { type PlanItem, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionPlanFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { mockSession } from "../../_test-utils/mock-session";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { finishFightsFixture } from "../../plans/_test-utils/finish-fights";
import { QUESTION_CAP } from "../question-cap";

export const SESSION_NOW = new Date("2026-09-30T12:00:00Z");
export const SESSION_TODAY = new Date("2026-09-30T00:00:00Z");

const LAST_REVIEW_DAYS_AGO = 4;

export function daysAgo(days: number): Date {
  return new Date(SESSION_NOW.getTime() - days * MS_PER_DAY);
}

export async function sessionGoalFixture({
  fightsDone = false,
  goal,
  itemsPerSkill = 3,
  lessons = 3,
  userId,
}: {
  fightsDone?: boolean;
  goal?: Omit<Parameters<typeof goalFixture>[0], "userId">;
  itemsPerSkill?: number;
  lessons?: number;
  userId: string;
}) {
  const created = await goalFixture({
    timezone: "UTC",
    userId,
    ...goal,

    details: { placementDeclined: true, ...goal?.details },
  });

  const fixture = await studySessionPlanFixture({ goal: created, itemsPerSkill, lessons });

  if (fightsDone) {
    await finishFightsFixture(fixture.plan.id);
  }

  return fixture;
}

/** One lesson, its fights done and no questions yet, so a test writes the ones practice asks. */
export async function practiceGoalFixture(goal?: Parameters<typeof sessionGoalFixture>[0]["goal"]) {
  const user = await userFixture();

  const fixture = await sessionGoalFixture({
    fightsDone: true,
    goal,
    itemsPerSkill: 0,
    lessons: 1,
    userId: user.id,
  });

  return { ...fixture, skillId: fixture.skills[0]?.id ?? "", user };
}

export function dueSkillFixture({
  due = daysAgo(1),
  skillId,
  userId,
}: {
  due?: Date;
  skillId: string;
  userId: string;
}) {
  return learnerSkillFixture({
    difficulty: 5,
    due,
    lastReviewedAt: daysAgo(LAST_REVIEW_DAYS_AGO),
    reps: 2,
    skillId,
    stability: 3,
    state: "learning",
    userId,
  });
}

/** Questions on a skill, enough by default to fill a Review alone. */
export function skillQuestionsFixture(skillId: string, count = QUESTION_CAP) {
  return Promise.all(
    Array.from({ length: count }, () => itemFixture({ content: choiceItemContent(), skillId })),
  );
}

export function checkpointItemFixture({
  kind,
  planId,
  position,
  stage = 1,
}: {
  kind: PlanItem["kind"];
  planId: string;
  position: number;
  stage?: number;
}) {
  return planItemFixture({ kind, planId, position, stage, titleSnapshot: `Test ${kind}` });
}

/** The first stage's two lessons are done, so its fight is next, before a lesson of stage two. */
export async function reachedFightFixture({ itemsPerSkill }: { itemsPerSkill?: number } = {}) {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ itemsPerSkill, lessons: 3, userId: user.id });
  const [first, second, third] = fixture.planItems;

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ position: 5, stage: 2, stageId: 2 })
      .where(eq(tables.planItems.id, foundRow(third).id)),
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ id: { in: [first?.id ?? "", second?.id ?? ""] } })),
  ]);

  const boss = await checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 2 });
  mockSession(user.id);

  return { ...fixture, boss, user };
}

export const NET_SCORED_EXAM_STRUCTURE = blueprintStructure({
  mock: {
    citations: [{ passage: "Each wrong answer cancels a right one.", sourceId: "source" }],
    scoring: { description: "Wrong answers cancel right ones", method: "wrongCancelsRight" },
    sections: [],
    timeLimitMinutes: 180,
    totalQuestions: 120,
  },
});

export function statementContent(isTrue: boolean) {
  return {
    context: null,
    isTrue,
    misconception: null,
    reason: "Because of the rule.",
    statement: `A statement ${crypto.randomUUID()}`,
  };
}
