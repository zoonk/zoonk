import { db, eq, foundRow, tables } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestCalls,
  connectTestCall,
  reserveTestCall,
  testCallCompletionInput,
} from "../../_test-utils/connect-test-call";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { reviewRunsInline } from "../../_test-utils/review-runs";
import { getChallenge } from "../../checkpoints/get-challenge";
import { getAllowance } from "../../entitlements/get-allowance";
import { startedLiveCalls } from "./_test-utils/started-live-calls";
import { completeLanguageConversation } from "./complete-language-conversation";
import { getLanguageConversation } from "./get-language-conversation";
import {
  openLanguageCheckpointCall,
  startLanguageConversation,
} from "./start-language-conversation";

async function reachedChallenge() {
  const setup = await languageGoalFixture();
  const { goal, plan, renting, user } = setup;

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(eq(tables.planItems.planId, plan.id));

  const [item, session] = await Promise.all([
    planItemFixture({ kind: "boss", planId: plan.id, position: 10, stage: 2 }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    db
      .insert(tables.languageSkillLevels)
      .values({ language: "en", score: 4, skill: "speaking", startScore: 4, userId: user.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.conversationScenarios)
      .values({
        chapterId: renting.id,
        content: RENTING_SCENARIO,
        level: "C1",
        model: "test",
        promptVersion: "test",
        runId: "test",
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
      .returning()
      .then(foundRow),
  ]);

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: {
      checkpoint: {
        kind: "boss",
        mock: false,
        passMark: 0,
        rematch: false,
        timeLimitMinutes: null,
      },
      planItemId: item.id,
    },
    sessionId: session.id,
  });

  mockSession(user.id);
  const started = await startLanguageConversation({ blockId: block.id, kind: "checkpoint" });

  if (started.status !== "ready") {
    throw new Error(`Challenge did not start: ${started.status}`);
  }

  return { ...setup, block, conversationId: started.conversationId, item };
}

describe("Plus challenge call quota", () => {
  beforeEach(async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));
  });

  afterEach(cleanupTestCalls);

  it("keeps completed challenge feedback readable after Plus lapses", async () => {
    const { block, conversationId, item, user } = await reachedChallenge();
    await connectTestCall(conversationId);
    vi.setSystemTime(new Date(Date.now() + 180_000));

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, { spokenSeconds: 180, turns: [] }),
      runs: reviewRunsInline,
    });

    await expect(getLanguageConversation(conversationId)).resolves.toMatchObject({
      conversation: { locked: false, result: expect.any(Object), status: "completed" },
      status: "ready",
    });

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, user.id));

    await expect(openLanguageCheckpointCall(block.id)).resolves.toStrictEqual({
      conversationId,
      status: "ready",
    });

    await expect(
      completeLanguageConversation({
        conversationId,
        input: testCallCompletionInput(conversationId, { spokenSeconds: 180, turns: [] }),
        runs: reviewRunsInline,
      }),
    ).resolves.toMatchObject({
      conversation: { locked: true, result: expect.any(Object), status: "completed" },
      status: "completed",
    });

    await expect(getLanguageConversation(conversationId)).resolves.toMatchObject({
      conversation: { locked: true, result: expect.any(Object), status: "completed" },
      status: "ready",
    });

    await expect(getChallenge({ input: {}, planItemId: item.id })).resolves.toMatchObject({
      challenge: { locked: false, status: "done" },
      status: "ready",
    });
  });

  it("returns the Plus lock immediately when Plus lapses during a challenge call", async () => {
    const { conversationId, user } = await reachedChallenge();
    await connectTestCall(conversationId);

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, user.id));

    await expect(
      completeLanguageConversation({
        conversationId,
        input: testCallCompletionInput(conversationId, { spokenSeconds: 0, turns: [] }),
        runs: reviewRunsInline,
      }),
    ).resolves.toMatchObject({
      conversation: { locked: true, result: { brainPower: 0 }, status: "completed" },
      status: "completed",
    });
  });

  it("keeps a started challenge call open but refuses to connect it after Plus lapses", async () => {
    const { block, conversationId, user } = await reachedChallenge();

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, user.id));

    await expect(openLanguageCheckpointCall(block.id)).resolves.toStrictEqual({
      conversationId,
      status: "ready",
    });

    await expect(reserveTestCall(conversationId)).resolves.toStrictEqual({
      status: "plusRequired",
    });

    expect(startedLiveCalls()).toStrictEqual([]);

    await expect(getAllowance()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: "conversation", usedToday: 0 }),
      ]),
    });
  });

  it("leaves Plus call metering and limits unchanged", async () => {
    const { conversationId, user } = await reachedChallenge();

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      setup: { talkSeconds: 180 },
      status: "ready",
    });

    await expect(getAllowance()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: "conversation", usedToday: 180 }),
      ]),
      tier: "plus",
    });

    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 1200, userId: user.id });

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      limit: { resource: "callSeconds", tier: "plus" },
      status: "limitReached",
    });
  });
});
