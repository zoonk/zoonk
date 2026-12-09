import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it } from "vitest";
import { readBlockPayload } from "../../sessions/block-payload";
import { PLAN_SHOWN, examTestGoalFixture } from "../_test-utils/exam-test-goal";
import { getGoalPlacement } from "./get-goal-placement";
import { updateFocusTest } from "./update-focus-test";

const SUBJECTS = [
  { name: "Português", questions: 8 },
  { name: "Direito Administrativo", questions: 12 },
  { name: "Informática", questions: 4 },
];

async function control(goalId: string, input: Parameters<typeof updateFocusTest>[0]["input"]) {
  const result = await updateFocusTest({ goalId, input: { timeZone: "UTC", ...input } });

  if (result.status !== "ready") {
    throw new Error(`The test's controls answered ${result.status}`);
  }

  return result.focusTest;
}

async function readBlocks(sessionId: string) {
  const blocks = await prisma.studySessionBlock.findMany({
    orderBy: { position: "asc" },
    select: { payload: true, status: true },
    where: { sessionId },
  });

  return blocks.map((block) => ({
    placementItemIds: readBlockPayload(block).placementItemIds,
    status: block.status,
  }));
}

describe(updateFocusTest, () => {
  it("pauses the test's session questions, skips them for a day, and turns them back on", async () => {
    const { goal } = await examTestGoalFixture({ goal: PLAN_SHOWN, subjects: SUBJECTS });

    await expect(control(goal.id, { sessionQuestions: "on" })).resolves.toStrictEqual({
      offer: null,
      sessionQuestions: "on",
      sitting: null,
      state: "checked",
      suggestsFocus: true,
    });

    await expect(control(goal.id, { sessionQuestions: "paused" })).resolves.toMatchObject({
      sessionQuestions: "paused",
    });

    await expect(control(goal.id, { sessionQuestions: "skippedToday" })).resolves.toMatchObject({
      sessionQuestions: "paused",
    });

    await expect(control(goal.id, { sessionQuestions: "on" })).resolves.toMatchObject({
      sessionQuestions: "on",
    });

    await expect(control(goal.id, { sessionQuestions: "skippedToday" })).resolves.toMatchObject({
      sessionQuestions: "skippedToday",
    });

    const placement = await getGoalPlacement({ goalId: goal.id, timeZone: "UTC" });

    expect(placement.status === "ready" && placement.placement.focusTest).toMatchObject({
      sessionQuestions: "skippedToday",
    });
  });

  it("has no controls for a goal that isn't an exam, or for another learner's", async () => {
    const { user } = await examTestGoalFixture({ subjects: SUBJECTS });
    const other = await goalFixture({ userId: user.id });

    await expect(
      updateFocusTest({ goalId: other.id, input: { sessionQuestions: "paused" } }),
    ).resolves.toStrictEqual({ status: "unavailable" });

    await expect(
      updateFocusTest({ goalId: crypto.randomUUID(), input: { sessionQuestions: "paused" } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
