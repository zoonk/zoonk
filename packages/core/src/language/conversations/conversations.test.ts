import { writeConversationFeedback } from "@zoonk/ai/tasks/language/conversation-feedback";
import { checkConversationObjectives } from "@zoonk/ai/tasks/language/conversation-objectives";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import {
  createLiveCallSession,
  hangUpLiveCallSession,
} from "@zoonk/ai/tasks/language/live-call-session";
import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestCalls,
  connectTestCall,
  reserveTestCall,
  testCallCompletionInput,
} from "../../_test-utils/connect-test-call";
import { freezeClock } from "../../_test-utils/frozen-clock";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { reviewRunsInline } from "../../_test-utils/review-runs";
import { loadSessionBosses } from "../../checkpoints/_utils/load-boss";
import { LIVE_CALL_WRAP_UP_SECONDS } from "../../entitlements/limits";
import { writeTestCall } from "./_test-utils/write-test-call";
import { checkLanguageConversationObjectives } from "./check-language-conversation-objectives";
import { completeLanguageConversation } from "./complete-language-conversation";
import { type ConversationTurn } from "./conversation-contract";
import { endLiveCall } from "./end-live-call";
import { getLanguageConversation } from "./get-language-conversation";
import { redeemLiveCallSdp } from "./redeem-live-call-sdp";
import { startLanguageConversation } from "./start-language-conversation";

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
  encouragement: "Muito bem!",
  improve: {
    better: "Is it still available?",
    said: "It is available?",
    why: "Em perguntas, o verbo vem antes.",
  },
  missedGoals: [],
  pronunciation: [],
  wentWell: ["Can I see it on Saturday?"],
};

const TURNS = [
  { speaker: "character" as const, text: "Hi! Are you calling about the apartment?" },
  { speaker: "learner" as const, text: "It is available?" },
  { speaker: "learner" as const, text: "Can I see it on Saturday?" },
];

const GOODBYE_TURNS = [
  ...TURNS,
  { speaker: "learner" as const, text: "Thank you, bye!" },
  { speaker: "character" as const, text: "Bye, see you Saturday!" },
];

const COMPLETION = {
  spokenSeconds: 42,
  timeZone: "America/Sao_Paulo",
  turns: TURNS,
  usedHelp: false,
};

const FREE_CALL_SECONDS = 120;
const PRACTICE_SECONDS = 120;

function objectivesAnswer(labels: string[], { goodbye = false } = {}) {
  return {
    data: { goodbye, met: labels.map((label) => ({ label, learnerWords: "It is available?" })) },
    provenance: PROVENANCE,
    systemPrompt: "",
    usage: undefined as never,
    userPrompt: "",
  };
}

async function startPractice(chapterId: string) {
  const started = await startLanguageConversation({ chapterId, kind: "practice", minutes: 2 });

  if (started.status !== "ready") {
    throw new Error(`Couldn't start: ${started.status}`);
  }

  return started.conversationId;
}

type PracticeCall = { connectionId: string; conversationId: string };

async function connectPractice(chapterId: string): Promise<PracticeCall> {
  const conversationId = await startPractice(chapterId);
  const { setup } = await connectTestCall(conversationId);
  return { connectionId: setup.connectionId, conversationId };
}

function checkGoals({ connectionId, conversationId }: PracticeCall, turns: ConversationTurn[]) {
  return checkLanguageConversationObjectives({ conversationId, input: { connectionId, turns } });
}

const CONVERSATION_UPDATE = /UPDATE "public"\."language_conversations"/u;
const SPEAKING_LEVEL_LOCK = /FROM "language_skill_levels"[\s\S]+FOR UPDATE/u;

