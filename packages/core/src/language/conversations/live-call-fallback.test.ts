import {
  closeGeminiLiveSession,
  connectGeminiLiveSession,
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  isGptLiveAvailable,
  isGptLiveSessionOn,
  recordGptLiveUsage,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { LIVE_CONVERSATION_MODELS } from "@zoonk/ai/tasks/live-calls/live-conversation-models";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession, mockSiteSession } from "../../_test-utils/mock-session";
import { geminiLive } from "../../live-calls/_utils/gemini-live-provider";
import { gptLive } from "../../live-calls/_utils/gpt-live-provider";
import { type LiveCallProvider } from "../../live-calls/_utils/live-call-provider";
import { getProvidersFor } from "../../live-calls/_utils/live-call-providers";
import { endLiveCall } from "../../live-calls/end-live-call";
import {
  getGeminiLiveCostMicros,
  getGptLiveCostMicros,
  getLiveCallReservationMicros,
} from "../../live-calls/live-call-limits";
import { watchLiveCall } from "../../live-calls/watch-live-call";
import { anotherLiveConversation, liveCallFixture } from "./_test-utils/live-call-fixture";
import { connectLanguageConversation } from "./connect-language-conversation";
import { redeemLanguageCallSdp } from "./redeem-language-call-sdp";

const GEMINI = "google/gemini-live-1";
const GPT = "openai/gpt-live-1.1";
const GEMINI_FIRST = [geminiLive, gptLive];
const GPT_FIRST = [gptLive, geminiLive];

async function reserve(conversationId: string, providers: readonly LiveCallProvider[]) {
  const result = await connectLanguageConversation({
    conversationId,
    providers,
    scheduleDeadline: async () => null,
  });

  if (result.status !== "ready") {
    throw new Error(`Expected a reservation, got ${result.status}`);
  }

  return result.setup.connectionId;
}

async function call(providers: readonly LiveCallProvider[] = GEMINI_FIRST) {
  const { conversation, user } = await liveCallFixture({ minutes: 2 });
  mockSession(user.id);
  const connectionId = await reserve(conversation.id, providers);

  const offer = () =>
    redeemLanguageCallSdp({
      connectionId,
      conversationId: conversation.id,
      input: { sdp: "test-offer" },
      providers,
    });

  return { connectionId, conversation, offer, user };
}

function connection(id: string) {
  return db.query.liveCallConnections.findFirst({ where: { id } }).then(foundRow);
}

function geminiIsDown() {
  vi.mocked(createGeminiLiveSession).mockRejectedValue(new Error("Google refused the call (503)"));
}

