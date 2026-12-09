import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it } from "vitest";
import { PLAN_SHOWN, examTestGoalFixture } from "../_test-utils/exam-test-goal";
import { settleFocusTestAfterSession } from "./_utils/settle-focus-test";
import { readFocusTestRecord } from "./focus-test-state";

const SUBJECTS = [
  { name: "Português", questions: 8 },
  { name: "Direito Administrativo", questions: 12 },
  { name: "Informática", questions: 4 },
];

async function setup() {
  const fixture = await examTestGoalFixture({ goal: PLAN_SHOWN, subjects: SUBJECTS });
  const { items, subjectOf, user } = fixture;
  const asked = items.find((item) => subjectOf(item.skillId) === "Direito Administrativo");

  // A sitting's answer: the heaviest subject is the only one asked so far.
  await attemptFixture({
    isPlacement: true,
    itemId: asked?.id ?? "",
    skillId: asked?.skillId ?? "",
    userId: user.id,
  });

  return fixture;
}

describe("the Focus test after a session", () => {
  it("settles the test when a session that asked its questions ends, and only then", async () => {
    const { goal, items, user } = await setup();

    const [asking, plain] = await Promise.all([
      studySessionFixture({ goalId: goal.id, localDate: new Date("2030-01-05"), userId: user.id }),
      studySessionFixture({ goalId: goal.id, localDate: new Date("2030-01-06"), userId: user.id }),
    ]);

    const readSummary = async () =>
      readFocusTestRecord(await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }))
        ?.summary ?? null;

    await settleFocusTestAfterSession({ goalId: goal.id, sessionId: plain.id, userId: user.id });

    await expect(readSummary()).resolves.toBeNull();

    await attemptFixture({
      isPlacement: true,
      itemId: items[0]?.id ?? "",
      skillId: items[0]?.skillId ?? "",
      studySessionId: asking.id,
      userId: user.id,
    });

    await settleFocusTestAfterSession({ goalId: goal.id, sessionId: asking.id, userId: user.id });

    await expect(readSummary()).resolves.toMatchObject({
      asked: 2,
      offerQuestions: 10,
      total: 3,
      unasked: 1,
    });
  });
});
