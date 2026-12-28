import { db, eq, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { blockPracticeFixture, dailyReviewFixture } from "./_test-utils/block-questions";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  practiceGoalFixture,
  skillQuestionsFixture,
} from "./_test-utils/session-goal";
import { readBlockPayload } from "./block-payload";

type Details = Record<string, string>;

const NURSE: Details = { field: "nursing", level: "none", purpose: "work", role: "ICU nurse" };

async function fieldDay({ details, due }: { details: Details; due: Date }) {
  const { goal, planItems, skillId, user } = await practiceGoalFixture();

  const [general, secondGeneral, nursing, law] = await Promise.all(
    [null, null, "nursing", "law"].map((field) =>
      itemFixture({ content: choiceItemContent(), field, skillId }),
    ),
  );

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, foundRow(planItems[0]).id)),
    db.update(tables.goals).set({ details }).where(eq(tables.goals.id, goal.id)),
    dueSkillFixture({ due, skillId, userId: user.id }),
  ]);

  mockSession(user.id);

  return {
    goalId: goal.id,
    ids: {
      general: [general, secondGeneral].map((item) => item?.id ?? "").toSorted(),
      law: law?.id,
      nursing: nursing?.id,
    },
    skillId,
  };
}

describe("practice set in the learner's field", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  it("asks the field's questions first, then general ones, and never another field's", async () => {
    const { goalId, ids } = await fieldDay({ details: NURSE, due: daysAgo(-10) });
    const practice = await blockPracticeFixture(goalId);

    expect(readBlockPayload(practice).itemIds).toStrictEqual([ids.nursing, ...ids.general]);
  });

  it("opens a due capsule with the field's question before the general one", async () => {
    const { goalId, ids, skillId } = await fieldDay({ details: NURSE, due: daysAgo(1) });
    await skillQuestionsFixture(skillId);
    const { review } = await dailyReviewFixture(goalId);
    const capsuleItems = review.capsules.flatMap((capsule) => capsule.itemIds);

    expect(capsuleItems[0]).toBe(ids.nursing);
    expect(capsuleItems).not.toContain(ids.law);
  });
});
