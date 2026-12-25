import { setTimeout as delay } from "node:timers/promises";
import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import {
  closeGeminiLiveSession,
  connectGeminiLiveSession,
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import {
  createGptLiveSession,
  isGptLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { db, eq, foundRow, matching, sum, tables } from "@zoonk/db";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { getCallMonthlyBudgetMicros, getDailySpendBudgetMicros } from "../../entitlements/limits";
import { geminiLive } from "../../live-calls/_utils/gemini-live-provider";
import { type ConversationTurn } from "../../live-calls/conversation-turn-contract";
import { endLiveCall } from "../../live-calls/end-live-call";
import {
  LIVE_CALL_WRAP_UP_SECONDS,
  getGeminiLiveCostMicros,
  getLiveCallReservationMicros,
} from "../../live-calls/live-call-limits";
import {
  anotherLiveConversation,
  liveCallFixture,
  liveCallHistoryFixture,
} from "./_test-utils/live-call-fixture";
import { checkLanguageConversationObjectives } from "./check-language-conversation-objectives";
import { connectLanguageConversation } from "./connect-language-conversation";
import { type LanguageConversationSetup } from "./conversation-contract";
import { endLanguageConversationConnection } from "./end-language-conversation-connection";
import { connectGptLiveCall, redeemGptLiveSdp } from "./gpt-live/gpt-live-calls";
import { redeemLanguageCallSdp } from "./redeem-language-call-sdp";
import { startLanguageConversation } from "./start-language-conversation";

const TWO_MINUTES = 120;
const WRAP_UP = LIVE_CALL_WRAP_UP_SECONDS;
const DAY_SECONDS = 24 * 60 * 60;
const LONGEST_CONNECTION_SECONDS = 62 * 60;

function advance(seconds: number) {
  vi.setSystemTime(new Date(Date.now() + seconds * MS_PER_SECOND));
}

async function learner(options: Parameters<typeof liveCallFixture>[0] = {}) {
  const fixture = await liveCallFixture({ minutes: 2, ...options });
  mockSession(fixture.user.id);
  return fixture;
}

function reserve(conversationId: string) {
  return connectLanguageConversation({ conversationId, scheduleDeadline: async () => null });
}

async function reserved(conversationId: string): Promise<LanguageConversationSetup> {
  const result = await reserve(conversationId);

  if (result.status !== "ready") {
    throw new Error(`Expected a reservation, got ${result.status}`);
  }

  return result.setup;
}

function offer(
  { connectionId }: LanguageConversationSetup,
  conversationId: string,
  turns?: ConversationTurn[],
) {
  return redeemLanguageCallSdp({
    connectionId,
    conversationId,
    input: { sdp: "test-offer", turns },
  });
}

const CALL_SO_FAR: ConversationTurn[] = [
  { speaker: "character", text: "Hi, this is Sarah. How can I help?" },
  { speaker: "learner", text: "Is the apartment still available?" },
];

const EARLIER_CALL: ConversationTurn[] = [
  ...CALL_SO_FAR,
  { speaker: "character", text: "It is. Would you like to see it?" },
  { speaker: "learner", text: "Can I see it on Saturday?" },
];

const NEW_TURNS: ConversationTurn[] = [
  { speaker: "character", text: "Hi, this is Sarah again. How can I help?" },
  { speaker: "learner", text: "How much is the deposit?" },
];

function lastCreation() {
  return vi.mocked(createGeminiLiveSession).mock.lastCall?.[0];
}

function checkGoodbye(
  { connectionId }: LanguageConversationSetup,
  conversationId: string,
  turns: ConversationTurn[],
) {
  return checkLanguageConversationObjectives({ conversationId, input: { connectionId, turns } });
}

function lastCheckedTurns() {
  return vi.mocked(checkCallGoodbye).mock.lastCall?.[0].turns;
}

async function live(conversationId: string): Promise<LanguageConversationSetup> {
  const setup = await reserved(conversationId);

  await expect(offer(setup, conversationId)).resolves.toMatchObject({ status: "ready" });

  return setup;
}

function connection(id: string) {
  return db.query.liveCallConnections.findFirst({ where: { id } }).then(foundRow);
}

function usage({ connectionId, userId }: { connectionId: string; userId: string }) {
  return db.query.usageRecords
    .findFirst({ where: { kind: "conversation", targetId: connectionId, userId } })
    .then(foundRow);
}

function noGoodbye() {
  vi.mocked(checkCallGoodbye).mockResolvedValueOnce({
    data: { goodbye: false },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "v-test",
      provider: "openai",
      requestedModel: "openai/gpt-6-luna",
      runId: "run-test",
      usage: {},
    },
    systemPrompt: "",
    usage: undefined as never,
    userPrompt: "",
  });
}

function hangUp({ connectionId }: LanguageConversationSetup, conversationId: string) {
  return endLanguageConversationConnection({ connectionId, conversationId });
}

/** Connects, talks through the talk time and its wrap-up, and hangs up at the hard stop. */
async function runWholeCall(conversationId: string): Promise<LanguageConversationSetup> {
  const setup = await live(conversationId);
  advance(setup.seconds);
  await hangUp(setup, conversationId);
  return setup;
}

async function callSecondsUsed(userId: string): Promise<number | null> {
  const [used] = await db
    .select({ seconds: sum(tables.usageRecords.seconds).mapWith(Number) })
    .from(tables.usageRecords)
    .where(matching.usageRecords({ kind: "conversation", userId }));

  return used?.seconds ?? null;
}

async function costMicrosSpent(userId: string): Promise<number | null> {
  const [spent] = await db
    .select({ costMicros: sum(tables.usageRecords.costMicros).mapWith(Number) })
    .from(tables.usageRecords)
    .where(eq(tables.usageRecords.userId, userId));

  return spent?.costMicros ?? null;
}

function pendingCreation() {
  const creation = Promise.withResolvers<string>();
  vi.mocked(createGeminiLiveSession).mockReturnValueOnce(creation.promise);
  return creation;
}

describe("live calls", () => {
  beforeEach(async () => {
    freezeClock();
    vi.setSystemTime(new Date("2031-01-02T12:00:00Z"));
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(true);
    // One provider here; `live-call-fallback.test.ts` has both.
    vi.mocked(isGptLiveAvailable).mockReturnValue(false);
    vi.mocked(closeGeminiLiveSession).mockReset().mockResolvedValue("ended");
    vi.mocked(connectGeminiLiveSession).mockReset().mockResolvedValue("test-answer");

    vi.mocked(createGeminiLiveSession)
      .mockReset()
      .mockImplementation(async () => `session-${crypto.randomUUID()}`);
  });

  it.each([
    { greeting: "Dobar dan", rule: "captions in Latin letters", script: "Latn" },
    { greeting: "Добар дан", rule: "in Cyrillic", script: "Cyrl" },
  ] as const)(
    "creates a Serbian session for a $script reader",
    async ({ greeting, rule, script }) => {
      const { conversation, user } = await learner();

      await Promise.all([
        db
          .update(tables.languageConversations)
          .set({
            scenario: { ...RENTING_SCENARIO, openingLine: "Добар дан" },
            targetLanguage: "sr",
          })
          .where(eq(tables.languageConversations.id, conversation.id)),
        db
          .insert(tables.learnerLanguages)
          .values({ language: "sr", readingScript: script, userId: user.id }),
      ]);

      const setup = await live(conversation.id);

      expect(setup.script.cues.opening).toContain(greeting);
      expect(lastCreation()?.instructions).toContain(rule);
    },
  );

  it("[1] admits a whole call while any of today's call time is left, with a wrap-up it never counts, and refuses the next one", async () => {
    const { conversation, user } = await learner();
    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 80, userId: user.id });

    const setup = await live(conversation.id);
    const row = await connection(setup.connectionId);

    expect(setup).toMatchObject({ seconds: TWO_MINUTES + WRAP_UP, talkSeconds: TWO_MINUTES });
    expect(row.heldSeconds).toBe(TWO_MINUTES);

    expect(row.deadlineAt.getTime() - row.createdAt.getTime()).toBe(
      (TWO_MINUTES + WRAP_UP) * MS_PER_SECOND,
    );

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({
      costMicros: getLiveCallReservationMicros(TWO_MINUTES),
      seconds: TWO_MINUTES,
    });

    advance(TWO_MINUTES + WRAP_UP);
    await hangUp(setup, conversation.id);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: { limit: TWO_MINUTES, period: "day", resource: "callSeconds", tier: "free" },
      status: "limitReached",
    });

    await expect(callSecondsUsed(user.id)).resolves.toBe(80 + TWO_MINUTES);

    await expect(
      db.$count(tables.liveCallConnections, eq(tables.liveCallConnections.userId, user.id)),
    ).resolves.toBe(1);

    expect(createGeminiLiveSession).toHaveBeenCalledOnce();
  });

  it.each([
    { kind: "practice", pace: "conversation", roundMs: 22_000 },
    { kind: "examSpeaking", pace: "longTurns", roundMs: null },
  ] as const)(
    "waits for a thinking learner as a $kind call needs, and never cuts an exam's time for its goodbye",
    async (call) => {
      const { conversation } = await learner({ kind: call.kind, plus: true });
      const setup = await live(conversation.id);

      expect(lastCreation()?.pace).toBe(call.pace);
      expect(setup.script.wrapUp.roundMs).toBe(call.roundMs);
    },
  );

  it("gives a character the accent of the country the learner studies for, and an examiner the exam's own", async () => {
    const { conversation } = await learner({ kind: "examSpeaking", plus: true });

    await db
      .update(tables.languageConversations)
      .set({ targetRegion: "MX" })
      .where(eq(tables.languageConversations.id, conversation.id));

    await live(conversation.id);

    expect(lastCreation()?.voice.language).toBe("es-ES");

    const practice = await learner();

    await db
      .update(tables.languageConversations)
      .set({ targetRegion: "GB" })
      .where(eq(tables.languageConversations.id, practice.conversation.id));

    await live(practice.conversation.id);

    expect(lastCreation()?.voice.language).toBe("en-GB");
  });

  it("[1] refuses a free learner a practice length that comes with Plus, without a session", async () => {
    const { conversation, user } = await learner({ minutes: 5 });

    await expect(reserve(conversation.id)).resolves.toStrictEqual({ status: "plusRequired" });

    await expect(
      db.$count(tables.liveCallConnections, eq(tables.liveCallConnections.userId, user.id)),
    ).resolves.toBe(0);

    expect(createGeminiLiveSession).not.toHaveBeenCalled();
  });

  it("[1] lets a learner at the limit finish a dropped call: the reconnect holds what's left of its talk window, then the next start is refused", async () => {
    const { conversation, user } = await learner();
    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 80, userId: user.id });
    const first = await live(conversation.id);

    advance(47);
    const second = await live(conversation.id);

    expect(second).toMatchObject({
      seconds: TWO_MINUTES - 47 + WRAP_UP,
      talkSeconds: TWO_MINUTES - 47,
    });

    await expect(
      usage({ connectionId: second.connectionId, userId: user.id }),
    ).resolves.toMatchObject({
      costMicros: getLiveCallReservationMicros(TWO_MINUTES - 47),
      seconds: TWO_MINUTES - 47,
    });

    advance(second.seconds);
    await hangUp(second, conversation.id);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: { limit: TWO_MINUTES, period: "day", resource: "callSeconds", tier: "free" },
      status: "limitReached",
    });

    await expect(callSecondsUsed(user.id)).resolves.toBe(80 + TWO_MINUTES);
    expect(first.connectionId).not.toBe(second.connectionId);
  });

  it("[1] gives a practice reconnect only what's left of its talk window, continuing the call, and a new call once that's over", async () => {
    const { conversation } = await learner({ plus: true });
    const first = await live(conversation.id);

    advance(30);
    const reconnected = await live(conversation.id);
    advance(TWO_MINUTES - 30 + 1);
    const restarted = await reserved(conversation.id);

    expect([first, reconnected, restarted]).toMatchObject([
      { continuesCall: false, talkSeconds: TWO_MINUTES },
      { continuesCall: true, talkSeconds: TWO_MINUTES - 30 },
      { continuesCall: false, talkSeconds: TWO_MINUTES },
    ]);

    await expect(connection(reconnected.connectionId)).resolves.toMatchObject({
      continuesCall: true,
    });
  });

  it("[1] carries a reconnected call on from the turns sent with its offer, without the opening line", async () => {
    const { conversation } = await learner();
    await live(conversation.id);

    advance(30);
    const reconnected = await reserved(conversation.id);

    await expect(offer(reconnected, conversation.id, CALL_SO_FAR)).resolves.toMatchObject({
      status: "ready",
    });

    expect(reconnected.script.cues.opening).toContain("you got cut off");

    expect(lastCreation()).toMatchObject({
      instructions: expect.stringContaining("The call dropped and the learner called you back."),
      turns: CALL_SO_FAR,
    });

    expect(lastCreation()?.instructions).not.toContain("Start the conversation with this line");
  });

  it("[1] ignores turns sent with the offer of a call that starts anew", async () => {
    const { conversation } = await learner();
    const first = await reserved(conversation.id);

    await expect(offer(first, conversation.id, CALL_SO_FAR)).resolves.toMatchObject({
      status: "ready",
    });

    expect(first.script.cues.opening).toContain("Greet the caller now");

    expect(lastCreation()).toMatchObject({
      instructions: expect.stringContaining("Start the conversation with this line"),
      turns: [],
    });

    expect(lastCreation()?.instructions).not.toContain("The call dropped");
  });

  it("[1] checks for a goodbye in a call that starts over from its own first turn", async () => {
    const { conversation } = await learner({ plus: true });
    const first = await live(conversation.id);
    await checkGoodbye(first, conversation.id, EARLIER_CALL);
    advance(first.seconds);
    await endLiveCall({ connectionId: first.connectionId, reason: "deadline" });
    const second = await live(conversation.id);

    expect(second.continuesCall).toBe(false);

    await checkGoodbye(second, conversation.id, NEW_TURNS);

    expect(lastCheckedTurns()).toStrictEqual(NEW_TURNS);
  });

  it("[1] checks for a goodbye in a reconnect that kept none of the call so far, as after a reload, from its own first turn", async () => {
    const { conversation } = await learner();
    const first = await live(conversation.id);
    await checkGoodbye(first, conversation.id, EARLIER_CALL);
    advance(30);
    const reconnected = await live(conversation.id);

    expect(reconnected.continuesCall).toBe(true);

    await checkGoodbye(reconnected, conversation.id, NEW_TURNS);

    expect(lastCheckedTurns()).toStrictEqual(NEW_TURNS);
  });

  it("[1] opens no talk window for a call Google refused, so the next call is a new start", async () => {
    const { conversation, user } = await learner();
    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 80, userId: user.id });
    const refused = await reserved(conversation.id);

    vi.mocked(createGeminiLiveSession).mockRejectedValueOnce(
      new Error("Google refused the call (429)"),
    );

    await expect(offer(refused, conversation.id)).resolves.toStrictEqual({
      error: expect.any(Error),
      status: "retryable",
    });

    advance(30);

    await expect(reserved(conversation.id)).resolves.toMatchObject({
      continuesCall: false,
      talkSeconds: TWO_MINUTES,
    });

    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 40, userId: user.id });

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: { limit: TWO_MINUTES, period: "day", resource: "callSeconds", tier: "free" },
      status: "limitReached",
    });
  });

  it("[1] opens no talk window for a call v2.13.0's server recorded as started before it failed", async () => {
    const { conversation, user } = await learner();

    await liveCallHistoryFixture({
      conversationId: conversation.id,
      endReason: "failed",
      heldSeconds: TWO_MINUTES,
      startedAt: new Date(),
      userId: user.id,
    });

    await expect(reserved(conversation.id)).resolves.toMatchObject({
      continuesCall: false,
      talkSeconds: TWO_MINUTES,
    });
  });

  it("tells only GPT-Live never to delegate: Gemini Live has nothing to delegate to", async () => {
    const { conversation } = await learner();
    await live(conversation.id);

    expect(lastCreation()?.instructions).not.toContain("Delegation policy:");

    const other = await learner();
    vi.mocked(isGptLiveAvailable).mockReturnValue(true);

    const setup = await connectGptLiveCall({
      conversationId: other.conversation.id,
      scheduleDeadline: async () => null,
    });

    if (setup.status !== "ready") {
      throw new Error(`Expected a reservation, got ${setup.status}`);
    }

    await redeemGptLiveSdp({
      connectionId: setup.setup.connectionId,
      conversationId: other.conversation.id,
      input: { sdp: "test-offer" },
    });

    expect(vi.mocked(createGptLiveSession).mock.lastCall?.[0].instructions).toContain(
      "Delegation policy:",
    );
  });

  it("[1] keeps a talk window's end however many times, and at whatever fraction of a second, the call reconnects", async () => {
    const { conversation } = await learner({ kind: "checkpoint", plus: true });
    await live(conversation.id);

    advance(30.1);
    const second = await live(conversation.id);
    advance(30.1);
    const third = await live(conversation.id);
    advance(30.1);
    const fourth = await live(conversation.id);

    expect([second, third, fourth].map((setup) => setup.talkSeconds)).toStrictEqual([89, 59, 29]);
  });

  it("[1] keeps a checkpoint's first talk time on every reconnect, each with its own wrap-up, until that time is over", async () => {
    const { conversation } = await learner({ kind: "checkpoint", plus: true });
    const first = await live(conversation.id);

    advance(50);
    const second = await live(conversation.id);
    advance(40);
    const third = await reserved(conversation.id);

    expect([second, third]).toMatchObject([
      { seconds: TWO_MINUTES - 50 + WRAP_UP, talkSeconds: TWO_MINUTES - 50 },
      { seconds: TWO_MINUTES - 90 + WRAP_UP, talkSeconds: TWO_MINUTES - 90 },
    ]);

    expect(third.deadlineAt).toBe(first.deadlineAt);

    advance(30);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({ status: "conversationEnded" });
  });

  it("[1] charges the learner only the talk time, and the call's cost until Google says it's over", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);
    const { providerSessionId } = await connection(setup.connectionId);

    advance(TWO_MINUTES + WRAP_UP);

    vi.mocked(closeGeminiLiveSession).mockImplementationOnce(async () => {
      advance(20);
      return "ended";
    });

    await expect(hangUp(setup, conversation.id)).resolves.toStrictEqual({ status: "ended" });

    expect(closeGeminiLiveSession).toHaveBeenCalledExactlyOnceWith(providerSessionId);

    const costMicros = getGeminiLiveCostMicros(TWO_MINUTES + WRAP_UP + 20);

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros,
      endReason: "learner",
      state: "ended",
    });

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ costMicros, seconds: TWO_MINUTES });
  });

  it("[1] charges a call that connected late only the part of its talk time it was live, when it ends in the wrap-up", async () => {
    const { conversation, user } = await learner();
    const setup = await reserved(conversation.id);

    advance(10);

    await expect(offer(setup, conversation.id)).resolves.toMatchObject({ status: "ready" });

    advance(TWO_MINUTES);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "learner" }),
    ).resolves.toStrictEqual({ status: "ended" });

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(TWO_MINUTES),
      seconds: TWO_MINUTES - 10,
    });
  });

  it("[1] keeps only the talk time when an app that vanished was last active in the wrap-up", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    advance(TWO_MINUTES + 10);
    noGoodbye();

    await expect(
      checkGoodbye(setup, conversation.id, [{ speaker: "learner", text: "Bye!" }]),
    ).resolves.toMatchObject({ status: "ready" });

    advance(20);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "deadline" }),
    ).resolves.toStrictEqual({ status: "ended" });

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ seconds: TWO_MINUTES });
  });

  it("[1] admits a whole call while any of the day's AI budget is left, and refuses the next one once that call spent it", async () => {
    const { conversation, user } = await learner({ plus: true });
    const budget = getDailySpendBudgetMicros("plus");

    await usageRecordsFixture({
      costMicros: budget - 1,
      count: 1,
      kind: "explanation",
      userId: user.id,
    });

    await runWholeCall(conversation.id);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: { limit: budget, period: "day", resource: "aiSpend", tier: "plus" },
      status: "limitReached",
    });

    await expect(costMicrosSpent(user.id)).resolves.toBe(
      budget - 1 + getGeminiLiveCostMicros(TWO_MINUTES + WRAP_UP),
    );
  });

  it("[1] admits a whole call while any of the month's call budget is left, and refuses the next one once that call spent it", async () => {
    const { conversation, user } = await learner({ plus: true });
    const budget = getCallMonthlyBudgetMicros("plus");

    await liveCallHistoryFixture({
      conversationId: conversation.id,
      costMicros: budget - 1,
      userId: user.id,
    });

    await runWholeCall(conversation.id);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: {
        availableAt: new Date("2031-02-01T12:00:00Z"),
        limit: budget,
        period: "rolling30Days",
        resource: "aiSpend",
        tier: "plus",
      },
      status: "limitReached",
    });

    await expect(
      db
        .select({ costMicros: sum(tables.liveCallConnections.costMicros).mapWith(Number) })
        .from(tables.liveCallConnections)
        .where(eq(tables.liveCallConnections.userId, user.id)),
    ).resolves.toStrictEqual([
      { costMicros: budget - 1 + getGeminiLiveCostMicros(TWO_MINUTES + WRAP_UP) },
    ]);
  });

  it("[1] admits a free month's two 2-minute calls run to their hard stop, a whole third with a minute left, and no fourth", async () => {
    const { conversation, user } = await learner();

    await runWholeCall(conversation.id);
    advance(DAY_SECONDS);
    await runWholeCall(conversation.id);
    advance(DAY_SECONDS);

    await expect(
      db.query.usageRecords.findMany({
        orderBy: { createdAt: "asc" },
        where: { kind: "conversation", userId: user.id },
      }),
    ).resolves.toMatchObject([
      { costMicros: getGeminiLiveCostMicros(TWO_MINUTES + WRAP_UP), seconds: TWO_MINUTES },
      { costMicros: getGeminiLiveCostMicros(TWO_MINUTES + WRAP_UP), seconds: TWO_MINUTES },
    ]);

    await expect(runWholeCall(conversation.id)).resolves.toMatchObject({
      talkSeconds: TWO_MINUTES,
    });

    advance(DAY_SECONDS);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      limit: {
        availableAt: new Date("2031-02-01T12:00:00Z"),
        limit: 5 * 60,
        period: "rolling30Days",
        resource: "callSeconds",
        tier: "free",
      },
      status: "limitReached",
    });

    await expect(callSecondsUsed(user.id)).resolves.toBe(3 * TWO_MINUTES);
  });

  it("[1] keeps none of the learner's time when the app vanished before the call was used", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    advance(TWO_MINUTES);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "deadline" }),
    ).resolves.toStrictEqual({ status: "ended" });

    // Its cost still counts the clock: nothing says when the app vanished.
    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ costMicros: getGeminiLiveCostMicros(TWO_MINUTES), seconds: 0 });
  });

  it("[1] keeps a dropped call's time up to its last check when the learner calls back", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    advance(30);
    noGoodbye();

    await expect(
      checkGoodbye(setup, conversation.id, [{ speaker: "learner", text: "Is it available?" }]),
    ).resolves.toMatchObject({ status: "ready" });

    advance(60);
    await reserved(conversation.id);

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(90),
      endReason: "reconnect",
      state: "ended",
    });

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ seconds: 30 });
  });

  it("[2] gives two tabs reserving at once one open connection and one hold", async () => {
    const { conversation, user } = await learner();

    const answers = await Promise.all([reserve(conversation.id), reserve(conversation.id)]);

    expect(answers.filter((answer) => answer.status === "ready").length).toBeGreaterThan(0);

    const [open, [held]] = await Promise.all([
      db.query.liveCallConnections.findMany({ where: { state: { ne: "ended" }, userId: user.id } }),
      db
        .select({
          costMicros: sum(tables.usageRecords.costMicros).mapWith(Number),
          seconds: sum(tables.usageRecords.seconds).mapWith(Number),
        })
        .from(tables.usageRecords)
        .where(matching.usageRecords({ kind: "conversation", userId: user.id })),
    ]);

    expect(open).toHaveLength(1);

    expect(held).toStrictEqual({
      costMicros: getLiveCallReservationMicros(TWO_MINUTES),
      seconds: TWO_MINUTES,
    });
  });

  it("[2] creates one provider session for two offers on one reservation", async () => {
    const { conversation } = await learner();
    const setup = await reserved(conversation.id);

    const answers = await Promise.all([
      offer(setup, conversation.id),
      offer(setup, conversation.id),
    ]);

    expect(answers.map((answer) => answer.status).toSorted()).toStrictEqual([
      "connectionUsed",
      "ready",
    ]);

    expect(createGeminiLiveSession).toHaveBeenCalledOnce();
  });

  it("[2] settles once when the learner's End is sent twice at once", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    advance(60);

    await Promise.all([hangUp(setup, conversation.id), hangUp(setup, conversation.id)]);

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ costMicros: getGeminiLiveCostMicros(60), seconds: 60 });
  });

  it("[2] saves what a call cost with its end, so a save that fails leaves the call to end again", async () => {
    const { conversation, user } = await learner();
    const { connectionId } = await live(conversation.id);
    const { describeUsage } = geminiLive;

    vi.spyOn(geminiLive, "describeUsage").mockImplementationOnce((spent) => ({
      ...describeUsage(spent),
      // Postgres takes no NUL in text.
      task: "live\u0000",
    }));

    const costs = () =>
      db.query.aiCalls.findMany({
        columns: { costUsd: true, payerOrganizationId: true, userId: true },
        where: { runId: connectionId },
      });

    advance(60);

    await expect(endLiveCall({ connectionId, reason: "learner" })).rejects.toThrow();
    await expect(connection(connectionId)).resolves.toMatchObject({ endedAt: null, state: "live" });
    await expect(costs()).resolves.toStrictEqual([]);

    await endLiveCall({ connectionId, reason: "learner" });
    await endLiveCall({ connectionId, reason: "deadline" });

    await expect(connection(connectionId)).resolves.toMatchObject({ state: "ended" });

    await expect(costs()).resolves.toStrictEqual([
      { costUsd: getGeminiLiveCostMicros(60) / 1e6, payerOrganizationId: null, userId: user.id },
    ]);
  });

  it.each(["another start", "an End"])(
    "[2] never connects a call that %s ended while Google was creating it",
    async (cause) => {
      const { conversation, user } = await learner();
      const setup = await reserved(conversation.id);
      const creation = pendingCreation();
      const offered = offer(setup, conversation.id);

      await vi.waitFor(() => expect(createGeminiLiveSession).toHaveBeenCalledOnce());

      await (cause === "an End" ? hangUp(setup, conversation.id) : reserved(conversation.id));
      creation.resolve("session-late");

      await expect(offered).resolves.toStrictEqual({ status: "previousConnectionClosing" });
      expect(connectGeminiLiveSession).not.toHaveBeenCalled();

      await expect(
        usage({ connectionId: setup.connectionId, userId: user.id }),
      ).resolves.toMatchObject({ costMicros: 0, seconds: 0 });
    },
  );

  it("[2] ends the session a start saved while an End was already settling it", async () => {
    const { conversation, user } = await learner();
    const setup = await reserved(conversation.id);
    const saved = Promise.withResolvers<null>();

    const starting = db.transaction(async (transaction) => {
      await lockUsageForViewer({ transaction, userId: user.id });

      await transaction
        .update(tables.liveCallConnections)
        .set({
          liveModel: GEMINI_LIVE_MODEL,
          providerSessionId: "session-saved",
          state: "starting",
        })
        .where(eq(tables.liveCallConnections.id, setup.connectionId));

      await saved.promise;
    });

    const ending = hangUp(setup, conversation.id);
    await delay(200);
    saved.resolve(null);
    await Promise.all([starting, ending]);

    expect(closeGeminiLiveSession).toHaveBeenCalledExactlyOnceWith("session-saved");
    await expect(connection(setup.connectionId)).resolves.toMatchObject({ state: "ended" });
  });

  it("[2] keeps Google's answer from a call that was ended while it connected", async () => {
    const { conversation } = await learner();
    const setup = await reserved(conversation.id);

    vi.mocked(connectGeminiLiveSession).mockImplementationOnce(async () => {
      await hangUp(setup, conversation.id);
      return "late-answer";
    });

    await expect(offer(setup, conversation.id)).resolves.toStrictEqual({
      status: "previousConnectionClosing",
    });

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros: 0,
      startedAt: null,
      state: "ended",
    });
  });

  it("[2] settles the old connection at the moment the learner connects again", async () => {
    const { conversation, user } = await learner({ minutes: 1 });
    const first = await live(conversation.id);

    advance(30);
    await reserved(conversation.id);

    await expect(connection(first.connectionId)).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(30),
      endReason: "reconnect",
      state: "ended",
    });

    await expect(
      usage({ connectionId: first.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ seconds: 30 });
  });

  it("[2] refuses a start while the learner's call in another conversation is still held, and leaves that call alone", async () => {
    const { conversation, user } = await learner();
    const first = await live(conversation.id);
    const other = await anotherLiveConversation({ userId: user.id });

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");

    await expect(reserve(other.id)).resolves.toStrictEqual({
      connectionId: first.connectionId,
      conversationId: conversation.id,
      status: "callInProgress",
    });

    await expect(connection(first.connectionId)).resolves.toMatchObject({ state: "live" });

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("ended");

    await expect(reserve(other.id)).resolves.toMatchObject({ status: "ready" });
  });

  it("[2] lets a learner call back at once while Google still holds the call that dropped, and never holds a third", async () => {
    const { conversation, user } = await learner();
    const first = await live(conversation.id);

    advance(30);
    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");
    const second = await live(conversation.id);

    expect(second.continuesCall).toBe(true);

    advance(10);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      status: "previousConnectionClosing",
    });

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("ended");
    await endLiveCall({ connectionId: first.connectionId, reason: "deadline" });

    await expect(
      usage({ connectionId: first.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ costMicros: getGeminiLiveCostMicros(40), seconds: 40 });
  });

  it("[2] refuses a new call while an app holds the last one past its end", async () => {
    const { conversation } = await learner({ plus: true });
    const setup = await live(conversation.id);

    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");
    advance(setup.seconds);

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      status: "previousConnectionClosing",
    });
  });

  it("[2] keeps a call that says it ended but is still held running, on the learner's time too", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    advance(1);
    vi.mocked(closeGeminiLiveSession).mockResolvedValue("held");
    await hangUp(setup, conversation.id);
    advance(TWO_MINUTES);
    await endLiveCall({ connectionId: setup.connectionId, reason: "deadline" });

    await expect(connection(setup.connectionId)).resolves.toMatchObject({ state: "live" });

    advance(TWO_MINUTES);
    vi.mocked(closeGeminiLiveSession).mockResolvedValue("ended");
    await endLiveCall({ connectionId: setup.connectionId, reason: "deadline" });

    await expect(
      usage({ connectionId: setup.connectionId, userId: user.id }),
    ).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(1 + 2 * TWO_MINUTES),
      seconds: TWO_MINUTES,
    });
  });

  it("[2] keeps a call open, and refuses the next one, when Google doesn't say whether it's over", async () => {
    const { conversation } = await learner();
    const setup = await live(conversation.id);

    advance(30);
    vi.mocked(closeGeminiLiveSession).mockRejectedValue(new Error("Google didn't say"));

    await expect(hangUp(setup, conversation.id)).resolves.toStrictEqual({ status: "ended" });

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      status: "previousConnectionClosing",
    });

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "deadline" }),
    ).rejects.toThrow("Google didn't say");

    await expect(connection(setup.connectionId)).resolves.toMatchObject({ state: "live" });
  });

  it.each([createGeminiLiveSession, connectGeminiLiveSession])(
    "[2] ends a start Google failed at no cost, so the learner can try again",
    async (step) => {
      const { conversation, user } = await learner();
      const setup = await reserved(conversation.id);

      vi.mocked(step).mockRejectedValueOnce(new Error("Google refused the call (502)"));

      await expect(offer(setup, conversation.id)).resolves.toStrictEqual({
        error: expect.any(Error),
        status: "retryable",
      });

      await expect(connection(setup.connectionId)).resolves.toMatchObject({
        endReason: "failed",
        state: "ended",
      });

      await expect(
        usage({ connectionId: setup.connectionId, userId: user.id }),
      ).resolves.toMatchObject({ costMicros: 0, seconds: 0 });

      await expect(live(conversation.id)).resolves.toMatchObject({ talkSeconds: TWO_MINUTES });
    },
  );

  it("[2] keeps the day's connection cap", async () => {
    const { conversation, user } = await learner();

    await Promise.all(
      Array.from({ length: 30 }, () =>
        liveCallHistoryFixture({ conversationId: conversation.id, userId: user.id }),
      ),
    );

    await expect(reserve(conversation.id)).resolves.toStrictEqual({
      period: "day",
      status: "connectionLimitReached",
    });
  });

  it("[F6] refuses an offer past its reservation's connect window and ends that reservation at no cost on the next start", async () => {
    const { conversation, user } = await learner();
    const stale = await reserved(conversation.id);

    advance(61);

    await expect(offer(stale, conversation.id)).resolves.toStrictEqual({
      status: "connectionExpired",
    });

    await expect(reserve(conversation.id)).resolves.toMatchObject({
      setup: { talkSeconds: TWO_MINUTES },
      status: "ready",
    });

    await expect(connection(stale.connectionId)).resolves.toMatchObject({
      costMicros: 0,
      state: "ended",
    });

    await expect(
      usage({ connectionId: stale.connectionId, userId: user.id }),
    ).resolves.toMatchObject({ costMicros: 0, seconds: 0 });
  });

  it("[2] settles a call left open for a month at most Google's longest connection", async () => {
    const { conversation } = await learner({ plus: true });
    const setup = await live(conversation.id);

    advance(31 * 24 * 60 * 60);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "reconnect" }),
    ).resolves.toStrictEqual({ status: "ended" });

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(LONGEST_CONNECTION_SECONDS),
      state: "ended",
    });

    await expect(reserve(conversation.id)).resolves.toMatchObject({ status: "ready" });
  });

  it("[F7] settles a deleted learner's call at its deadline, keeping its cost on the connection", async () => {
    const { conversation, user } = await learner();
    const setup = await live(conversation.id);

    await db.delete(tables.users).where(eq(tables.users.id, user.id));
    advance(TWO_MINUTES);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "deadline" }),
    ).resolves.toStrictEqual({ status: "ended" });

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros: getGeminiLiveCostMicros(TWO_MINUTES),
      state: "ended",
      userId: null,
    });
  });

  it("[1][2] settles a start the server never finished, at no cost, at its deadline", async () => {
    const { conversation } = await learner();
    const setup = await reserved(conversation.id);
    pendingCreation();
    void offer(setup, conversation.id);

    await vi.waitFor(() => expect(createGeminiLiveSession).toHaveBeenCalledOnce());
    advance(TWO_MINUTES);

    await expect(
      endLiveCall({ connectionId: setup.connectionId, reason: "deadline" }),
    ).resolves.toStrictEqual({ status: "ended" });

    await expect(connection(setup.connectionId)).resolves.toMatchObject({
      costMicros: 0,
      state: "ended",
    });

    expect(closeGeminiLiveSession).not.toHaveBeenCalled();
  });

  it("refuses a practice call's start while calls are paused, before writing it", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);

    await expect(
      startLanguageConversation({ chapterId: renting.id, kind: "practice", minutes: 2 }),
    ).resolves.toStrictEqual({ status: "callsPaused" });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("[4] pauses calls at Connect and at the SDP step without any provider's key", async () => {
    const { conversation } = await learner();
    const setup = await reserved(conversation.id);

    vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);

    await expect(offer(setup, conversation.id)).resolves.toStrictEqual({ status: "callsPaused" });
    await expect(reserve(conversation.id)).resolves.toStrictEqual({ status: "callsPaused" });

    expect(createGeminiLiveSession).not.toHaveBeenCalled();
  });
});
