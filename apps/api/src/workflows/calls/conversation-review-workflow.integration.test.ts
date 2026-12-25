import { conversationReviewRuns } from "@/lib/conversation-review-runs";
import { writeConversationFeedback } from "@zoonk/ai/tasks/language/conversation-feedback";
import { generateSpeakingMockScenario } from "@zoonk/ai/tasks/language/speaking-mock-scenario";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import { extractMemoryFacts } from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { completeLanguageConversation } from "@zoonk/core/language/conversations/complete-language-conversation";
import { prepareSpeakingMock } from "@zoonk/core/language/conversations/prepare-language-calls";
import { getSession } from "@zoonk/core/users/get-session";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { BLOCKED_TEST_CALL } from "@zoonk/utils/blocked-test-call";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { conversationReviewWorkflow } from "./conversation-review-workflow";

vi.mock("@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session", () => ({
  closeGeminiLiveSession: vi.fn(async () => "ended"),
  createGeminiLiveSession: vi.fn(),
  isGeminiLiveAvailable: vi.fn(() => true),
}));

vi.mock("@zoonk/ai/tasks/language/conversation-feedback", () => ({
  writeConversationFeedback: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/language/speaking-mock-scenario", () => ({
  generateSpeakingMockScenario: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/memory/memory-extraction", () => ({ extractMemoryFacts: vi.fn() }));
vi.mock("@zoonk/ai/tasks/memory/memory-gate", () => ({ gateMemoryFact: vi.fn() }));
vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));
vi.mock("@zoonk/ai/tasks/language/speaking-score", () => ({ scoreSpeaking: vi.fn() }));

const PROVENANCE = {
  generatedAt: new Date().toISOString(),
  latencyMs: 1,
  model: "openai/gpt-6-luna",
  promptVersion: "v-test",
  provider: "openai",
  requestedModel: "openai/gpt-6-luna",
  runId: "run-test",
  usage: {},
};

const FEEDBACK = {
  communication: "Você perguntou se o apartamento estava livre.",
  corrections: [
    {
      occurrences: [{ better: "Is it available?", said: "It is available?" }],
      why: "Em perguntas, o verbo vem antes do sujeito.",
    },
  ],
  pronunciation: [],
  strength: null,
};

/** The review names each quote's line; what a call keeps doesn't. */
const REVIEW = {
  ...FEEDBACK,
  corrections: FEEDBACK.corrections.map((correction) => ({
    ...correction,
    occurrences: correction.occurrences.map((occurrence) => ({ ...occurrence, line: 2 })),
  })),
};

const TURNS = [
  { speaker: "character" as const, text: "Hi! Are you calling about the apartment?" },
  { speaker: "learner" as const, text: "It is available?" },
];

const MOVING_FACT = {
  category: "context" as const,
  evidence: "I move to Toronto next month",
  expiresOn: null,
  intent: "remember" as const,
  origin: "said" as const,
  statement: "Está se mudando para Toronto",
};

function modelAnswer<T>(data: T) {
  return {
    data,
    provenance: PROVENANCE,
    systemPrompt: "",
    usage: undefined as never,
    userPrompt: "",
  };
}

/** Calls settled by earlier tests may still be read while this one runs. */
function extractionsFor(userId: string) {
  return vi
    .mocked(extractMemoryFacts)
    .mock.calls.filter(([params]) => params.analytics?.distinctId === userId);
}

async function liveCall() {
  const user = await userFixture();
  const startedAt = new Date();

  const conversation = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        kind: "practice",
        language: "pt",
        level: "A2",
        minutes: 2,
        scenario: RENTING_SCENARIO,
        startedAt,
        targetLanguage: "en",
        titleSnapshot: RENTING_SCENARIO.title,
        userId: user.id,
      })
      .returning(),
  );

  const connection = foundRow(
    await db
      .insert(tables.liveCallConnections)
      .values({
        conversationId: conversation.id,
        costMicros: 122_500,
        deadlineAt: new Date(startedAt.getTime() + 120_000),
        heldSeconds: 120,
        liveModel: GEMINI_LIVE_MODEL,
        providerSessionId: `live_${crypto.randomUUID()}`,
        startedAt,
        state: "live",
        userId: user.id,
      })
      .returning(),
  );

  return { connectionId: connection.id, conversationId: conversation.id, userId: user.id };
}

