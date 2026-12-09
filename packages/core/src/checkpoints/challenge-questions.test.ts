import { prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  SESSION_TODAY,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { requestChallengeQuestions } from "./challenge-questions";

async function thinChallengeSetup({
  done = true,
  scheduledFor = SESSION_TODAY,
}: { done?: boolean; scheduledFor?: Date | null } = {}) {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ itemsPerSkill: 1, lessons: 3, userId: user.id });
  const [first, second, third] = fixture.planItems;

  await Promise.all([
    prisma.planItem.update({ data: { phase: 1, position: 5 }, where: { id: third?.id } }),
    prisma.planItem.updateMany({
      data: { status: done ? "done" : "todo" },
      where: { id: { in: [first?.id ?? "", second?.id ?? ""] } },
    }),
  ]);

  const boss = await checkpointItemFixture({
    kind: "boss",
    planId: fixture.plan.id,
    position: 2,
    scheduledFor,
  });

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

  it("writes what the challenge lacks of its ten questions, spread over its phase's skills", async () => {
    const { boss, goal, skills, user } = await thinChallengeSetup();

    await expect(requestChallengeQuestions({ planItemId: boss.id })).resolves.toStrictEqual({
      analytics: { distinctId: user.id, goalId: goal.id, platform: null },
      key: expect.any(String),
      quickFormat: "multipleChoice",
      status: "start",
      writes: [{ questionsPerSkill: 4, skillIds: [skills[0]?.id, skills[1]?.id], target: 5 }],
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
      prisma.usageRecord.findMany({ select: { targetId: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ targetId: boss.id }]);
  });
});
