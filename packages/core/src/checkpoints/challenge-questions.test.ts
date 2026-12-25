import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { requestChallengeQuestions } from "./challenge-questions";

async function thinChallengeSetup({ done = true }: { done?: boolean } = {}) {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ itemsPerSkill: 1, lessons: 3, userId: user.id });
  const [first, second, third] = fixture.planItems;

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ position: 5, stage: 2 })
      .where(eq(tables.planItems.id, foundRow(third).id)),
    db
      .update(tables.planItems)
      .set({ status: done ? "done" : "todo" })
      .where(matching.planItems({ id: { in: [first?.id ?? "", second?.id ?? ""] } })),
  ]);

  const boss = await checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 2 });

  mockSession(user.id);

  return { ...fixture, boss, user };
}

function addQuestions({ count, skillId }: { count: number; skillId: string }) {
  return Promise.all(
    Array.from({ length: count }, () => itemFixture({ content: choiceItemContent(), skillId })),
  );
}

describe(requestChallengeQuestions, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is only the learner's own challenge", async () => {
    const { boss } = await thinChallengeSetup();

    mockSession(null);

    await expect(requestChallengeQuestions({ planItemId: boss.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const other = await userFixture();
    mockSession(other.id);

    await expect(requestChallengeQuestions({ planItemId: boss.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("writes what the fight lacks of its questions, spread over its stage's skills", async () => {
    const { boss, goal, skills, user } = await thinChallengeSetup();

    await expect(requestChallengeQuestions({ planItemId: boss.id })).resolves.toStrictEqual({
      analytics: { distinctId: user.id, goalId: goal.id, platform: null },
      key: expect.any(String),
      quickFormat: "multipleChoice",
      status: "start",
      writes: [
        { questionsPerSkill: 3, skillIds: [skills[0]?.id], target: 4 },
        { questionsPerSkill: 2, skillIds: [skills[1]?.id], target: 3 },
      ],
    });

    await Promise.all(
      skills.slice(0, 2).map((skill) => addQuestions({ count: 4, skillId: skill.id })),
    );

    await expect(requestChallengeQuestions({ planItemId: boss.id })).resolves.toStrictEqual({
      status: "ready",
    });
  });
});

describe(requestChallengeQuestions, () => {
  it("counts a challenge's writing once, however many ask for it at once", async () => {
    const { boss, user } = await thinChallengeSetup();

    const requests = await Promise.all([
      requestChallengeQuestions({ planItemId: boss.id }),
      requestChallengeQuestions({ planItemId: boss.id }),
      requestChallengeQuestions({ planItemId: boss.id }),
    ]);

    const keys = requests.map((request) => {
      if (request.status !== "start") {
        throw new Error(`Expected a write, got ${request.status}`);
      }

      return request.key;
    });

    expect(new Set(keys).size).toBe(1);

    await expect(
      db.query.usageRecords.findMany({ columns: { targetId: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ targetId: boss.id }]);
  });
});