describe(conversationReviewWorkflow, () => {
  beforeEach(() => {
    vi.mocked(writeConversationFeedback)
      .mockReset()
      .mockResolvedValue(modelAnswer({ ...REVIEW, understood: 1 }));

    vi.mocked(extractMemoryFacts)
      .mockReset()
      .mockResolvedValue(modelAnswer({ facts: [] }));

    vi.mocked(gateMemoryFact)
      .mockReset()
      .mockResolvedValue({ decision: "keep", sensitive: false } as Awaited<
        ReturnType<typeof gateMemoryFact>
      >);
  });

  it("[3] retries a review that failed once and settles the call once", async () => {
    const call = await liveCall();
    vi.mocked(writeConversationFeedback).mockRejectedValueOnce(new Error("The model is busy"));

    const run = await start(conversationReviewWorkflow, [
      { ...call, spokenSeconds: 20, timeZone: "UTC", turns: TURNS },
    ]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "completed" });
    expect(writeConversationFeedback).toHaveBeenCalledTimes(2);

    const [conversation, events, connection] = await Promise.all([
      db.query.languageConversations
        .findFirst({ where: { id: call.conversationId } })
        .then(foundRow),
      db.$count(tables.learningEvents, eq(tables.learningEvents.userId, call.userId)),
      db.query.liveCallConnections.findFirst({ where: { id: call.connectionId } }).then(foundRow),
    ]);

    expect(conversation).toMatchObject({
      feedback: FEEDBACK,
      reviewRunId: run.runId,
      status: "completed",
    });

    expect(events).toBe(1);
    expect(connection).toMatchObject({ endReason: "completion", state: "ended" });
  });

  it("[3] settles a call whose review the test kill switch stopped at once, without feedback", async () => {
    const call = await liveCall();
    vi.mocked(writeConversationFeedback).mockRejectedValue(new Error(BLOCKED_TEST_CALL));

    const run = await start(conversationReviewWorkflow, [
      { ...call, spokenSeconds: 20, timeZone: "UTC", turns: TURNS },
    ]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "completed" });
    expect(writeConversationFeedback).toHaveBeenCalledOnce();

    await expect(
      db.query.languageConversations
        .findFirst({ where: { id: call.conversationId } })
        .then(foundRow),
    ).resolves.toMatchObject({ feedback: null, status: "completed" });
  });

  it("[3] gives two completions at once one review and one settlement", async () => {
    const call = await liveCall();

    vi.mocked(getSession).mockResolvedValue({ user: { id: call.userId } } as Awaited<
      ReturnType<typeof getSession>
    >);

    const completion = () =>
      completeLanguageConversation({
        conversationId: call.conversationId,
        input: {
          connectionId: call.connectionId,
          spokenSeconds: 20,
          timeZone: "UTC",
          turns: TURNS,
        },
        runs: conversationReviewRuns,
      });

    const results = await Promise.all([completion(), completion()]);

    expect(results.map((result) => result.status)).toStrictEqual(["completed", "completed"]);
    expect(writeConversationFeedback).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.learningEvents, eq(tables.learningEvents.userId, call.userId)),
    ).resolves.toBe(1);
  });

  it("remembers what the learner said about their life once the call settles, and only then", async () => {
    const call = await liveCall();
    vi.mocked(extractMemoryFacts).mockResolvedValue(modelAnswer({ facts: [MOVING_FACT] }));

    const completion = {
      ...call,
      spokenSeconds: 20,
      timeZone: "UTC",
      turns: [...TURNS, { speaker: "learner" as const, text: "I move to Toronto next month." }],
    };

    const run = await start(conversationReviewWorkflow, [completion]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "completed" });

    await vi.waitFor(
      async () => {
        await expect(
          db.query.memoryFacts.findMany({
            columns: { sourceRef: true, statement: true },
            where: { userId: call.userId },
          }),
        ).resolves.toStrictEqual([
          {
            sourceRef: { id: call.conversationId, kind: "call" },
            statement: MOVING_FACT.statement,
          },
        ]);
      },
      { interval: 200, timeout: 30_000 },
    );

    expect(extractionsFor(call.userId)).toStrictEqual([
      [expect.objectContaining({ source: "call", turns: completion.turns })],
    ]);

    expect(gateMemoryFact).toHaveBeenCalledWith({
      analytics: { contentScope: "personal", distinctId: call.userId },
      candidate: expect.objectContaining({ statement: MOVING_FACT.statement }),
    });

    const replay = await start(conversationReviewWorkflow, [completion]);

    await expect(replay.returnValue).resolves.toMatchObject({ status: "completed" });

    expect(extractionsFor(call.userId)).toHaveLength(1);
  });

  it("[3] writes the next speaking mock once it settles one the learner connected to", async () => {
    const { goal, user } = await languageGoalFixture();

    await Promise.all([
      db
        .update(tables.goals)
        .set({ details: { level: "A2", reason: "Preciso do TOEFL", targetLevel: "B1+" } })
        .where(eq(tables.goals.id, goal.id)),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
    ]);

    vi.mocked(generateSpeakingMockScenario).mockResolvedValue(
      modelAnswer({
        ...RENTING_SCENARIO,
        objectives: [
          {
            description: "Answer questions about yourself",
            label: "Part 1",
            lines: ["Where do you live?"],
          },
        ],
      }),
    );

    vi.mocked(scoreSpeaking).mockRejectedValue(new Error(BLOCKED_TEST_CALL));

    await prepareSpeakingMock({ goalId: goal.id, userId: user.id });

    const mock = foundRow(
      await db.query.languageConversations.findFirst({
        where: { goalId: goal.id, kind: "speakingMock" },
      }),
    );

    const startedAt = new Date();

    const [, connection] = await Promise.all([
      db
        .update(tables.languageConversations)
        .set({ startedAt })
        .where(eq(tables.languageConversations.id, mock.id))
        .returning()
        .then(foundRow),
      db
        .insert(tables.liveCallConnections)
        .values({
          conversationId: mock.id,
          costMicros: 122_500,
          deadlineAt: new Date(startedAt.getTime() + 120_000),
          heldSeconds: 120,
          liveModel: GEMINI_LIVE_MODEL,
          providerSessionId: `live_${crypto.randomUUID()}`,
          startedAt,
          state: "live",
          userId: user.id,
        })
        .returning()
        .then(foundRow),
    ]);

    const run = await start(conversationReviewWorkflow, [
      {
        connectionId: connection.id,
        conversationId: mock.id,
        spokenSeconds: 20,
        timeZone: "UTC",
        turns: TURNS,
        userId: user.id,
      },
    ]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "completed" });

    await vi.waitFor(
      async () => {
        await expect(
          db.query.languageConversations.findMany({
            columns: { startedAt: true, status: true },
            where: { goalId: goal.id, id: { ne: mock.id }, kind: "speakingMock" },
          }),
        ).resolves.toStrictEqual([{ startedAt: null, status: "ready" }]);
      },
      { interval: 200, timeout: 10_000 },
    );
  });
});
