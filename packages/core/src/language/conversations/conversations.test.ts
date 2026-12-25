import { randomUUID } from "node:crypto";
import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import { writeConversationFeedback } from "@zoonk/ai/tasks/language/conversation-feedback";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestCalls,
  connectTestCall,
  reserveTestCall,
  testCallCompletionInput,
} from "../../_test-utils/connect-test-call";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { reviewRunsInline } from "../../_test-utils/review-runs";
import { getUsageCounts, loadUsageTotals } from "../../entitlements/_utils/usage-counts";
import { getDailySpendBudgetMicros, getEstimatedCostMicros } from "../../entitlements/limits";
import { type ConversationTurn } from "../../live-calls/conversation-turn-contract";
import { endLiveCall } from "../../live-calls/end-live-call";
import { answerMistakePractice } from "../../mistakes/answer-mistake-practice";
import { mistakeListInputSchema } from "../../mistakes/contract";
import { getMistakePractice } from "../../mistakes/get-mistake-practice";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import { pick } from "../../stops/_test-utils/path-goal";
import { startedLiveCalls } from "./_test-utils/started-live-calls";
import { writeTestCall } from "./_test-utils/write-test-call";
import { checkLanguageConversationObjectives } from "./check-language-conversation-objectives";
import { completeLanguageConversation } from "./complete-language-conversation";
import { getCallPage } from "./get-call-page";
import { getLanguageConversation } from "./get-language-conversation";
import { listCalls } from "./list-calls";
import { listUnitCalls } from "./list-unit-calls";
import { prepareCall } from "./prepare-call";
import { writePersonalScenario } from "./prepare-language-calls";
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
  { speaker: "character" as const, text: "Yes, it is." },
  { speaker: "learner" as const, text: "Can I see it on Saturday?" },
];

const GOODBYE_TURNS = [
  ...TURNS,
  { speaker: "learner" as const, text: "Thank you, bye!" },
  { speaker: "character" as const, text: "Bye, see you Saturday!" },
];

const COMPLETION = { spokenSeconds: 42, timeZone: "America/Sao_Paulo", turns: TURNS };

function goodbyeAnswer(goodbye: boolean) {
  return {
    data: { goodbye },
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

const CONVERSATION_UPDATE = /^update "language_conversations"/u;
const SPEAKING_LEVEL_LOCK = /FROM "language_skill_levels"[\s\S]+FOR UPDATE/u;

/** Holds the call's row, so checks that read it wait at their claim in the order they were sent. */
function holdConversationRow(conversationId: string) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM language_conversations WHERE id = ${conversationId}::uuid FOR UPDATE`,
    );

    const [backend] = (await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)).rows;

    held.resolve(backend?.pid ?? 0);
    await released.promise;
  });

  done.catch((error: unknown) => held.reject(error));
  return { done, pid: held.promise, release: () => released.resolve(null) };
}

function deleteLevelOnceWriterWaits(levelId: string) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM language_skill_levels WHERE id = ${levelId}::uuid FOR UPDATE`,
    );

    const [backend] = (await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)).rows;

    held.resolve(backend?.pid ?? 0);
    await released.promise;
    await tx.delete(tables.languageSkillLevels).where(eq(tables.languageSkillLevels.id, levelId));
  });

  done.catch((error: unknown) => held.reject(error));
  return { done, pid: held.promise, release: () => released.resolve(null) };
}

