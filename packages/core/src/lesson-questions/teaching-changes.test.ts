import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { seenQuote } from "../plans/_test-utils/seen-quote";
import { createGoalPath } from "../plans/create-goal-plan";
import { proposePathChange } from "../plans/propose-plan-change";
import { decideTeachingChange } from "./decide-teaching-change";
import { proposeTeachingChange } from "./figures/propose-teaching-change";

const SENTENCE = "for visuals, do mathematical visuals";

async function askedBuddy() {
  const { id: userId } = await userFixture();
  const goal = await goalFixture({ userId });
  mockSession(userId);

  const thread = await prisma.lessonQuestionThread.create({
    data: { goalId: goal.id, kind: "plan", userId },
  });

  const question = await prisma.lessonQuestion.create({
    data: {
      contextKind: "plan",
      contextSnapshot: {},
      goalId: goal.id,
      question: `Thanks. ${SENTENCE}`,
      requestFingerprint: "example",
      requestId: randomUUID(),
      status: "running",
      threadId: thread.id,
    },
  });

  const proposed = await proposeTeachingChange({
    questionId: question.id,
    revision: 0,
    teaching: { forms: ["diagram", "explorable"], sentence: SENTENCE },
  });

  if (!proposed.change) {
    throw new Error(`Expected a proposal, got ${JSON.stringify(proposed.result)}`);
  }

  return { change: proposed.change, goal, question, userId };
}

const decision = (status: "applied" | "undone") => ({ quote: null, status }) as const;

async function askedBuddyWithPlanChange() {
  const [user, library] = await Promise.all([
    userFixture(),
    planLibraryFixture({
      skills: [
        { area: "Math", lessons: 2 },
        { area: "Biology", lessons: 0, size: 2 },
      ],
    }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({ userId: user.id });
  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const proposal = await proposePathChange({
    goalId: goal.id,
    operations: [{ areas: ["Biology"], kind: "skipAreas" }],
    reason: "Focus on math.",
    source: "memory",
  });

  if (proposal.status !== "proposed") {
    throw new Error(`Expected a plan proposal, got ${proposal.status}`);
  }

  const thread = await prisma.lessonQuestionThread.create({
    data: { goalId: goal.id, kind: "plan", userId: user.id },
  });

  const question = await prisma.lessonQuestion.create({
    data: {
      contextKind: "plan",
      contextSnapshot: {},
      goalId: goal.id,
      planChangeId: proposal.changeId,
      question: `Only math. ${SENTENCE}`,
      requestFingerprint: "example",
      requestId: randomUUID(),
      status: "running",
      threadId: thread.id,
    },
  });

  const proposed = await proposeTeachingChange({
    questionId: question.id,
    revision: 0,
    teaching: { forms: ["diagram"], sentence: SENTENCE },
  });

  if (!proposed.change) {
    throw new Error(`Expected a proposal, got ${JSON.stringify(proposed.result)}`);
  }

  return { change: proposed.change, planChangeId: proposal.changeId, planId: plan.id };
}

describe("a teaching change the buddy proposed", () => {
  it("keeps the learner's sentence once on Apply and owes the goal's lens", async () => {
    const { change, goal, question, userId } = await askedBuddy();

    expect(change).toMatchObject({ canApply: true, reach: ["lessons"], status: "proposed" });
    await expect(prisma.learnerSaying.count({ where: { userId } })).resolves.toBe(0);

    const [first, second] = await Promise.all([
      decideTeachingChange({ changeId: change.id, decision: decision("applied") }),
      decideTeachingChange({ changeId: change.id, decision: decision("applied") }),
    ]);

    expect([first.status, second.status]).toStrictEqual(["updated", "updated"]);

    await expect(prisma.learnerSaying.findMany({ where: { userId } })).resolves.toMatchObject([
      { goalId: goal.id, removedAt: null, source: "buddy", sourceRef: question.id, text: SENTENCE },
    ]);

    await expect(
      prisma.followUp.findMany({
        select: { key: true },
        where: { kind: "compileGoalLens", userId },
      }),
    ).resolves.toStrictEqual([{ key: goal.id }]);
  });

  it("takes the sentence back on Undo and keeps it again on a second Apply", async () => {
    const { change, userId } = await askedBuddy();

    await decideTeachingChange({ changeId: change.id, decision: decision("applied") });

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("undone") }),
    ).resolves.toMatchObject({ change: { canApply: true, status: "undone" }, status: "updated" });

    await expect(prisma.learnerSaying.findMany({ where: { userId } })).resolves.toMatchObject([
      { removedAt: expect.any(Date) },
    ]);

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("applied") }),
    ).resolves.toMatchObject({ change: { canApply: false, status: "applied" } });

    await expect(
      prisma.learnerSaying.count({ where: { removedAt: null, text: SENTENCE, userId } }),
    ).resolves.toBe(1);
  });

  it("applies its plan change with it, takes both back on Undo and applies both again", async () => {
    const { change, planChangeId, planId } = await askedBuddyWithPlanChange();
    const lessons = () => prisma.planItem.count({ where: { kind: "lesson", planId } });
    const before = await lessons();

    expect(change.reach).toContain("plan");

    await expect(
      decideTeachingChange({
        changeId: change.id,
        decision: { quote: await seenQuote(planChangeId), status: "applied" },
      }),
    ).resolves.toMatchObject({ change: { status: "applied" }, planChange: { status: "applied" } });

    await expect(lessons()).resolves.toBe(before - 1);

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("undone") }),
    ).resolves.toMatchObject({
      change: { canApply: true, status: "undone" },
      planChange: { status: "proposed" },
    });

    await expect(lessons()).resolves.toBe(before);

    await expect(
      decideTeachingChange({
        changeId: change.id,
        decision: { quote: await seenQuote(planChangeId), status: "applied" },
      }),
    ).resolves.toMatchObject({ change: { status: "applied" }, planChange: { status: "applied" } });

    await expect(lessons()).resolves.toBe(before - 1);
  });

  it("keeps the sentence and the applied change when a later plan edit blocks Undo", async () => {
    const { change, planChangeId, planId } = await askedBuddyWithPlanChange();

    await decideTeachingChange({
      changeId: change.id,
      decision: { quote: await seenQuote(planChangeId), status: "applied" },
    });

    await prisma.plan.update({ data: { version: { increment: 1 } }, where: { id: planId } });

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("undone") }),
    ).resolves.toStrictEqual({ status: "conflict" });

    await expect(
      prisma.teachingChange.findUniqueOrThrow({
        include: { saying: true },
        where: { id: change.id },
      }),
    ).resolves.toMatchObject({ saying: { removedAt: null }, status: "applied" });
  });

  it("waits for the screen's drawing before it can be applied", async () => {
    const { change, question, userId } = await askedBuddy();

    await prisma.tutorFigure.create({ data: { form: "diagram", questionId: question.id, userId } });

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("applied") }),
    ).resolves.toStrictEqual({ status: "drawing" });

    await expect(prisma.learnerSaying.count({ where: { userId } })).resolves.toBe(0);
  });

  it("answers only the learner who was asked", async () => {
    const { change } = await askedBuddy();
    const other = await userFixture();
    mockSession(other.id);

    await expect(
      decideTeachingChange({ changeId: change.id, decision: decision("applied") }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
