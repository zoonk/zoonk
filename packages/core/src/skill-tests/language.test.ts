import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { db, eq, foundRow, tables } from "@zoonk/db";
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
import { saveLanguageQuestions } from "./language-bank";
import { pickBank } from "./question-bank";
import { answerRow, finishSkillTest, getSkillTest } from "./sitting";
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

    const connect = () =>
      connectLanguageConversation({ conversationId, scheduleDeadline: async () => null });

    await expect(connect()).resolves.toMatchObject({ status: "conversationEnded" });

    await expect(getLanguageConversation(conversationId)).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { conversationId: null, next: { set: { kind: "text" } }, total: 16 },
    });

    await db
      .insert(tables.attempts)
      .values(
        sitting.questions
          .slice(0, 8)
          .map((question) => ({
            ...answerRow(sitting),
            answer: { selectedIndex: 0 },
            durationMs: 10,
            isCorrect: true,
            itemId: question.id,
          })),
      );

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

    await db
      .insert(tables.attempts)
      .values(
        sitting.questions
          .slice(8)
          .map((question, index) => ({
            ...answerRow(sitting),
            answer: { selectedIndex: 0 },
            durationMs: 10,
            isCorrect: index < 5,
            itemId: question.id,
          })),
      );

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

    const write = () => submitSkillTestText(id, { text: "Could I visit the apartment tomorrow?" });
    await Promise.all([write(), write()]);

    expect(gradeWritingEvidence).toHaveBeenCalledOnce();

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { conversationId, result: null, stage: "speaking" },
    });

    const reserved = await connect();

    if (reserved.status !== "ready") {
      throw new Error(reserved.status);
    }

    const { connectionId } = reserved.setup;

    const usage = await db.query.usageRecords.findMany({
      columns: { seconds: true },
      where: { kind: "conversation", userId: user.id },
    });

    expect(usage).toStrictEqual([{ seconds: 120 }]);

    const talk = () =>
      submitSkillTestTalk(id, {
        connectionId,
        spokenSeconds: 20,
        timeZone: "UTC",
        turns: [{ speaker: "learner", text: "Could I visit tomorrow?" }],
      });

    await expect(talk()).resolves.toMatchObject({ status: "invalidItem" });

    await db
      .update(tables.liveCallConnections)
      .set({
        providerSessionId: "test-session",
        startedAt: new Date(Date.now() - 25_000),
        state: "ended",
      })
      .where(eq(tables.liveCallConnections.id, connectionId));

    const resumed = await connect();

    if (resumed.status !== "ready") {
      throw new Error(resumed.status);
    }

    const next = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: resumed.setup.connectionId } }),
    );

    expect(next.heldSeconds).toBeGreaterThan(0);
    expect(next.heldSeconds).toBeLessThanOrEqual(95);

    await expect(
      db.query.usageRecords.findMany({
        columns: { seconds: true },
        where: { kind: "conversation", userId: user.id },
      }),
    ).resolves.toStrictEqual(usage);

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

    await talk();

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { result: null, stage: "finish" },
    });

    await finishSkillTest(id);

    await expect(getSkillTest(id)).resolves.toMatchObject({
      sitting: { result: { passed: false, skills: ["listening"] } },
    });
  });
});
