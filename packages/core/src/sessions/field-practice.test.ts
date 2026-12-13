import { prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { dailyReviewFixture, setPracticeFixture } from "./_test-utils/set-question-block";
import { readBlockPayload } from "./block-payload";

type Details = Record<string, string>;

const NURSE: Details = { field: "nursing", level: "none", purpose: "work", role: "ICU nurse" };

async function fieldDay({ details, due }: { details: Details; due: Date }) {
  const user = await userFixture();

  const { goal, planItems, skills } = await sessionGoalFixture({
    challengesDone: true,
    itemsPerSkill: 0,
    lessons: 1,
    userId: user.id,
  });

  const skillId = skills[0]?.id ?? "";

  const [general, secondGeneral, nursing, law] = await Promise.all(
    [null, null, "nursing", "law"].map((field) =>
      itemFixture({ content: choiceItemContent(), field, skillId }),
    ),
  );

  await Promise.all([
    prisma.planItem.update({ data: { status: "done" }, where: { id: planItems[0]?.id } }),
    prisma.goal.update({ data: { details }, where: { id: goal.id } }),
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
  };
}

describe("practice set in the learner's field", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the field's questions first, then general ones, and never another field's", async () => {
    const { goalId, ids } = await fieldDay({ details: NURSE, due: daysAgo(-10) });
    const practice = await setPracticeFixture(goalId);

    expect(readBlockPayload(practice).itemIds).toStrictEqual([ids.nursing, ...ids.general]);
  });

  it("opens a due capsule with the field's question before the general one", async () => {
    const { goalId, ids } = await fieldDay({ details: NURSE, due: daysAgo(1) });
    const { review } = await dailyReviewFixture(goalId);
    const capsuleItems = review.capsules.flatMap((capsule) => capsule.itemIds);

    expect(capsuleItems).toStrictEqual([ids.nursing, ...ids.general]);
    expect(capsuleItems).not.toContain(ids.law);
  });
});
