import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import {
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import {
  createGptLiveSession,
  isGptLiveAvailable,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import {
  type HeardSpeech,
  listenToGptLiveSession,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-sideband";
import { type LiveCallConnection, type SkillTest, db, eq, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getSpeechClipKey } from "../audio/speech-clip-key";
import { getLongestCallSeconds } from "../entitlements/limits";
import { connectLanguageConversation } from "../language/conversations/connect-language-conversation";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import { redeemGptLiveSdp } from "../language/conversations/gpt-live/gpt-live-calls";
import { redeemLanguageCallSdp } from "../language/conversations/redeem-language-call-sdp";
import { hearTestCall } from "./heard-calls";
import { saveLanguageQuestions } from "./language-bank";
import { pickBank } from "./question-bank";
import { answerSkillTest, finishSkillTest, getSkillTest, resumeSkillTest } from "./sitting";
import { answerRow } from "./sitting-state";
import { passRules } from "./skill-test-contract";
import { startSkillTest } from "./start";
import { submitSkillTestTalk, submitSkillTestText } from "./submissions";

const TEXT = "Could I visit the apartment tomorrow? I have a few questions. ".repeat(5).trim();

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
  return redeemLanguageCallSdp({
    connectionId,
    conversationId,
    hearCall: async () => null,
    input: { sdp: "test-offer" },
  });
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

const LEARNER = {
  endMs: 24_000,
  speaker: "learner",
  startMs: 4000,
  text: "Could I visit tomorrow?",
} as const;

/** After a breath, which is still speaking. */
const GOES_ON = {
  endMs: 26_000,
  speaker: "learner",
  startMs: 24_500,
  text: " Or on Friday?",
} as const;

const CHARACTER = {
  endMs: 3000,
  speaker: "character",
  startMs: 1000,
  text: "Hello, who's calling?",
} as const;

/** Our server's line to the call: it joins, hears these pieces and the call ends. */
async function hears(connectionId: string, speech: readonly HeardSpeech[]) {
  vi.mocked(listenToGptLiveSession).mockImplementationOnce(async ({ onJoin, onSpeech }) => {
    onJoin();
    speech.forEach((piece) => onSpeech(piece));
  });

  await hearTestCall({ connectionId });
}

async function callOf(sittingId: string) {
  const rows = await db.query.attempts.findMany({
    columns: { answer: true },
    where: { focusTestId: sittingId, itemId: { isNull: true } },
  });

  return rows.find(({ answer }) => isJsonObject(answer) && answer.kind === "speaking")?.answer;
}

function callsPause() {
  vi.mocked(isGeminiLiveAvailable).mockReturnValue(false);
  vi.mocked(isGptLiveAvailable).mockReturnValue(false);
}

function callsAreBack() {
  vi.mocked(isGeminiLiveAvailable).mockReturnValue(true);
  vi.mocked(isGptLiveAvailable).mockReturnValue(true);
}

/** Somebody who subscribes, as starting a test takes. */
async function subscriberFixture() {
  const user = await userFixture();
  await subscriptionFixture({ referenceId: user.id });
  return user;
}

async function sit() {
  await fill();
  const user = await subscriberFixture();
  mockSession(user.id);
  await startSkillTest(input);
  const sitting = foundRow(await db.query.skillTests.findFirst({ where: { userId: user.id } }));
  return { conversationId: foundRow(sitting.conversationId), id: sitting.id, sitting, user };
}

async function sitToTheCall() {
  const { conversationId, id, sitting } = await sit();
  await answerAll(sitting);
  await submitSkillTestText(id, { isDone: true, text: TEXT });
  return { connectionId: await connectionOf(conversationId), id };
}

/** The test's time was up a minute ago, a second after this call was made. */
async function runOutDuring({ connectionId, id }: { connectionId: string; id: string }) {
  const dueAt = new Date(Date.now() - 60_000);
  await db.update(tables.skillTests).set({ dueAt }).where(eq(tables.skillTests.id, id));

  await db
    .update(tables.liveCallConnections)
    .set({ createdAt: new Date(dueAt.getTime() - 1000) })
    .where(eq(tables.liveCallConnections.id, connectionId));
}

// Handing a call in waits for its last words, which these calls already had or never will.
vi.mock("node:timers/promises", () => ({ setTimeout: async () => null }));

describe("a language sitting", () => {
  it("requires two full minutes, protects the reserved call, and requires all four skills independently", async () => {
    await fill();
    const first = await subscriberFixture();
    mockSession(first.id);

    await usageRecordsFixture({
      count: 1,
      kind: "conversation",
      seconds: getLongestCallSeconds("plus") - passRules.callSeconds + 1,
      userId: first.id,
    });

    await expect(startSkillTest(input)).resolves.toMatchObject({
      decision: { limit: { resource: "callSeconds" }, status: "limitReached" },
      status: "refused",
    });

    await expect(
      db.query.skillTests.findFirst({ where: { userId: first.id } }),
    ).resolves.toBeUndefined();

    const user = await subscriberFixture();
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
    const text = TEXT;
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

    const talk = () => submitSkillTestTalk(id);

    await expect(talk()).resolves.toMatchObject({ status: "invalidItem" });

    await talked(connectionId, 25);
    await hears(connectionId, [CHARACTER, LEARNER, GOES_ON]);
    const resumedId = await connectionOf(conversationId);

    const next = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: resumedId } }),
    );

    expect(next.heldSeconds).toBeGreaterThan(0);
    expect(next.heldSeconds).toBeLessThanOrEqual(95);

    await expect(callSeconds(user.id)).resolves.toBe(120);

    // The time runs out during the call, which is heard out.
    await runOutDuring({ connectionId: resumedId, id });

    await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { stage: "speaking" } });

    await talk();

    await expect(callOf(id)).resolves.toMatchObject({
      spokenSeconds: 22,
      turns: [
        { speaker: "character", text: CHARACTER.text },
        { speaker: "learner", text: LEARNER.text + GOES_ON.text },
      ],
    });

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
    const user = await subscriberFixture();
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
      await submitSkillTestText(id, { isDone: true, text: TEXT });
      await fail(conversationId);

      await expect(callSeconds(user.id)).resolves.toBe(0);

      await expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: {
          answered: 16,
          conversation: null,
          dueAt: null,
          secondsLeft: expect.any(Number),
          stage: "paused",
        },
      });

      await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "invalidItem" });

      callsAreBack();

      // They come back nine days later, with half an hour left.
      const pausedAt = new Date(Date.now() - 9 * MS_PER_DAY);
      const dueAt = new Date(pausedAt.getTime() + 30 * MS_PER_MINUTE);

      await db
        .update(tables.skillTests)
        .set({ dueAt, pausedAt })
        .where(eq(tables.skillTests.id, id));

      await expect(startSkillTest(input)).resolves.toStrictEqual({ id, status: "ready" });
      await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { secondsLeft: 1800 } });

      const now = Date.now();
      await Promise.all([resumeSkillTest(id), resumeSkillTest(id)]);
      const resumed = foundRow(await db.query.skillTests.findFirst({ where: { id } }));

      expect(resumed.pausedAt).toBeNull();
      expect(resumed.dueAt.getTime() - now).toBeGreaterThanOrEqual(30 * MS_PER_MINUTE);
      expect(resumed.dueAt.getTime() - now).toBeLessThan(31 * MS_PER_MINUTE);

      const connectionId = await connectionOf(conversationId);

      await expect(answered(conversationId, connectionId)).resolves.toMatchObject({
        status: "ready",
      });

      await talked(connectionId, 60);

      await expect(callSeconds(user.id)).resolves.toBe(120);

      await hears(connectionId, [CHARACTER, LEARNER]);
      await submitSkillTestTalk(id);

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

  it("never stops the clock for a refused offer, a call cut short or words nobody heard", async () => {
    const { conversationId, id, sitting, user } = await sit();
    await answerAll(sitting);
    await submitSkillTestText(id, { isDone: true, text: TEXT });

    const isRunning = () =>
      expect(getSkillTest(id)).resolves.toMatchObject({
        sitting: { dueAt: sitting.dueAt.toISOString(), stage: "speaking" },
      });

    const refused = Object.assign(new Error("invalid offer"), { statusCode: 400 });
    vi.mocked(createGptLiveSession).mockRejectedValueOnce(refused);

    await expect(
      answered(conversationId, await connectionOf(conversationId)),
    ).resolves.toMatchObject({ status: "retryable" });

    await isRunning();

    // The first store apps' way in has nobody listening, so it never takes a test's call.
    await expect(
      redeemGptLiveSdp({
        connectionId: await connectionOf(conversationId),
        conversationId,
        input: { sdp: "test-offer" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await isRunning();

    const short = await connectionOf(conversationId);
    await talked(short, 2);

    await expect(submitSkillTestTalk(id)).resolves.toMatchObject({ status: "invalidItem" });

    await isRunning();

    await expect(callOf(id)).resolves.toBeUndefined();

    // Gone before our line joined, with its row left open: the app's doing, so its time counts.
    const left = await connectionOf(conversationId);
    await talked(left, 60);
    vi.mocked(listenToGptLiveSession).mockResolvedValueOnce();
    await hearTestCall({ connectionId: left });

    await expect(submitSkillTestTalk(id)).resolves.toMatchObject({ status: "invalidItem" });

    await isRunning();

    // Our line failed while the call went on, so it costs nothing and is made again.
    const lost = await connectionOf(conversationId);
    await talked(lost, 30);
    vi.mocked(listenToGptLiveSession).mockRejectedValueOnce(new Error("The line dropped."));

    await expect(hearTestCall({ connectionId: lost })).rejects.toThrow("The line dropped.");

    await expect(submitSkillTestTalk(id)).resolves.toMatchObject({ status: "ready" });

    await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { stage: "paused" } });
    await expect(callOf(id)).resolves.toBeUndefined();

    const again = foundRow(
      await db.query.liveCallConnections.findFirst({
        where: { id: await connectionOf(conversationId) },
      }),
    );

    // Only the call they left spent anything, and neither the short one nor ours did.
    expect(again.heldSeconds).toBeGreaterThan(50);
    expect(again.heldSeconds).toBeLessThanOrEqual(60);
    await expect(callSeconds(user.id)).resolves.toBeGreaterThanOrEqual(60);
  });

  it("goes on with a call its line dropped from, without saying anything twice", async () => {
    const { connectionId, id } = await sitToTheCall();
    await talked(connectionId, 60);

    vi.mocked(listenToGptLiveSession).mockImplementationOnce(async ({ onJoin, onSpeech }) => {
      onJoin();
      onSpeech(CHARACTER);
      throw new Error("The line dropped.");
    });

    await expect(hearTestCall({ connectionId })).rejects.toThrow("The line dropped.");

    await hears(connectionId, [CHARACTER, LEARNER]);
    await submitSkillTestTalk(id);

    await expect(callOf(id)).resolves.toMatchObject({
      turns: [{ speaker: "character" }, { speaker: "learner" }],
    });
  });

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
      sitting: { dueAt: null, stage: "paused", writing: null },
    });

    // The next save that goes through starts it again.
    await submitSkillTestText(id, { isDone: false, text: "Could I" });

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { dueAt: expect.any(String), stage: "writing", writing: { text: "Could I" } },
    });
  });

  it("keeps a short text as a draft until time runs out and grades it against the assigned length", async () => {
    const { id, sitting } = await sit();
    await answerAll(sitting);
    const handIn = () => submitSkillTestText(id, { isDone: true, text: "Hi." });

    await expect(handIn()).resolves.toMatchObject({ status: "invalidItem" });
    await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { stage: "writing" } });

    const endedAgo = (ms: number) =>
      db
        .update(tables.skillTests)
        .set({ dueAt: new Date(Date.now() - ms) })
        .where(eq(tables.skillTests.id, id));

    await endedAgo(1000);

    await expect(handIn()).resolves.toMatchObject({ status: "ready" });

    // Sent again, it was saved. Other words weren't.
    await endedAgo(60_000);

    await expect(handIn()).resolves.toMatchObject({ status: "ready" });

    await expect(
      submitSkillTestText(id, { isDone: true, text: "Hi. Bye." }),
    ).resolves.toMatchObject({ status: "invalidItem" });

    gradesAtTheirLevel();
    await finishSkillTest(id);

    expect(vi.mocked(gradeWritingEvidence).mock.calls.at(-1)?.[0]).toMatchObject({
      context: expect.stringMatching(/50\D+1\b/u),
      text: "Hi.",
    });
  });

  it("gives the result once the last call ended after the time was up, with what was said in it", async () => {
    const { connectionId, id } = await sitToTheCall();
    await talked(connectionId, 30, "live");
    await hears(connectionId, [CHARACTER, LEARNER]);
    await runOutDuring({ connectionId, id });

    await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "invalidItem" });

    await db
      .update(tables.liveCallConnections)
      .set({ endedAt: new Date(), state: "ended" })
      .where(eq(tables.liveCallConnections.id, connectionId));

    // One that dropped ends the same way, and they can still call back.
    await expect(getSkillTest(id)).resolves.toMatchObject({ sitting: { stage: "speaking" } });

    gradesAtTheirLevel();

    await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "ready" });

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { result: { passed: true } },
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
    await submitSkillTestText(early.id, { isDone: true, text: TEXT });
    const connectionId = await connectionOf(early.conversationId);
    await talked(connectionId, 5, "live");
    await hears(connectionId, [CHARACTER, LEARNER]);
    await submitSkillTestTalk(early.id);
    gradesAtTheirLevel();
    await finishSkillTest(early.id);

    await expect(callSeconds(early.user.id)).resolves.toBe(120);
  });
});
