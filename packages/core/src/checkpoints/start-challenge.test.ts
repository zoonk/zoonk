import { db, eq, foundRow, tables } from "@zoonk/db";
import { layOutPlanFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  SESSION_TODAY,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { toBlockPayload } from "../sessions/block-payload";
import { startChallenge } from "./start-challenge";

async function challengeSetup({
  language = false,
  reason,
}: {
  language?: boolean;
  reason: "challenge" | "lessons";
}) {
  const user = await userFixture();

  const { goal, plan, planItems } = await sessionGoalFixture({
    goal: { kind: language ? "language" : "learn" },
    itemsPerSkill: 0,
    lessons: 1,
    userId: user.id,
  });

  const [session, challenge] = await Promise.all([
    studySessionFixture({
      goalId: goal.id,
      localDate: SESSION_TODAY,
      missions: [],
      userId: user.id,
    }),
    planItemFixture({ kind: "boss", planId: plan.id, position: 1 }),
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, foundRow(planItems[0]).id))
      .returning()
      .then(foundRow),
  ]);

  await layOutPlanFixture(plan.id);

  const checkpoint = {
    kind: "boss",
    mock: false,
    passMark: 0,
    rematch: false,
    stage: 1,
    timeLimitMinutes: null,
  } as const;

  const [earlier, block] = await Promise.all([
    studySessionBlockFixture({
      kind: reason === "lessons" ? "learn" : "checkpoint",
      payload: toBlockPayload({ checkpoint: reason === "lessons" ? null : checkpoint }),
      position: 0,
      sessionId: session.id,
    }),
    studySessionBlockFixture({
      kind: "checkpoint",
      payload: toBlockPayload({ checkpoint, planItemId: challenge.id }),
      position: 1,
      sessionId: session.id,
    }),
  ]);

  mockSession(user.id);

  return { block, challenge, earlier, session, user };
}

describe("starting a challenge directly", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not refuse a later challenge because an earlier one is pending", async () => {
    const { challenge } = await challengeSetup({ reason: "challenge" });

    await expect(startChallenge({ input: {}, planItemId: challenge.id })).resolves.toStrictEqual({
      status: "questionsNeeded",
    });
  });
});
