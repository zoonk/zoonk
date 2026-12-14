import { prisma } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import * as logger from "@zoonk/utils/logger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { markPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { askForLessons } from "../../lookahead/lessons-ask";
import * as planToken from "../../plans/_utils/plan-token";
import { findOpenSet } from "../../sets/_test-utils/set-goal";
import { ensureOpenSetFor } from "../../sets/ensure-open-set-for";
import { mockDecision, mockSearchTerms, uniqueWord } from "../identity/_test-utils/identity-mocks";
import {
  WAITING_START,
  outlineSkill,
  plannedLessons,
  waitingGoal,
} from "./_test-utils/waiting-goals";
import { replanGoalsWaitingOnSkills, replanWaitingGoal } from "./replan-waiting-goals";

const POPULAR_BAND_GOALS = 12;

function markPlanAfterRead({ goalId, planId }: { goalId: string; planId: string }) {
  const load = planToken.loadPlanAtToken;

  return vi.spyOn(planToken, "loadPlanAtToken").mockImplementation(async (id, options) => {
    const context = await load(id, options);

    if (id === goalId) {
      await prisma.$transaction((tx) => markPlansChanged(tx, { planIds: [planId] }));
    }

    return context;
  });
}

describe(replanGoalsWaitingOnSkills, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(WAITING_START);
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports a goal whose plan changed while it re-planned, for later, and re-plans the others", async () => {
    const skill = await skillFixture();
    const [busy, other] = await Promise.all([waitingGoal(skill), waitingGoal(skill)]);
    const lessonIds = await outlineSkill(skill);
    const error = vi.spyOn(logger, "logWarning");
    const reads = markPlanAfterRead({ goalId: busy.goal.id, planId: busy.plan.id });

    await expect(replanGoalsWaitingOnSkills({ skillIds: [skill.id] })).resolves.toStrictEqual({
      failedGoalIds: [busy.goal.id],
      goalIds: [other.goal.id],
    });

    expect(error).toHaveBeenCalledExactlyOnceWith(
      `Could not re-plan goal ${busy.goal.id} with the lessons it waited for.`,
      expect.objectContaining({ name: "PlanConflictError" }),
    );

    await expect(plannedLessons(busy.plan.id)).resolves.toStrictEqual([skill.id]);
    await expect(plannedLessons(other.plan.id)).resolves.toStrictEqual(lessonIds);

    reads.mockRestore();
    await replanWaitingGoal(busy.goal.id);

    await expect(plannedLessons(busy.plan.id)).resolves.toStrictEqual(lessonIds);
  });

  it("re-plans every goal waiting on a popular course's band", async () => {
    const skill = await skillFixture();

    const waiting = await Promise.all(
      Array.from({ length: POPULAR_BAND_GOALS }, () => waitingGoal(skill)),
    );

    const lessonIds = await outlineSkill(skill);
    const replanned = await replanGoalsWaitingOnSkills({ skillIds: [skill.id] });

    expect(replanned.failedGoalIds).toStrictEqual([]);

    expect(replanned.goalIds.toSorted()).toStrictEqual(
      waiting.map(({ goal }) => goal.id).toSorted(),
    );

    const planned = await Promise.all(waiting.map(({ plan }) => plannedLessons(plan.id)));

    expect(planned).toStrictEqual(waiting.map(() => lessonIds));
  });

  it("writes the lessons a learner asked for once the outline they waited on brings them in", async () => {
    const skill = await skillFixture();

    const [asked, stale, idle] = await Promise.all([
      waitingGoal(skill),
      waitingGoal(skill),
      waitingGoal(skill),
    ]);

    const [askedAt] = await Promise.all([
      askForLessons({ goalId: asked.goal.id }),
      askForLessons({
        goalId: stale.goal.id,
        now: new Date(WAITING_START.getTime() - 15 * 60_000 - 1),
      }),
    ]);

    const [first] = await outlineSkill(skill);
    await replanGoalsWaitingOnSkills({ skillIds: [skill.id] });

    await expect(listOwed(asked.goal.userId)).resolves.toStrictEqual([
      {
        input: { goalId: asked.goal.id, lessonsAskedAt: askedAt },
        key: asked.goal.id,
        kind: "prepareGoalLessons",
      },
      { input: { lessonId: first }, key: first, kind: "writeLesson" },
    ]);

    await expect(listOwed(stale.goal.userId)).resolves.toStrictEqual([]);
    await expect(listOwed(idle.goal.userId)).resolves.toStrictEqual([]);
  });

  it("fills the open set when a background outline reaches the plan without a lesson request", async () => {
    const [first, second] = await Promise.all([skillFixture(), skillFixture()]);
    const ready = await outlineSkill(first);
    const { goal, plan } = await waitingGoal(first, second);

    await prisma.planItem.updateMany({
      data: { completedAt: WAITING_START, status: "done" },
      where: { lessonId: ready[0], planId: plan.id },
    });

    await ensureOpenSetFor({ goalId: goal.id, userId: goal.userId });
    const before = await findOpenSet(goal.id);

    expect(before?.stops.map((stop) => stop.lessonId)).toStrictEqual([...ready.slice(1), null]);

    const added = await outlineSkill(second);
    await replanWaitingGoal(goal.id);
    const after = await findOpenSet(goal.id);

    expect(after?.stops.map((stop) => stop.lessonId)).toStrictEqual([
      ...ready.slice(1),
      added[0],
      null,
    ]);

    expect(after?.stops.slice(0, 2)).toStrictEqual(before?.stops.slice(0, 2));
    expect(after?.stops.at(-1)).toStrictEqual({ ...before?.stops.at(-1), position: 3 });
    await expect(listOwed(goal.userId)).resolves.toStrictEqual([]);
  });

  it("brings an outlined topic onto the path of a learner still answering onboarding", async () => {
    const skill = await skillFixture();
    const { goal, plan } = await waitingGoal(skill);

    await prisma.goal.update({
      data: { details: { answered: ["purpose"] } },
      where: { id: goal.id },
    });

    const lessons = await outlineSkill(skill);
    await replanWaitingGoal(goal.id);

    await expect(plannedLessons(plan.id)).resolves.toStrictEqual(lessons);
  });
});