/** Holds the call's row, so checks that read it wait at their claim in the order they were sent. */
function holdConversationRow(conversationId: string) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM language_conversations WHERE id = ${conversationId}::uuid FOR UPDATE`;
    const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    held.resolve(backend?.pid ?? 0);
    await released.promise;
  });

  done.catch((error: unknown) => held.reject(error));
  return { done, pid: held.promise, release: () => released.resolve(null) };
}

function deleteLevelOnceWriterWaits(levelId: string) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM language_skill_levels WHERE id = ${levelId}::uuid FOR UPDATE`;
    const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    held.resolve(backend?.pid ?? 0);
    await released.promise;
    await tx.languageSkillLevel.delete({ where: { id: levelId } });
  });

  done.catch((error: unknown) => held.reject(error));
  return { done, pid: held.promise, release: () => released.resolve(null) };
}

describe("language conversations", () => {
  beforeEach(async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));

    vi.mocked(checkConversationObjectives).mockResolvedValue(
      objectivesAnswer(["Is it available?", "Book a viewing"]),
    );

    vi.mocked(writeConversationFeedback).mockResolvedValue({
      data: FEEDBACK,
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });
  });

  afterEach(cleanupTestCalls);

  it("starts a unit's practice call from its cached scenario at the learner's level", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    const conversationId = await startPractice(renting.id);
    const result = await getLanguageConversation(conversationId);

    expect(generateConversationScenario).not.toHaveBeenCalled();

    expect(result).toMatchObject({
      conversation: {
        character: RENTING_SCENARIO.character,
        goalId: goal.id,
        kind: "practice",
        level: "A2",
        minutes: 2,
        result: null,
        status: "ready",
        unit: { chapterId: renting.id },
      },
      status: "ready",
    });

    expect(result.status === "ready" && "instructions" in result.conversation).toBe(false);
  });

  it("speaks the goal's country as it was when the call started, through a reconnect, its checks and its feedback, addressed as the learner chose", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    await Promise.all([
      prisma.goal.update({ data: { targetRegion: "GB" }, where: { id: goal.id } }),
      learningProfileFixture({ addressForm: "feminine", userId: user.id }),
      prisma.conversationScenario.create({
        data: {
          chapterId: renting.id,
          content: RENTING_SCENARIO,
          level: "A2",
          model: "test",
          promptVersion: "test",
          runId: "test",
          targetRegion: "GB",
        },
      }),
    ]);

    const { conversationId } = await connectPractice(renting.id);
    await prisma.goal.update({ data: { targetRegion: null }, where: { id: goal.id } });

    vi.setSystemTime(new Date(Date.now() + 30_000));
    const { setup } = await connectTestCall(conversationId);
    await checkGoals({ connectionId: setup.connectionId, conversationId }, TURNS);

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const sessions = vi.mocked(createLiveCallSession).mock.calls.map(([session]) => session);

    expect(sessions).toHaveLength(2);

    expect(sessions.map((session) => session.instructions)).toStrictEqual([
      expect.stringContaining("Speak only English (United Kingdom)"),
      expect.stringContaining("Speak only English (United Kingdom)"),
    ]);

    expect(sessions[0]?.greeting).toContain("as a native speaker of English (United Kingdom)");

    expect(checkConversationObjectives).toHaveBeenCalledWith(
      expect.objectContaining({ targetRegion: "GB" }),
    );

    expect(writeConversationFeedback).toHaveBeenCalledWith(
      expect.objectContaining({ addressForm: "feminine", targetRegion: "GB" }),
    );
  });

  it("asks for a unit's call that isn't written at the learner's level, then starts once it's written", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    await prisma.conversationScenario.deleteMany({ where: { chapterId: renting.id } });

    vi.mocked(generateConversationScenario).mockResolvedValue({
      data: RENTING_SCENARIO,
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });

    const input = { chapterId: renting.id, kind: "practice", minutes: 2 } as const;
    const asked = await startLanguageConversation(input);

    expect(asked).toStrictEqual({
      status: "preparing",
      writing: {
        kind: "unitScenario",
        level: "A2",
        targetRegion: "",
        unit: expect.objectContaining({ id: renting.id, title: renting.title }),
        userId: user.id,
      },
    });

    expect(generateConversationScenario).not.toHaveBeenCalled();

    await expect(prisma.languageConversation.count({ where: { userId: user.id } })).resolves.toBe(
      0,
    );

    if (asked.status !== "preparing") {
      throw new Error("Expected the call to need writing");
    }

    await writeTestCall(asked.writing);

    await expect(startLanguageConversation(input)).resolves.toMatchObject({ status: "ready" });
    expect(generateConversationScenario).toHaveBeenCalledOnce();
  });

  it("sets the call in the goal's country when lessons teach another, and shares the language's own call otherwise", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    vi.mocked(generateConversationScenario).mockResolvedValue({
      data: { ...RENTING_SCENARIO, title: "Call a landlord in London" },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });

    await prisma.goal.update({ data: { targetRegion: "US" }, where: { id: goal.id } });
    const shared = await getLanguageConversation(await startPractice(renting.id));

    await prisma.goal.update({ data: { targetRegion: "GB" }, where: { id: goal.id } });
    const input = { chapterId: renting.id, kind: "practice", minutes: 2 } as const;
    const asked = await startLanguageConversation(input);

    expect(asked).toMatchObject({ status: "preparing", writing: { targetRegion: "GB" } });

    if (asked.status !== "preparing") {
      throw new Error("Expected the British call to need writing");
    }

    await writeTestCall(asked.writing);
    const british = await getLanguageConversation(await startPractice(renting.id));

    expect(generateConversationScenario).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ targetLanguage: "en", targetRegion: "GB" }),
    );

    expect(shared).toMatchObject({ conversation: { title: RENTING_SCENARIO.title } });
    expect(british).toMatchObject({ conversation: { title: "Call a landlord in London" } });
  });

  it("keeps another learner's call hidden", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(getLanguageConversation(conversationId)).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(reserveTestCall(conversationId)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("reserves a durable deadline without provider spend, then creates the server-owned session", async () => {
    freezeClock();
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);

    const reserved = await reserveTestCall(conversationId);

    expect(reserved).toMatchObject({
      setup: {
        connectionId: expect.any(String),
        deadlineAt: expect.any(String),
        seconds: PRACTICE_SECONDS + LIVE_CALL_WRAP_UP_SECONDS,
        talkSeconds: PRACTICE_SECONDS,
        voice: "marin",
      },
      status: "ready",
    });

    expect(createLiveCallSession).not.toHaveBeenCalled();

    await expect(
      prisma.languageConversation.findUniqueOrThrow({ where: { id: conversationId } }),
    ).resolves.toMatchObject({ startedAt: null });

    if (reserved.status !== "ready") {
      throw new Error("Expected reservation");
    }

    expect(reserved.setup.sessionUrl).toBe(
      `/v1/language-conversations/${conversationId}/connections/${reserved.setup.connectionId}/sdp`,
    );

    await expect(
      prisma.liveCallConnection.findUniqueOrThrow({ where: { id: reserved.setup.connectionId } }),
    ).resolves.toMatchObject({ providerSessionId: null, state: "reserved" });

    await expect(
      redeemLiveCallSdp({
        connectionId: reserved.setup.connectionId,
        conversationId,
        input: { sdp: "test-offer" },
      }),
    ).resolves.toMatchObject({
      sdp: "test-answer",
      sessionId: expect.any(String),
      status: "ready",
    });

    expect(reserved.setup.script.cues.opening).toStrictEqual({
      channel: "commentary",
      text: expect.stringContaining(JSON.stringify(RENTING_SCENARIO.openingLine)),
    });

    expect(createLiveCallSession).toHaveBeenCalledExactlyOnceWith({
      greeting: reserved.setup.script.cues.opening.text,
      instructions: expect.stringContaining(RENTING_SCENARIO.character.name),
      sdp: "test-offer",
      turns: [],
      voice: "marin",
    });

    const [usage, row] = await Promise.all([
      prisma.usageRecord.findMany({ where: { kind: "conversation", userId: user.id } }),
      prisma.languageConversation.findUniqueOrThrow({ where: { id: conversationId } }),
    ]);

    expect(usage).toMatchObject([
      { seconds: PRACTICE_SECONDS, targetId: reserved.setup.connectionId },
    ]);

    expect(row.startedAt).not.toBeNull();
  });

  it("connects a dropped call again for what's left of its talk time, keeping what the dropped one ran", async () => {
    freezeClock();

    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);

    const started = await startLanguageConversation({
      chapterId: renting.id,
      kind: "practice",
      minutes: 1,
    });

    const conversationId = started.status === "ready" ? started.conversationId : "";
    const first = await connectTestCall(conversationId);

    vi.setSystemTime(new Date(Date.now() + 30_000));

    const second = await reserveTestCall(conversationId);

    expect(second).toMatchObject({ setup: { talkSeconds: 30 }, status: "ready" });

    const records = await prisma.usageRecord.findMany({
      orderBy: { createdAt: "asc" },
      where: { kind: "conversation", userId: user.id },
    });

    expect(records).toMatchObject([
      { seconds: 30, targetId: first.setup.connectionId },
      { seconds: 30, targetId: second.status === "ready" ? second.setup.connectionId : "" },
    ]);
  });

  it("connects again a call opened on an earlier day, against today's call time", async () => {
    freezeClock();
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);

    await prisma.languageConversation.update({
      data: { createdAt: new Date(Date.now() - MS_PER_DAY) },
      where: { id: conversationId },
    });

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      setup: { talkSeconds: PRACTICE_SECONDS },
      status: "ready",
    });

    await expect(
      prisma.usageRecord.findFirstOrThrow({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject({ createdAt: new Date(), seconds: PRACTICE_SECONDS });
  });

  it("stops at the free plan's daily call time without creating a provider session", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);

    await usageRecordsFixture({
      count: 1,
      kind: "conversation",
      seconds: FREE_CALL_SECONDS,
      userId: user.id,
    });

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      limit: { limit: FREE_CALL_SECONDS, resource: "callSeconds" },
      status: "limitReached",
    });

    expect(createLiveCallSession).not.toHaveBeenCalled();
  });

  it("keeps only what a finished call ran in the day's call time, hung up before its review", async () => {
    freezeClock();
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);

    vi.setSystemTime(new Date(Date.now() + 45_000));

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const connection = await prisma.liveCallConnection.findFirstOrThrow({
      where: { conversationId },
    });

    const record = await prisma.usageRecord.findFirstOrThrow({
      where: { targetId: connection.id },
    });

    expect(record).toMatchObject({ costMicros: 47_500, seconds: 45 });

    expect(connection).toMatchObject({
      costMicros: 47_500,
      endReason: "completion",
      state: "ended",
    });

    const [hungUpAt] = vi.mocked(hangUpLiveCallSession).mock.invocationCallOrder;
    const [reviewedAt] = vi.mocked(writeConversationFeedback).mock.invocationCallOrder;

    expect(hungUpAt).toBeLessThan(reviewedAt ?? 0);
  });

  it("gives guests no live calls", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);
    mockGuestSession(user.id);

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      status: "limitReached",
    });

    expect(createLiveCallSession).not.toHaveBeenCalled();
  });

  it("marks the goals the learner's words achieved and keeps them for the call", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Is it available?"]),
    );

    await expect(checkGoals(call, TURNS.slice(0, 2))).resolves.toStrictEqual({
      check: {
        goodbye: false,
        objectivesMet: ["Is it available?"],
        progress: {
          channel: "thinking",
          text: expect.stringContaining('achieved "Is it available?". This note needs no reply'),
        },
      },
      status: "ready",
    });

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Book a viewing"]),
    );

    await expect(checkGoals(call, TURNS)).resolves.toStrictEqual({
      check: {
        goodbye: false,
        objectivesMet: ["Is it available?", "Book a viewing"],
        progress: expect.objectContaining({ channel: "thinking" }),
      },
      status: "ready",
    });

    expect(vi.mocked(checkConversationObjectives).mock.calls[1]?.[0]).toMatchObject({
      learnerLanguage: "pt",
      objectives: [{ label: "Book a viewing" }, { label: "Ask about the deposit" }],
      targetLanguage: "en",
      turns: TURNS,
    });

    await expect(getLanguageConversation(call.conversationId)).resolves.toMatchObject({
      conversation: { objectives: [{ met: true }, { met: true }, { met: false }] },
    });
  });

  it("reads each turn once: a transcript sent again or at once asks no model, a longer one only its new turns", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    const check = (turns: typeof TURNS) => checkGoals(call, turns);
    const shouted = { ...call, connectionId: call.connectionId.toUpperCase() };

    await Promise.all([check(TURNS), check(TURNS), check(TURNS)]);
    await check(TURNS);
    await checkGoals(shouted, TURNS);

    expect(checkConversationObjectives).toHaveBeenCalledOnce();

    const longer = [
      ...TURNS,
      { speaker: "character" as const, text: "Sure. Anything else?" },
      { speaker: "learner" as const, text: "How much is the deposit?" },
    ];

    await check(longer);

    expect(checkConversationObjectives).toHaveBeenCalledTimes(2);

    expect(vi.mocked(checkConversationObjectives).mock.calls[1]?.[0]).toMatchObject({
      turns: longer.slice(1),
    });
  });

  it("reads turns once when longer transcripts are sent at once", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    const row = holdConversationRow(call.conversationId);
    const pid = await row.pid;
    const turns = [...TURNS, { speaker: "learner" as const, text: "How much is the deposit?" }];

    /** Each send waits at the claim before the next goes, so the longer ones claim last. */
    const sent = await [2, 3, 4].reduce<Promise<Promise<unknown>[]>>(
      async (previous, count, index) => {
        const earlier = await previous;
        const check = checkGoals(call, turns.slice(0, count));
        await waitForBlockedStatement(pid, CONVERSATION_UPDATE, index + 1);
        return [...earlier, check];
      },
      Promise.resolve([]),
    );

    row.release();
    await row.done;
    await Promise.all(sent);

    expect(checkConversationObjectives).toHaveBeenCalledOnce();
  });

  it("checks a call's goals live about as often as its minutes hold exchanges", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    const learnerTurn = { speaker: "learner" as const, text: "And the deposit?" };

    await Array.from({ length: 12 }, (_, index) => index + 1).reduce(
      (previous, extra) =>
        previous.then(() =>
          checkGoals(call, [...TURNS, ...Array.from({ length: extra }, () => learnerTurn)]),
        ),
      Promise.resolve<unknown>(null),
    );

    expect(checkConversationObjectives).toHaveBeenCalledTimes(8);
  });

  it("marks a goal two overlapping checks both found only once", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    const check = (turns: typeof TURNS) => checkGoals(call, turns);

    vi.mocked(checkConversationObjectives).mockResolvedValue(
      objectivesAnswer(["Is it available?"]),
    );

    const writer = holdLearnerLock({ userId: user.id });
    const pid = await writer.pid;
    const first = check(TURNS.slice(0, 2));
    await waitForBlockedStatement(pid, LEARNER_LOCK, 1);
    const second = check(TURNS);
    await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    writer.release();
    await writer.done;

    await expect(Promise.all([first, second])).resolves.toMatchObject([
      { check: { objectivesMet: ["Is it available?"] }, status: "ready" },
      { check: { objectivesMet: ["Is it available?"] }, status: "ready" },
    ]);

    await expect(
      prisma.languageConversation.findUniqueOrThrow({ where: { id: call.conversationId } }),
    ).resolves.toMatchObject({ objectivesMet: ["Is it available?"] });
  });

  it("keeps the goals already met when a check fails", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    await checkGoals(call, TURNS);
    vi.mocked(checkConversationObjectives).mockRejectedValueOnce(new Error("model down"));
    const longer = [...TURNS, { speaker: "learner" as const, text: "And the deposit?" }];

    await expect(checkGoals(call, longer)).resolves.toStrictEqual({
      check: {
        goodbye: false,
        objectivesMet: ["Is it available?", "Book a viewing"],
        progress: null,
      },
      status: "ready",
    });
  });

  it("tells the character to stop asking once every goal is met", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Is it available?", "Book a viewing", "Ask about the deposit"]),
    );

    await expect(checkGoals(call, TURNS)).resolves.toStrictEqual({
      check: {
        goodbye: false,
        objectivesMet: ["Is it available?", "Book a viewing", "Ask about the deposit"],
        progress: {
          channel: "thinking",
          text: expect.stringContaining("without asking anything new"),
        },
      },
      status: "ready",
    });
  });

  it("says when the call ended with a goodbye, with no cue to send", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Is it available?", "Book a viewing", "Ask about the deposit"], {
        goodbye: true,
      }),
    );

    await expect(checkGoals(call, GOODBYE_TURNS)).resolves.toStrictEqual({
      check: {
        goodbye: true,
        objectivesMet: ["Is it available?", "Book a viewing", "Ask about the deposit"],
        progress: null,
      },
      status: "ready",
    });
  });

  it("sends no progress with a goodbye, though goals are left: the character has already said goodbye", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Is it available?"], { goodbye: true }),
    );

    await expect(checkGoals(call, GOODBYE_TURNS)).resolves.toStrictEqual({
      check: { goodbye: true, objectivesMet: ["Is it available?"], progress: null },
      status: "ready",
    });
  });

  it("checks goals only on the learner's live connection of the call", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const notConnected = await startPractice(renting.id);
    await reserveTestCall(notConnected);

    const reservation = await prisma.liveCallConnection.findFirstOrThrow({
      where: { conversationId: notConnected },
    });

    await expect(
      checkGoals({ connectionId: reservation.id, conversationId: notConnected }, TURNS),
    ).resolves.toStrictEqual({ status: "invalid" });

    const call = await connectPractice(renting.id);

    await expect(
      checkGoals({ connectionId: call.connectionId, conversationId: notConnected }, TURNS),
    ).resolves.toStrictEqual({ status: "invalid" });

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(checkGoals(call, TURNS)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(user.id);
    await endLiveCall({ connectionId: call.connectionId, reason: "learner" });

    await expect(checkGoals(call, TURNS)).resolves.toStrictEqual({ status: "invalid" });

    expect(checkConversationObjectives).not.toHaveBeenCalled();
  });

  it("reviews nothing for a call that never connected, whatever turns it's sent: only connecting claims call time", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);

    await reserveTestCall(conversationId);

    await expect(
      completeLanguageConversation({
        conversationId,
        input: testCallCompletionInput(conversationId, COMPLETION),
        runs: reviewRunsInline,
      }),
    ).resolves.toMatchObject({
      conversation: { result: { brainPower: 0, feedback: null, spokenSeconds: 0 } },
      status: "completed",
    });

    expect(writeConversationFeedback).not.toHaveBeenCalled();
    expect(checkConversationObjectives).not.toHaveBeenCalled();
  });

  it("finishes a call once with feedback, Brain Power, the ledger and speaking evidence", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);

    const first = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const again = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(first).toMatchObject({
      conversation: {
        objectives: [{ met: true }, { met: true }, { met: false }],
        result: {
          brainPower: 20,
          feedback: { ...FEEDBACK, kind: "call" },
          spokenSeconds: 42,
          stars: 2,
        },
        status: "completed",
      },
      status: "completed",
    });

    expect(again).toStrictEqual(first);
    expect(writeConversationFeedback).toHaveBeenCalledOnce();

    const [events, speaking] = await Promise.all([
      prisma.learningEvent.findMany({ where: { kind: "conversation", userId: user.id } }),
      prisma.languageSkillLevel.findUnique({
        where: { userLanguageSkill: { language: "en", skill: "speaking", userId: user.id } },
      }),
    ]);

    expect(events).toHaveLength(1);

    expect(events[0]).toMatchObject({
      brainPower: 20,
      correctAnswers: 2,
      incorrectAnswers: 1,
      seconds: 42,
    });

    expect(speaking).toMatchObject({ windowCorrect: 2, windowTotal: 3 });
  });

  it("records a call's speaking evidence when the settle that wrote it failed and the call is finished again", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);

    const level = await prisma.languageSkillLevel.create({
      data: { language: "en", score: 2, skill: "speaking", startScore: 2, userId: user.id },
    });

    const deletion = deleteLevelOnceWriterWaits(level.id);
    const pid = await deletion.pid;
    const input = testCallCompletionInput(conversationId, COMPLETION);
    const failed = completeLanguageConversation({ conversationId, input, runs: reviewRunsInline });

    try {
      await waitForBlockedStatement(pid, SPEAKING_LEVEL_LOCK);
    } finally {
      deletion.release();
      await deletion.done;
    }

    await expect(failed).resolves.toStrictEqual({ status: "retryable" });

    await expect(
      completeLanguageConversation({ conversationId, input, runs: reviewRunsInline }),
    ).resolves.toMatchObject({ status: "completed" });

    const [events, speaking] = await Promise.all([
      prisma.learningEvent.count({ where: { kind: "conversation", userId: user.id } }),
      prisma.languageSkillLevel.findUnique({
        where: { userLanguageSkill: { language: "en", skill: "speaking", userId: user.id } },
      }),
    ]);

    expect(events).toBe(1);
    expect(speaking).toMatchObject({ windowCorrect: 2, windowTotal: 3 });
  });

  it("celebrates the belt and the tenth of Energy a call reaches, once", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);

    const progress = { currentEnergy: 79.95, lastActiveAt: new Date(), totalBrainPower: 2490n };

    await prisma.userProgress.upsert({
      create: { ...progress, userId: user.id },
      update: progress,
      where: { userId: user.id },
    });

    const input = testCallCompletionInput(conversationId, COMPLETION);

    await expect(
      completeLanguageConversation({ conversationId, input, runs: reviewRunsInline }),
    ).resolves.toMatchObject({
      ceremony: { key: "yellow", kind: "belt" },
      reached: { energy: 80, level: { color: "yellow", level: 1 } },
      status: "completed",
    });

    await expect(
      completeLanguageConversation({ conversationId, input, runs: reviewRunsInline }),
    ).resolves.toMatchObject({ reached: { energy: null, level: null } });
  });

  it("counts the goals marked during the call with the ones the full transcript shows", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    const { conversationId } = call;

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Ask about the deposit"]),
    );

    await checkGoals(call, TURNS);

    vi.mocked(checkConversationObjectives).mockResolvedValueOnce(
      objectivesAnswer(["Book a viewing"]),
    );

    const result = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(result).toMatchObject({
      conversation: { objectives: [{ met: false }, { met: true }, { met: true }] },
    });

    expect(writeConversationFeedback).toHaveBeenCalledWith(
      expect.objectContaining({ objectivesMet: ["Book a viewing", "Ask about the deposit"] }),
    );
  });

  it("keeps the call when the feedback model fails", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);
    vi.mocked(writeConversationFeedback).mockRejectedValue(new Error("model down"));

    const result = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(result).toMatchObject({
      conversation: { result: { feedback: null }, status: "completed" },
    });
  });

  it("plays a language goal's checkpoint as the unit's call and closes it when won", async () => {
    const { goal, plan, user } = await languageGoalFixture();

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    mockSession(user.id);

    const [boss, session] = await Promise.all([
      planItemFixture({ kind: "boss", phase: 1, planId: plan.id, position: 10 }),
      studySessionFixture({ goalId: goal.id, userId: user.id }),
    ]);

    const block = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: {
          kind: "boss",
          mock: false,
          passMark: 0,
          phase: 1,
          rematch: false,
          timeLimitMinutes: null,
        },
        planItemId: boss.id,
      },
      sessionId: session.id,
    });

    const first = await startLanguageConversation({ blockId: block.id, kind: "checkpoint" });
    const again = await startLanguageConversation({ blockId: block.id, kind: "checkpoint" });

    expect(first.status).toBe("ready");
    expect(again).toStrictEqual(first);

    const conversationId = first.status === "ready" ? first.conversationId : "";
    await connectTestCall(conversationId);

    vi.mocked(checkConversationObjectives).mockResolvedValue(
      objectivesAnswer(RENTING_SCENARIO.objectives.map((item) => item.label)),
    );

    const result = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(result).toMatchObject({
      conversation: { kind: "checkpoint", minutes: 2, result: { passed: true, stars: 3 } },
    });

    const [savedBlock, item, event] = await Promise.all([
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
      prisma.planItem.findUniqueOrThrow({ where: { id: boss.id } }),
      prisma.learningEvent.findFirstOrThrow({ where: { kind: "checkpoint", userId: user.id } }),
    ]);

    expect(savedBlock.status).toBe("completed");
    expect(item.status).toBe("done");
    expect(event).toMatchObject({ correctAnswers: 3, lessonKind: "boss" });
  });

  it("schedules a language goal's reached boss as a call, with no questions to pick", async () => {
    const { items, plan, user } = await languageGoalFixture();

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    await prisma.planItem.updateMany({ data: { status: "done" }, where: { planId: plan.id } });

    const boss = await planItemFixture({
      kind: "boss",
      phase: 1,
      planId: plan.id,
      position: 10,
      scheduledFor: new Date("2026-10-13"),
    });

    const planItems = await prisma.planItem.findMany({ where: { planId: plan.id } });

    const scheduled = await loadSessionBosses({
      examBlueprintId: null,
      goal: { kind: "language", targetDate: null },
      graphSkills: planItems.flatMap((item) =>
        item.skillId
          ? [
              {
                area: null,
                lessons: 1,
                name: item.titleSnapshot,
                phase: item.phase,
                skillId: item.skillId,
                weight: null,
              },
            ]
          : [],
      ),
      itemSkillIds: new Map(planItems.map((item) => [item.id, item.skillId ? [item.skillId] : []])),
      items: planItems,
      listeningSkillIds: new Set(),
      phases: [],
      skills: planItems.flatMap((item) =>
        item.skillId
          ? [
              {
                areaId: "language",
                areaTitle: "Language",
                id: item.skillId,
                memberSkillIds: [item.skillId],
                name: item.titleSnapshot,
                order: item.position,
                phase: item.phase,
                prerequisiteIds: [],
                removed: false,
                sectionTitle: null,
              },
            ]
          : [],
      ),
      today: new Date(),
      userId: user.id,
    });

    expect(items).toHaveLength(4);

    expect(scheduled.checkpoints[0]).toMatchObject({
      itemIds: [],
      kind: "finalBoss",
      planItemId: boss.id,
    });
  });

  it("says a checkpoint of another goal kind isn't a call", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const session = await studySessionFixture({ userId: user.id });
    const block = await studySessionBlockFixture({ kind: "checkpoint", sessionId: session.id });

    await expect(
      startLanguageConversation({ blockId: block.id, kind: "checkpoint" }),
    ).resolves.toStrictEqual({ status: "notLanguage" });
  });
});
