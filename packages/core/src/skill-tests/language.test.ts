import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import {
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/language/gemini-live/gemini-live-session";
import {
  createGptLiveSession,
  isGptLiveAvailable,
} from "@zoonk/ai/tasks/language/gpt-live/gpt-live-session";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { type LiveCallConnection, type SkillTest, db, eq, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getSpeechClipKey } from "../audio/speech-clip-key";
import { connectLanguageConversation } from "../language/conversations/connect-language-conversation";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import { redeemLiveCallSdp } from "../language/conversations/redeem-live-call-sdp";
import { saveLanguageQuestions } from "./language-bank";
import { pickBank } from "./question-bank";
import { answerSkillTest, finishSkillTest, getSkillTest } from "./sitting";
import { answerRow } from "./sitting-state";
import { startSkillTest } from "./start";
import { submitSkillTestTalk, submitSkillTestText } from "./submissions";

const input = {
  language: "pt",
  moreTime: false,
  target: { kind: "languageLevel", level: "A2", targetLanguage: "en" },
} as const;

async function fill() {
  const { request } = foundRow(await pickBank(db, input, []));

  await Promise.all(
    request.languageBatches.map(async (batch) => {
      const questions = Array.from({ length: batch.count }, (_, index) => ({
        answerIndex: 0,
        level: batch.level,
        options: ["Today", "Tomorrow", "Friday", "Monday"],
        passage: `Visit ${index} is today.`,
        question: "When?",
        skill: batch.mode,
        writingPrompt: "Write the landlord a message asking to visit the apartment.",
      }));

      if (batch.mode === "listening") {
        await Promise.all(
          questions.map(({ passage }) =>
            mediaAssetFixture({
              kind: "audio",
              language: "en",
              reuseKey: getSpeechClipKey({ language: "en", text: passage }),
            }),
          ),
        );
      }

      await saveLanguageQuestions({
        batch,
        entries: questions.map((question) => ({
          provenance: taskResult(null).provenance,
          question,
          scenario: { ...RENTING_SCENARIO, hintPairs: [], hints: [] },
        })),
        scope: request.scope,
      });
    }),
  );
}

async function answerAll(
  sitting: SkillTest,
  isCorrect: (index: number) => boolean = () => true,
  questions = sitting.questions,
) {
  await db
    .insert(tables.attempts)
    .values(
      questions.map((question, index) => ({
        ...answerRow(sitting),
        answer: { selectedIndex: 0 },
        durationMs: 10,
        isCorrect: isCorrect(index),
        itemId: question.id,
      })),
    );
}

function gradesAtTheirLevel() {
  vi.mocked(gradeWritingEvidence).mockResolvedValue(
    taskResult({
      awards: [{ award: 1, quote: null, row: 0 }],
      criteria: [],
      elements: [],
      errors: [],
      limits: [],
      nextStep: null,
      zeroKind: null,
      zeroQuote: null,
    }),
  );

  vi.mocked(scoreSpeaking).mockResolvedValue(
    taskResult({
      brief: false,
      criteria: ["interaction", "range"].map((criterion) => ({
        bandHigh: 2,
        bandLow: 2,
        criterion,
        evidence: "",
        tip: "",
      })),
      focus: "interaction",
      heard: true,
    }),
  );
}

function connect(conversationId: string) {
  return connectLanguageConversation({ conversationId, scheduleDeadline: async () => null });
}

async function connectionOf(conversationId: string) {
  const reserved = await connect(conversationId);

  if (reserved.status !== "ready") {
    throw new Error(reserved.status);
  }

  return reserved.setup.connectionId;
}

/** What the app gets for its offer. */
function answered(conversationId: string, connectionId: string) {
  return redeemLiveCallSdp({ connectionId, conversationId, input: { sdp: "test-offer" } });
}

/** A call that was answered `seconds` ago. */
async function talked(
  connectionId: string,
  seconds: number,
  state: LiveCallConnection["state"] = "ended",
) {
  await db
    .update(tables.liveCallConnections)
    .set({
      providerSessionId: `test-session-${connectionId}`,
      startedAt: new Date(Date.now() - seconds * 1000),
      state,
    })
    .where(eq(tables.liveCallConnections.id, connectionId));
}

async function callSeconds(userId: string) {
  const [record] = await db.query.usageRecords.findMany({
    columns: { seconds: true },
    where: { kind: "conversation", userId },
  });

  return record?.seconds;
}

function say(id: string, connectionId: string) {
  return submitSkillTestTalk(id, {
    connectionId,
    spokenSeconds: 20,
    timeZone: "UTC",
    turns: [{ speaker: "learner", text: "Could I visit tomorrow?" }],
  });
}

function callsPause() {
  vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
  vi.mocked(isGptLiveAvailable).mockReturnValue(false);
}

function callsAreBack() {
  vi.mocked(isGeminiLiveAvailable).mockReturnValue(true);
  vi.mocked(isGptLiveAvailable).mockReturnValue(true);
}

async function sit() {
  await fill();
  const user = await userFixture();
  mockSession(user.id);
  await startSkillTest(input);
  const sitting = foundRow(await db.query.skillTests.findFirst({ where: { userId: user.id } }));
  return { conversationId: foundRow(sitting.conversationId), id: sitting.id, sitting, user };
}

describe("a language sitting", () => {
  it("requires two full minutes, protects the reserved call, and requires all four skills independently", async () => {
    await fill();
    const first = await userFixture();
    mockSession(first.id);
    await usageRecordsFixture({ count: 1, kind: "conversation", seconds: 1, userId: first.id });

    await expect(startSkillTest(input)).resolves.toMatchObject({
      decision: { limit: { resource: "callSeconds" }, status: "limitReached" },
      status: "refused",
    });

    await expect(
      db.query.skillTests.findFirst({ where: { userId: first.id } }),
    ).resolves.toBeUndefined();

    const user = await userFixture();
    mockSession(user.id);
    const opened = await startSkillTest(input);

    expect(opened.status).toBe("ready");

    const sitting = foundRow(await db.query.skillTests.findFirst({ where: { userId: user.id } }));
    const { id } = sitting;
    const conversationId = foundRow(sitting.conversationId);

    await expect(connect(conversationId)).resolves.toMatchObject({ status: "conversationEnded" });

    await expect(getLanguageConversation(conversationId)).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { conversation: null, next: { set: { kind: "text" } }, total: 16 },
    });

    await answerAll(sitting, () => true, sitting.questions.slice(0, 8));
    const listening = await getSkillTest(id);

    expect(listening).toMatchObject({
      sitting: {
        next: {
          set: {
            kind: "audio",
            listening: { audio: { url: expect.any(String) }, transcript: null },
          },
        },
      },
    });

    expect(JSON.stringify(listening)).not.toContain("is today.");

    await answerAll(sitting, (index) => index < 5, sitting.questions.slice(8));
    gradesAtTheirLevel();
    const text = "Could I visit the apartment tomorrow?";
    await submitSkillTestText(id, { isDone: false, text: "Could I" });

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { stage: "writing", writing: { text: "Could I", words: 50 } },
    });

    await expect(connect(conversationId)).resolves.toMatchObject({ status: "conversationEnded" });

    const write = () => submitSkillTestText(id, { isDone: true, text });
    await Promise.all([write(), write()]);

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { conversation: { id: conversationId }, result: null, stage: "speaking" },
    });

    const connectionId = await connectionOf(conversationId);

    await expect(callSeconds(user.id)).resolves.toBe(120);

    const talk = () => say(id, connectionId);

    await expect(talk()).resolves.toMatchObject({ status: "invalidItem" });

    await talked(connectionId, 25);
    const resumedId = await connectionOf(conversationId);

    const next = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: resumedId } }),
    );

    expect(next.heldSeconds).toBeGreaterThan(0);
    expect(next.heldSeconds).toBeLessThanOrEqual(95);

    await expect(callSeconds(user.id)).resolves.toBe(120);

    // The time runs out during the call, which is heard out.
    const dueAt = new Date(Date.now() - 60_000);
    await db.update(tables.skillTests).set({ dueAt }).where(eq(tables.skillTests.id, id));

    await db
      .update(tables.liveCallConnections)
      .set({ createdAt: new Date(dueAt.getTime() - 1000) })
      .where(eq(tables.liveCallConnections.id, resumedId));

    await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { stage: "speaking" } });

    await talk();

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { result: null, stage: "finish" },
    });

    expect(gradeWritingEvidence).not.toHaveBeenCalled();
    expect(scoreSpeaking).not.toHaveBeenCalled();

    await Promise.all([finishSkillTest(id), finishSkillTest(id)]);

    expect(gradeWritingEvidence).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text }));
    expect(scoreSpeaking).toHaveBeenCalledOnce();

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { result: { passed: false, skills: ["listening"] } },
    });
  });

  it("writes and holds nothing for a test whose call couldn't start", async () => {
    const user = await userFixture();
    mockSession(user.id);
    callsPause();

    await expect(startSkillTest(input)).resolves.toStrictEqual({ status: "paused" });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it.each([
    {
      fail: async (conversationId: string) => {
        callsPause();

        await expect(connect(conversationId)).resolves.toStrictEqual({ status: "callsPaused" });
      },
      when: "calls are paused",
    },
    {
      fail: async (conversationId: string) => {
        vi.mocked(createGeminiLiveSession).mockRejectedValueOnce(new Error("503"));
        vi.mocked(createGptLiveSession).mockRejectedValueOnce(new Error("503"));

        const connectionId = await connectionOf(conversationId);

        await expect(answered(conversationId, connectionId)).resolves.toMatchObject({
          status: "retryable",
        });
      },
      when: "no provider takes the call",
    },
  ])(
    "costs nobody a try, minutes they didn't talk or what they did when $when",
    async ({ fail }) => {
      const { conversationId, id, sitting, user } = await sit();

      // Asking for the call before its turn, while calls are paused, stops nothing.
      callsPause();
      await connect(conversationId);
      callsAreBack();

      await expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: { dueAt: expect.any(String), stage: "question" },
      });

      await answerAll(sitting);
      await submitSkillTestText(id, { isDone: true, text: "Could I visit tomorrow?" });
      await fail(conversationId);

      await expect(callSeconds(user.id)).resolves.toBe(0);

      await expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: { answered: 16, dueAt: null, stage: "speaking" },
      });

      await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "invalidItem" });

      callsAreBack();

      await expect(startSkillTest(input)).resolves.toStrictEqual({ id, status: "ready" });

      const connectionId = await connectionOf(conversationId);

      await expect(answered(conversationId, connectionId)).resolves.toMatchObject({
        status: "ready",
      });

      await talked(connectionId, 60);

      await expect(callSeconds(user.id)).resolves.toBe(120);

      await say(id, connectionId);

      // A grading that fails is ours too: the test stays as it was, to be sent again.
      gradesAtTheirLevel();
      vi.mocked(scoreSpeaking).mockRejectedValueOnce(new Error("503"));

      await expect(finishSkillTest(id)).rejects.toThrow("503");

      await expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: { result: null, stage: "finish" },
      });

      await finishSkillTest(id);

      await expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: { result: { passed: true } },
      });

      const seconds = await callSeconds(user.id);

      expect(seconds).toBeGreaterThanOrEqual(60);
      expect(seconds).toBeLessThan(120);
    },
  );

  it("stops the clock when a save breaks, unless what was sent broke it", async () => {
    const { id, sitting } = await sit();

    // Its question is gone, which nothing the learner sends can cause.
    const ask = (questions: SkillTest["questions"]) =>
      db.update(tables.skillTests).set({ questions }).where(eq(tables.skillTests.id, id));

    await answerAll(sitting);

    await expect(submitSkillTestText(id, { isDone: false, text: "\u0000" })).rejects.toThrow();

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { dueAt: expect.any(String), stage: "writing" },
    });

    const missing = "01a2bd6f-a144-7a78-95dc-04d2a33b62cc";
    await ask([{ id: missing, skillId: missing }, ...sitting.questions]);

    await expect(
      answerSkillTest(id, { answer: { selectedIndex: 0 }, durationMs: 10, itemId: missing }),
    ).rejects.toThrow("Missing test question");

    await ask(sitting.questions);

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { dueAt: null, stage: "writing" },
    });
  });

  it("charges the time they talked: none for a call never made, all of it for one still going", async () => {
    const late = await sit();

    await db
      .update(tables.skillTests)
      .set({ dueAt: new Date(Date.now() - 60_000) })
      .where(eq(tables.skillTests.id, late.id));

    await finishSkillTest(late.id);

    await expect(getSkillTest(late.id)).resolves.toMatchObject({
      sitting: { result: { passed: false } },
    });

    await expect(callSeconds(late.user.id)).resolves.toBe(0);

    const early = await sit();
    await answerAll(early.sitting);
    await submitSkillTestText(early.id, { isDone: true, text: "Could I visit tomorrow?" });
    const connectionId = await connectionOf(early.conversationId);
    await talked(connectionId, 5, "live");
    await say(early.id, connectionId);
    gradesAtTheirLevel();
    await finishSkillTest(early.id);

    await expect(callSeconds(early.user.id)).resolves.toBe(120);
  });
});
