import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { SENTENCE, sayInLesson, spokenLesson } from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";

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
});
