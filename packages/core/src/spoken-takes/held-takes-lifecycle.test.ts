import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { AUDIO, SENTENCE, sayInLesson, spokenLesson } from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { shareDisputedTake } from "./share-disputed-take";

const MISSED = "How much is the hent?";

async function learnerInLesson({ count = 1 } = {}) {
  const [user, { lesson, steps }] = await Promise.all([userFixture(), spokenLesson(count)]);

  mockSession(user.id);
  await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

  const [first, second] = steps;
  assert(first);

  const take = { attemptId: crypto.randomUUID(), heard: MISSED, stepId: first.id };
  const grade = await sayInLesson(take);

  expect(grade.disputeId).toBe(grade.attemptId);

  return { grade, second, take, user };
}

describe("held take lifecycle", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("a cached lesson grade no longer offers a counted take for dispute", async () => {
    const { grade, second, take } = await learnerInLesson({ count: 2 });
    assert(second);
    await sayInLesson({ heard: SENTENCE, stepId: second.id });

    await expect(disputeSpokenTake({ takeId: grade.attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await expect(sayInLesson(take)).resolves.toMatchObject({
      attemptId: grade.attemptId,
      disputeId: null,
    });
  });

  it("an expired recording is never requested from the learner", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    const { grade } = await learnerInLesson();
    const takeId = grade.attemptId;
    await disputeSpokenTake({ takeId });

    await prisma.spokenTake.update({
      data: { disputedAt: new Date(Date.now() - 91 * MS_PER_DAY) },
      where: { id: takeId },
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(disputeSpokenTake({ takeId })).resolves.toStrictEqual({
      recording: "notWanted",
      status: "disputed",
    });
  });
});