describe("language conversations", () => {
  beforeEach(async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-10-13T12:00:00Z"));

    vi.mocked(checkCallGoodbye).mockResolvedValue(goodbyeAnswer(false));

    vi.mocked(writeConversationFeedback).mockResolvedValue({
      data: { ...REVIEW, understood: 2 },
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });
  });

  afterEach(cleanupTestCalls);

  it("lists only reached units before any call exists, and no calls once the day's time is used", async () => {
    const { arriving, goal, plan, renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const getCalls = () => listUnitCalls({ goalId: goal.id });
    const { result, writes } = await countDatabaseStatements(getCalls);

    expect(writes).toBe(0);

    expect(result).toMatchObject({
      calls: { call: { limit: null }, current: { chapterId: arriving.id }, earlier: [] },
    });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ chapterId: arriving.id, planId: plan.id }));

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros: 1,
        createdAt: new Date(),
        generated: false,
        kind: "conversation",
        seconds: 120,
        targetId: randomUUID(),
        userId: user.id,
      });

    await expect(getCalls()).resolves.toMatchObject({
      calls: {
        call: { limit: { period: "day" }, minutes: [] },
        current: { chapterId: renting.id, character: RENTING_SCENARIO.character.name },
        earlier: [{ chapterId: arriving.id }],
      },
    });

    await expect(
      prepareCall({ chapterId: arriving.id, goalId: goal.id, kind: "practice" }),
    ).resolves.toMatchObject({ status: "limitReached" });
  });

  it("never puts a meaning on the wrong phrase, including old calls that only have hints", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const id = await startPractice(renting.id);
    const hints = ["Hello", "Goodbye"];

    const hintPairs = [
      { meaning: "Olá", phrase: "Hello" },
      { meaning: "Tchau", phrase: "Goodbye" },
    ];

    async function meanings(pairs?: typeof hintPairs) {
      await db
        .update(tables.languageConversations)
        .set({ scenario: { ...RENTING_SCENARIO, hints, ...(pairs && { hintPairs: pairs }) } })
        .where(eq(tables.languageConversations.id, id));

      const read = await getLanguageConversation(id);

      if (read.status !== "ready") {
        throw new Error(read.status);
      }

      expect(read.conversation.hints).toStrictEqual(hints);

      return read.conversation.hintMeanings;
    }

    await expect(meanings()).resolves.toBeUndefined();
    await expect(meanings(hintPairs.toReversed())).resolves.toBeUndefined();
    await expect(meanings(hintPairs.slice(1))).resolves.toBeUndefined();
    await expect(meanings(hintPairs)).resolves.toStrictEqual(["Olá", "Tchau"]);
  });

  it("previews a unit without starting it and refuses to call a different scenario after a region change", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const input = { chapterId: renting.id, goalId: goal.id, kind: "practice" } as const;
    const { result, writes } = await countDatabaseStatements(() => getCallPage(input));

    expect(writes).toBe(0);

    expect(result).toMatchObject({
      page: { intro: { title: RENTING_SCENARIO.title } },
      status: "ready",
    });

    if (result.status !== "ready" || !result.page.previewId) {
      throw new Error("Missing preview");
    }

    await db.update(tables.goals).set({ targetRegion: "GB" }).where(eq(tables.goals.id, goal.id));

    await expect(
      startLanguageConversation({ ...input, minutes: 2, previewId: result.page.previewId }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(getCallPage(input)).resolves.toMatchObject({
      page: { intro: null, topics: renting.objectives },
    });

    await expect(prepareCall(input)).resolves.toMatchObject({
      status: "preparing",
      writing: { targetRegion: "GB" },
    });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);

    expect(generateConversationScenario).not.toHaveBeenCalled();
  });

  it("identifies the task in an unwritten paper without starting or unlocking it", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);

    await db
      .update(tables.goals)
      .set({ details: { examName: "DELE" }, targetLanguage: "es", title: "DELE B2" })
      .where(eq(tables.goals.id, goal.id));

    const task = { goalId: goal.id, kind: "examSpeaking", task: "t1" } as const;

    await expect(getCallPage(task)).resolves.toMatchObject({
      page: {
        activity: "weighProposals",
        conversationId: null,
        plusRequired: true,
        topics: [expect.stringContaining("Valorar propuestas")],
      },
      status: "ready",
    });

    await expect(prepareCall(task)).resolves.toMatchObject({ status: "plusRequired" });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("pages past calls once each when they finished together", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);
    const endedAt = new Date();

    const ids = Array.from({ length: 21 }, () => randomUUID())
      .toSorted()
      .toReversed();

    if (ids.length > 0) {
      await db
        .insert(tables.languageConversations)
        .values(
          ids.map((id) => ({
            endedAt,
            goalId: goal.id,
            id,
            kind: "practice" as const,
            language: "pt",
            level: "A2",
            minutes: 2,
            scenario: RENTING_SCENARIO,
            startedAt: endedAt,
            status: "completed" as const,
            targetLanguage: "en",
            titleSnapshot: RENTING_SCENARIO.title,
            userId: user.id,
          })),
        );
    }

    const first = await listCalls({ goalId: goal.id });

    if (first.status !== "ready" || !first.history.nextCursor) {
      throw new Error("Missing first page");
    }

    const next = await listCalls({ cursor: first.history.nextCursor, goalId: goal.id });

    if (next.status !== "ready") {
      throw new Error(next.status);
    }

    expect(next.history.nextCursor).toBeNull();

    expect(
      [...first.history.items, ...next.history.items].map((item) => item.conversationId),
    ).toStrictEqual(ids);
  });

  it("claims a private situation once across concurrent submissions and keeps it available without starting a call", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);
    const source = { goalId: goal.id, kind: "personal", scenarioId: randomUUID() } as const;
    const input = { ...source, situation: "Book a viewing" };
    const [first, second] = await Promise.all([prepareCall(input), prepareCall(input)]);

    if (first.status !== "preparing" || first.writing.kind !== "personal") {
      throw new Error(first.status);
    }

    expect(second).toStrictEqual(first);
    expect(JSON.stringify(first.writing)).not.toContain(input.situation);

    await expect(
      prepareCall({ ...input, situation: "A different situation" }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(listUnitCalls({ goalId: goal.id })).resolves.toMatchObject({
      calls: { personal: { scenarioId: source.scenarioId, title: input.situation } },
    });

    vi.mocked(generateConversationScenario).mockResolvedValue({
      data: RENTING_SCENARIO,
      provenance: PROVENANCE,
      systemPrompt: "",
      usage: undefined as never,
      userPrompt: "",
    });

    await writeTestCall(first.writing);
    await writeTestCall(first.writing);

    expect(generateConversationScenario).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "personal" }),
        situation: input.situation,
      }),
    );

    await expect(prepareCall(input)).resolves.toMatchObject({
      page: { intro: { title: RENTING_SCENARIO.title } },
      status: "ready",
    });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);

    const started = await startLanguageConversation({ ...source, minutes: 2 });

    if (started.status !== "ready") {
      throw new Error(started.status);
    }

    await expect(getLanguageConversation(started.conversationId)).resolves.toMatchObject({
      conversation: { scenarioId: source.scenarioId, unit: null },
    });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ generated: true, seconds: 0, targetId: first.writing.draftId }]);

    await expect(listCalls({ goalId: goal.id })).resolves.toMatchObject({ history: { items: [] } });

    const stranger = await languageGoalFixture();
    mockSession(stranger.user.id);

    await expect(getCallPage(source)).resolves.toMatchObject({ status: "notFound" });

    await expect(getCallPage({ ...source, goalId: stranger.goal.id })).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(startLanguageConversation({ ...source, minutes: 2 })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("rejoins the admitted situation after it uses the rest of the daily budget, but refuses another one", async () => {
    const { goal, user } = await languageGoalFixture();
    mockSession(user.id);

    const input = {
      goalId: goal.id,
      kind: "personal",
      scenarioId: randomUUID(),
      situation: "Order breakfast",
    } as const;

    await expect(prepareCall({ goalId: goal.id, kind: "personal" })).resolves.toMatchObject({
      status: "notFound",
    });

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros:
          getDailySpendBudgetMicros("free") -
          getEstimatedCostMicros({ generated: true, kind: "conversation" }),
        createdAt: new Date(),
        generated: true,
        kind: "assist",
        targetId: randomUUID(),
        userId: user.id,
      });

    const first = await prepareCall(input);

    if (first.status !== "preparing" || first.writing.kind !== "personal") {
      throw new Error(first.status);
    }

    await expect(prepareCall(input)).resolves.toStrictEqual(first);

    const attempt = { ...first.writing, attemptId: randomUUID() };
    vi.mocked(generateConversationScenario).mockRejectedValue(new Error("Writing failed"));

    await expect(writePersonalScenario(attempt)).rejects.toThrow("Writing failed");
    await expect(writePersonalScenario(attempt)).rejects.toThrow("Writing failed");

    await expect(writePersonalScenario({ ...attempt, attemptId: randomUUID() })).resolves.toBe(
      false,
    );

    expect(generateConversationScenario).toHaveBeenCalledTimes(2);

    await expect(prepareCall({ ...input, scenarioId: randomUUID() })).resolves.toMatchObject({
      status: "limitReached",
    });

    await expect(startLanguageConversation({ ...input, minutes: 2 })).resolves.toMatchObject({
      status: "limitReached",
    });
  });

  it.each([
    { cap: 7, period: "rolling30Days", tier: "free" },
    { cap: 30, period: "day", tier: "plus" },
  ])(
    "admits just one last $tier situation without using call minutes",
    async ({ cap, period, tier }) => {
      const { goal, user } = await languageGoalFixture();

      if (tier === "plus") {
        await db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });
      }

      mockSession(user.id);

      await db
        .insert(tables.usageRecords)
        .values(
          Array.from({ length: cap - 1 }, () => ({
            costMicros: getEstimatedCostMicros({ generated: true, kind: "conversation" }),
            createdAt: new Date(),
            generated: true,
            kind: "conversation" as const,
            targetId: randomUUID(),
            userId: user.id,
          })),
        );

      const requests = ["Order breakfast", "Rent a bicycle"].map((situation) => ({
        goalId: goal.id,
        kind: "personal" as const,
        scenarioId: randomUUID(),
        situation,
      }));

      const results = await Promise.all(requests.map((input) => prepareCall(input)));
      const admitted = results.findIndex(({ status }) => status === "preparing");

      expect(results).toContainEqual(
        expect.objectContaining({
          limit: expect.objectContaining({ period, resource: "aiSpend", tier }),
          status: "limitReached",
        }),
      );

      const request = requests[admitted];

      if (!request) {
        throw new Error("Neither situation was admitted");
      }

      await expect(prepareCall(request)).resolves.toStrictEqual(results[admitted]);

      await expect(
        db.$count(tables.learnerCallScenarios, eq(tables.learnerCallScenarios.userId, user.id)),
      ).resolves.toBe(1);

      const totals = await loadUsageTotals({
        client: db,
        includeReservations: true,
        now: new Date(),
        userId: user.id,
      });

      expect(getUsageCounts(totals, "conversation")).toMatchObject({
        secondsLast30Days: 0,
        secondsToday: 0,
      });
    },
  );

  it("never leaves a reusable draft when guest access or the writing budget refuses it", async () => {
    const { goal, user } = await languageGoalFixture();

    const input = {
      goalId: goal.id,
      kind: "personal",
      scenarioId: randomUUID(),
      situation: "Check in at a hotel",
    } as const;

    mockGuestSession(user.id);

    await expect(prepareCall(input)).resolves.toMatchObject({ status: "limitReached" });

    mockSession(user.id);

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros: getDailySpendBudgetMicros("free") - 1,
        createdAt: new Date(),
        generated: true,
        kind: "assist",
        targetId: randomUUID(),
        userId: user.id,
      });

    await expect(prepareCall(input)).resolves.toMatchObject({
      limit: { resource: "aiSpend" },
      status: "limitReached",
    });

    await expect(
      db.$count(tables.learnerCallScenarios, eq(tables.learnerCallScenarios.userId, user.id)),
    ).resolves.toBe(0);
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

    await db.update(tables.goals).set({ targetRegion: "US" }).where(eq(tables.goals.id, goal.id));
    const shared = await getLanguageConversation(await startPractice(renting.id));

    await db.update(tables.goals).set({ targetRegion: "GB" }).where(eq(tables.goals.id, goal.id));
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

  it("speaks the goal's country as it was when the call started, through a reconnect, its checks and its feedback, addressed as the learner chose", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    await Promise.all([
      db.update(tables.goals).set({ targetRegion: "GB" }).where(eq(tables.goals.id, goal.id)),
      learningProfileFixture({ addressForm: "feminine", userId: user.id }),
      db
        .insert(tables.conversationScenarios)
        .values({
          chapterId: renting.id,
          content: RENTING_SCENARIO,
          level: "A2",
          model: "test",
          promptVersion: "test",
          runId: "test",
          targetRegion: "GB",
        }),
    ]);

    const { conversationId } = await connectPractice(renting.id);
    await db.update(tables.goals).set({ targetRegion: null }).where(eq(tables.goals.id, goal.id));

    vi.setSystemTime(new Date(Date.now() + 30_000));
    const { setup } = await connectTestCall(conversationId);
    await checkGoals({ connectionId: setup.connectionId, conversationId }, TURNS);

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const sessions = startedLiveCalls();

    expect(sessions).toHaveLength(2);

    expect(sessions.map((session) => session.instructions)).toStrictEqual([
      expect.stringContaining("Speak only English (United Kingdom)"),
      expect.stringContaining("Speak only English (United Kingdom)"),
    ]);

    expect(setup.script.cues.opening).toContain("as a native speaker of English (United Kingdom)");

    expect(writeConversationFeedback).toHaveBeenCalledWith(
      expect.objectContaining({ addressForm: "feminine", targetRegion: "GB" }),
    );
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

  it("gives guests no live calls", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const conversationId = await startPractice(renting.id);
    mockGuestSession(user.id);

    await expect(reserveTestCall(conversationId)).resolves.toMatchObject({
      status: "limitReached",
    });

    expect(startedLiveCalls()).toStrictEqual([]);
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

    expect(checkCallGoodbye).toHaveBeenCalledOnce();

    const longer = [
      ...TURNS,
      { speaker: "character" as const, text: "Sure. Anything else?" },
      { speaker: "learner" as const, text: "How much is the deposit?" },
    ];

    await check(longer);

    expect(checkCallGoodbye).toHaveBeenCalledTimes(2);

    expect(vi.mocked(checkCallGoodbye).mock.calls[1]?.[0]).toMatchObject({
      turns: longer.slice(2),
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

    expect(checkCallGoodbye).toHaveBeenCalledOnce();
  });

  it("checks a call for goodbyes about as often as its minutes hold exchanges", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    const learnerTurn = { speaker: "learner" as const, text: "And the deposit?" };

    await Array.from({ length: 9 }, (_, index) => index + 1).reduce(
      (previous, extra) =>
        previous.then(() =>
          checkGoals(call, [...TURNS, ...Array.from({ length: extra }, () => learnerTurn)]),
        ),
      Promise.resolve<unknown>(null),
    );

    expect(checkCallGoodbye).toHaveBeenCalledTimes(8);
  });

  it("returns only a mutual goodbye on practice calls, with no progress cue", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const call = await connectPractice(renting.id);
    vi.mocked(checkCallGoodbye).mockResolvedValueOnce(goodbyeAnswer(true));

    await expect(checkGoals(call, GOODBYE_TURNS)).resolves.toStrictEqual({
      check: { goodbye: true },
      status: "ready",
    });
  });

  it("checks goodbyes only on the learner's live connection of the call", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const notConnected = await startPractice(renting.id);
    await reserveTestCall(notConnected);

    const reservation = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { conversationId: notConnected } }),
    );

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

    expect(checkCallGoodbye).not.toHaveBeenCalled();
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
    expect(checkCallGoodbye).not.toHaveBeenCalled();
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
        result: { brainPower: 20, feedback: { ...FEEDBACK, kind: "call" }, spokenSeconds: 42 },
        status: "completed",
      },
      status: "completed",
    });

    expect(again).toStrictEqual(first);
    expect(writeConversationFeedback).toHaveBeenCalledOnce();

    const [events, speaking] = await Promise.all([
      db.query.learningEvents.findMany({ where: { kind: "conversation", userId: user.id } }),
      db.query.languageSkillLevels.findFirst({
        where: { language: "en", skill: "speaking", userId: user.id },
      }),
    ]);

    expect(events).toHaveLength(1);

    expect(events[0]).toMatchObject({
      brainPower: 20,
      correctAnswers: 0,
      incorrectAnswers: 0,
      seconds: 42,
    });

    expect(speaking).toMatchObject({ windowCorrect: 3, windowTotal: 3 });

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversationId } }).then(foundRow),
    ).resolves.toMatchObject({
      feedback: { kind: "call" },
      objectivesMet: [],
      spoke: true,
      unitEvidence: true,
    });
  });

  it("asks a call's mistake again from the next day, once, and fixes it on the right reply", async () => {
    freezeClock();
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);
    const input = testCallCompletionInput(conversationId, COMPLETION);

    await completeLanguageConversation({ conversationId, input, runs: reviewRunsInline });
    await completeLanguageConversation({ conversationId, input, runs: reviewRunsInline });

    const notebook = await listCurrentUserMistakes(
      mistakeListInputSchema.parse({ goalId: goal.id, status: "open" }),
    );

    expect(notebook).toMatchObject({
      counts: { open: 1 },
      mistakes: [
        {
          skill: { id: conversationId, name: RENTING_SCENARIO.title },
          snapshot: {
            answer: "It is available?",
            correctAnswer: "Is it available?",
            explanation: "Em perguntas, o verbo vem antes do sujeito.",
            question: "Hi! Are you calling about the apartment?",
          },
        },
      ],
    });

    vi.setSystemTime(Date.now() + MS_PER_DAY);

    const practice = await getMistakePractice({
      goalId: goal.id,
      includeAllFormats: true,
      skillId: conversationId,
      timeZone: "UTC",
    });

    const entry = practice.status === "ready" ? practice.practice[0] : undefined;
    const step = entry?.lesson?.step;

    if (!entry || step?.kind !== "check") {
      throw new Error("Expected the call's mistake to be asked");
    }

    const right = step.content.options.find((option) => option.text === "Is it available?");

    await expect(
      answerMistakePractice({
        input: {
          answer: { kind: "check", optionId: right?.id ?? "" },
          attemptId: randomUUID(),
          durationMs: 4000,
          stepId: step.id,
          timeZone: "UTC",
        },
        mistakeId: entry.mistakeId,
      }),
    ).resolves.toMatchObject({ feedback: { fixed: true, isCorrect: true } });
  });

  it("records a call's speaking evidence when the settle that wrote it failed and the call is finished again", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);
    const { conversationId } = await connectPractice(renting.id);

    const level = foundRow(
      await db
        .insert(tables.languageSkillLevels)
        .values({ language: "en", score: 2, skill: "speaking", startScore: 2, userId: user.id })
        .returning(),
    );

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

    await expect(failed).resolves.toStrictEqual({ error: expect.any(Error), status: "retryable" });

    await expect(
      completeLanguageConversation({ conversationId, input, runs: reviewRunsInline }),
    ).resolves.toMatchObject({ status: "completed" });

    const [events, speaking] = await Promise.all([
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ kind: "conversation", userId: user.id }),
      ),
      db.query.languageSkillLevels.findFirst({
        where: { language: "en", skill: "speaking", userId: user.id },
      }),
    ]);

    expect(events).toBe(1);
    expect(speaking).toMatchObject({ windowCorrect: 3, windowTotal: 3 });

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversationId } }).then(foundRow),
    ).resolves.toMatchObject({
      feedback: { kind: "call" },
      objectivesMet: [],
      spoke: true,
      unitEvidence: true,
    });
  });

  it("plays a language goal's checkpoint as the unit's call and closes it when won", async () => {
    const { checkpoints, goal, renting, user } = await languageGoalFixture();
    const closer = pick(checkpoints, 1);

    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });

    mockSession(user.id);
    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: {
          chapterId: renting.id,
          kind: "boss",
          mock: false,
          passMark: 0,
          rematch: false,
          timeLimitMinutes: null,
        },
        planItemId: closer.id,
      },
      sessionId: session.id,
    });

    const first = await startLanguageConversation({ blockId: block.id, kind: "checkpoint" });
    const again = await startLanguageConversation({ blockId: block.id, kind: "checkpoint" });

    expect(first.status).toBe("ready");
    expect(again).toStrictEqual(first);

    const conversationId = first.status === "ready" ? first.conversationId : "";
    await connectTestCall(conversationId);

    const result = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    expect(result).toMatchObject({
      conversation: { kind: "checkpoint", minutes: 2, result: { brainPower: 420 } },
    });

    const [savedBlock, item, event] = await Promise.all([
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: closer.id } }).then(foundRow),
      db.query.learningEvents
        .findFirst({ where: { kind: "checkpoint", userId: user.id } })
        .then(foundRow),
    ]);

    expect(savedBlock.status).toBe("completed");
    expect(item.status).toBe("done");
    expect(event).toMatchObject({ correctAnswers: 1, incorrectAnswers: 0, lessonKind: "boss" });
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

  it("tells the call's end which onboarding mission its review finished, though the review ran apart", async () => {
    const { renting, user } = await languageGoalFixture();
    mockSession(user.id);

    await db
      .insert(tables.onboardingMissions)
      .values({ done: ["languageGoal", "pronunciation", "levelTest"], userId: user.id });

    const { conversationId } = await connectPractice(renting.id);

    const completed = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, COMPLETION),
      runs: reviewRunsInline,
    });

    const { reviewRunId } = foundRow(
      await db.query.languageConversations.findFirst({ where: { id: conversationId } }),
    );

    expect(completed).toMatchObject({ onboardingMissions: { finished: ["languages"] } });

    await expect(reviewRunsInline.outcome(reviewRunId ?? "")).resolves.toMatchObject({
      onboardingFinished: ["languages"],
    });
  });
});