describe("a live call's fallback", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(new Date("2031-01-02T12:00:00Z"));
  });

  it("follows the order of the models list, so swapping two lines changes the default", () => {
    expect(getProvidersFor("language").map((provider) => provider.model)).toStrictEqual([
      ...LIVE_CONVERSATION_MODELS,
    ]);
  });

  it("answers with the first model, and never asks the second", async () => {
    const { connectionId, conversation, offer } = await call();

    await expect(offer()).resolves.toMatchObject({ protocol: "gemini-live", status: "ready" });

    await expect(connection(connectionId)).resolves.toMatchObject({
      liveModel: GEMINI,
      state: "live",
    });

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversation.id } }).then(foundRow),
    ).resolves.toMatchObject({ liveModel: GEMINI });

    expect(createGptLiveSession).not.toHaveBeenCalled();
  });

  it.each([
    { fail: () => geminiIsDown(), when: "it can't make the session" },
    {
      fail: () => vi.mocked(connectGeminiLiveSession).mockRejectedValue(new Error("502")),
      when: "it made the session and then can't answer the offer",
    },
  ])("gives the same offer to the second model when $when", async ({ fail }) => {
    const { connectionId, conversation, offer, user } = await call();
    fail();

    const answer = await offer();

    expect(answer).toMatchObject({ protocol: "gpt-live", sdp: "test-answer", status: "ready" });

    expect(vi.mocked(createGptLiveSession).mock.lastCall?.[0]).toMatchObject({
      instructions: expect.stringContaining("Delegation policy:"),
      sdp: "test-offer",
    });

    const row = await connection(connectionId);

    expect(row).toMatchObject({ liveModel: GPT, startedAt: new Date(), state: "live" });
    expect(row.providerSessionId).toMatch(/^gpt-/u);

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversation.id } }).then(foundRow),
    ).resolves.toMatchObject({ liveModel: GPT });

    // One reservation, and the learner pays for the time they were on, at the price of who took it.
    vi.setSystemTime(new Date(Date.now() + 60 * MS_PER_SECOND));
    vi.mocked(hangUpGptLiveSession).mockResolvedValue("hungUp");
    await endLiveCall({ connectionId, reason: "learner" });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ costMicros: getGptLiveCostMicros(60), seconds: 60 }]);
  });

  it("reserves enough for whichever model takes the call", async () => {
    const { connectionId } = await call();

    await expect(connection(connectionId)).resolves.toMatchObject({
      costMicros: getLiveCallReservationMicros(120),
    });

    expect(getLiveCallReservationMicros(120)).toBeGreaterThanOrEqual(
      Math.max(getGptLiveCostMicros(165), getGeminiLiveCostMicros(165)),
    );
  });

  it("starts on the second model without a key for the first", async () => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const { offer } = await call();

    await expect(offer()).resolves.toMatchObject({ protocol: "gpt-live", status: "ready" });
    expect(createGeminiLiveSession).not.toHaveBeenCalled();
  });

  it("works the other way around: GPT-Live first, Gemini Live when it fails", async () => {
    const { connectionId, offer } = await call(GPT_FIRST);
    vi.mocked(createGptLiveSession).mockRejectedValue(new Error("OpenAI is down (500)"));

    await expect(offer()).resolves.toMatchObject({ protocol: "gemini-live", status: "ready" });

    await expect(connection(connectionId)).resolves.toMatchObject({
      liveModel: GEMINI,
      state: "live",
    });

    expect(recordGptLiveUsage).not.toHaveBeenCalled();
  });

  it("records what a start that never answered may have cost, without charging the learner", async () => {
    const { offer, user } = await call(GPT_FIRST);

    vi.mocked(createGptLiveSession).mockRejectedValue(
      new DOMException("The operation timed out.", "TimeoutError"),
    );

    await offer();

    expect(recordGptLiveUsage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ seconds: 28 }),
    );

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ costMicros: getLiveCallReservationMicros(120) }]);
  });

  it("fails the start once, free for the learner, when no model can take it", async () => {
    const { connectionId, offer, user } = await call();
    geminiIsDown();
    vi.mocked(createGptLiveSession).mockRejectedValue(new Error("OpenAI is down (500)"));

    await expect(offer()).resolves.toMatchObject({ status: "retryable" });
    await expect(connection(connectionId)).resolves.toMatchObject({ state: "ended" });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ seconds: 0 }]);
  });

  it.each([
    { order: "first", providers: GPT_FIRST },
    { order: "last", providers: GEMINI_FIRST },
  ])(
    "records once, and never charges, a GPT-Live session nobody joined because the learner ended the call, tried $order",
    async ({ providers }) => {
      const { connectionId, offer, user } = await call(providers);
      vi.mocked(createGeminiLiveSession).mockRejectedValue(new Error("Google is down (503)"));

      vi.mocked(createGptLiveSession).mockImplementation(async () => {
        await endLiveCall({ connectionId, reason: "learner" });
        return { sdp: "test-answer", sessionId: "gpt-unwanted" };
      });

      await expect(offer()).resolves.toStrictEqual({ status: "previousConnectionClosing" });

      expect(hangUpGptLiveSession).toHaveBeenCalledExactlyOnceWith("gpt-unwanted");
      expect(recordGptLiveUsage).toHaveBeenCalledOnce();

      const row = await connection(connectionId);

      // No session on the row, so it opens no talk window and uses up no checkpoint.
      expect(row).toMatchObject({ costMicros: 0, providerSessionId: null, startedAt: null });

      await expect(
        db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
      ).resolves.toMatchObject([{ costMicros: 0, seconds: 0 }]);
    },
  );

  it("doesn't hand over a call the learner ended while Google was still answering", async () => {
    const { connectionId, conversation, offer } = await call();
    const connecting = Promise.withResolvers<string>();
    const closing = Promise.withResolvers<"ended">();
    vi.mocked(connectGeminiLiveSession).mockReturnValue(connecting.promise);
    vi.mocked(closeGeminiLiveSession).mockReturnValue(closing.promise);

    const starting = offer();
    await vi.waitFor(() => expect(connectGeminiLiveSession).toHaveBeenCalledOnce());
    const ending = endLiveCall({ connectionId, reason: "learner" });
    await vi.waitFor(() => expect(closeGeminiLiveSession).toHaveBeenCalledOnce());
    connecting.reject(new Error("Google can't answer the offer (502)"));

    await expect(starting).resolves.toStrictEqual({ status: "previousConnectionClosing" });

    closing.resolve("ended");
    await ending;

    expect(createGptLiveSession).not.toHaveBeenCalled();

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversation.id } }).then(foundRow),
    ).resolves.toMatchObject({ startedAt: null });
  });

  it("drops an answer from the first model that comes after the second took over", async () => {
    const { connectionId, offer } = await call();
    const late = Promise.withResolvers<boolean>();
    const saves: Promise<boolean>[] = [];

    // Its request was given up on, yet Google made the session and says so later.
    const open = vi.spyOn(geminiLive, "open").mockImplementation((_call, start) => {
      saves.push(late.promise.then(() => start.save("late-session")));
      return Promise.reject(new DOMException("The operation timed out.", "TimeoutError"));
    });

    onTestFinished(() => open.mockRestore());

    await expect(offer()).resolves.toMatchObject({ protocol: "gpt-live", status: "ready" });

    late.resolve(true);

    await expect(Promise.all(saves)).resolves.toStrictEqual([false]);

    const row = await connection(connectionId);

    expect(row).toMatchObject({ liveModel: GPT, state: "live" });
    expect(row.providerSessionId).toMatch(/^gpt-/u);
    await expect(offer()).resolves.toStrictEqual({ status: "connectionUsed" });
  });

  it("asks before hanging up a GPT-Live call in another conversation, unless its app vanished", async () => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const { connectionId, conversation, offer, user } = await call();
    await offer();
    const other = await anotherLiveConversation({ userId: user.id });

    const start = () =>
      connectLanguageConversation({ conversationId: other.id, scheduleDeadline: async () => null });

    vi.mocked(isGptLiveSessionOn).mockResolvedValue(true);

    await expect(start()).resolves.toStrictEqual({
      connectionId,
      conversationId: conversation.id,
      status: "callInProgress",
    });

    expect(hangUpGptLiveSession).not.toHaveBeenCalled();

    vi.mocked(isGptLiveSessionOn).mockResolvedValue(false);
    vi.mocked(hangUpGptLiveSession).mockResolvedValue("alreadyEnded");

    await expect(start()).resolves.toMatchObject({ status: "ready" });
  });

  it("leaves a call alone that's still starting in another tab, whichever model takes it", async () => {
    const { connectionId, offer, user } = await call();
    const other = await anotherLiveConversation({ userId: user.id });
    const connecting = Promise.withResolvers<string>();
    vi.mocked(connectGeminiLiveSession).mockReturnValue(connecting.promise);

    const starting = offer();
    await vi.waitFor(() => expect(connectGeminiLiveSession).toHaveBeenCalledOnce());

    await expect(
      connectLanguageConversation({ conversationId: other.id, scheduleDeadline: async () => null }),
    ).resolves.toMatchObject({ connectionId, status: "callInProgress" });

    connecting.reject(new Error("Google can't answer the offer (502)"));

    await expect(starting).resolves.toMatchObject({ protocol: "gpt-live", status: "ready" });
    await expect(connection(connectionId)).resolves.toMatchObject({ state: "live" });
  });

  it("keeps a vanished GPT-Live call free when OpenAI can't say whether it's on", async () => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const { connectionId, offer, user } = await call();
    await offer();
    const other = await anotherLiveConversation({ userId: user.id });
    vi.setSystemTime(new Date(Date.now() + 90 * MS_PER_SECOND));
    vi.mocked(isGptLiveSessionOn).mockRejectedValue(new Error("OpenAI is down (503)"));

    await expect(
      connectLanguageConversation({ conversationId: other.id, scheduleDeadline: async () => null }),
    ).resolves.toMatchObject({ status: "callInProgress" });

    vi.mocked(hangUpGptLiveSession).mockResolvedValue("alreadyEnded");
    await endLiveCall({ connectionId, reason: "deadline" });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ costMicros: getGptLiveCostMicros(90), seconds: 0 }]);
  });

  it("ends a call nobody is on, at the cost up to when somebody last was, and never for a check that failed", async () => {
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const { connectionId, offer, user } = await call();
    await offer();
    const startedAt = Date.now();

    const watchAt = (seconds: number, seenAt: Date | null) => {
      vi.setSystemTime(new Date(startedAt + seconds * MS_PER_SECOND));
      return watchLiveCall({ connectionId, seenAt });
    };

    vi.mocked(isGptLiveSessionOn).mockResolvedValueOnce(true);
    const { isOver, seenAt } = await watchAt(30, null);
    vi.mocked(isGptLiveSessionOn).mockRejectedValueOnce(new Error("OpenAI is down (503)"));
    const failed = await watchAt(45, seenAt);

    expect({ isOver, seenAt }).toStrictEqual({
      isOver: false,
      seenAt: new Date(startedAt + 30_000),
    });

    expect(failed).toMatchObject({ isOver: false, seenAt });
    expect(hangUpGptLiveSession).not.toHaveBeenCalled();

    vi.mocked(isGptLiveSessionOn).mockResolvedValue(false);
    vi.mocked(hangUpGptLiveSession).mockResolvedValue("alreadyEnded");

    await expect(watchAt(60, seenAt)).resolves.toMatchObject({ isOver: true });
    await expect(connection(connectionId)).resolves.toMatchObject({ state: "ended" });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ costMicros: getGptLiveCostMicros(30), seconds: 0 }]);
  });

  it("asks Google about a call only once its app had time to join, and takes no talk time for asking", async () => {
    const { connectionId, offer } = await call();
    await offer();
    const startedAt = Date.now();
    vi.setSystemTime(new Date(startedAt + 30 * MS_PER_SECOND));

    await expect(watchLiveCall({ connectionId, seenAt: null })).resolves.toMatchObject({
      isOver: false,
      seenAt: null,
    });

    expect(closeGeminiLiveSession).not.toHaveBeenCalled();

    vi.setSystemTime(new Date(startedAt + 75 * MS_PER_SECOND));
    vi.mocked(closeGeminiLiveSession).mockResolvedValueOnce("held");

    await expect(watchLiveCall({ connectionId, seenAt: null })).resolves.toMatchObject({
      isOver: false,
      seenAt: new Date(),
    });

    await expect(connection(connectionId)).resolves.toMatchObject({
      lastActiveAt: null,
      state: "live",
    });
  });

  it("answers on a company's site only for a call of a goal with that company", async () => {
    const { conversation, offer, user } = await call();
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;
    mockSiteSession({ organizationId, userId: user.id });

    await expect(offer()).resolves.toStrictEqual({ status: "notFound" });
    expect(createGeminiLiveSession).not.toHaveBeenCalled();

    const goal = await goalFixture({ organizationId, userId: user.id });

    await db
      .update(tables.languageConversations)
      .set({ goalId: goal.id })
      .where(eq(tables.languageConversations.id, conversation.id));

    await expect(offer()).resolves.toMatchObject({ protocol: "gemini-live", status: "ready" });
  });

  it("pauses calls only without any model to take them", async () => {
    vi.mocked(isGptLiveAvailable).mockReturnValue(false);
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
    const { conversation, user } = await liveCallFixture({ minutes: 2 });
    mockSession(user.id);

    await expect(
      connectLanguageConversation({
        conversationId: conversation.id,
        scheduleDeadline: async () => null,
      }),
    ).resolves.toStrictEqual({ status: "callsPaused" });
  });
});
