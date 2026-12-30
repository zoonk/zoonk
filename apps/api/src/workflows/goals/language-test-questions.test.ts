import { randomUUID } from "node:crypto";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { pickBank } from "@zoonk/core/skill-tests/question-bank";
import { db, foundRow } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import { fillLanguageBatch } from "./language-test-questions";

vi.mock("../audio/voice-shared-clip", () => ({ voiceSharedClip: vi.fn() }));

vi.mock("../language/steps/level-test-bank-steps", () => ({
  checkLevelTestBankQuestionsStep: async ({ questions }: { questions: unknown[] }) => questions,
  writeLevelTestBankPartStep: async () => ({
    provenance: taskResult(null).provenance,
    questions: ["First", "Second", "Third"].map((passage) => ({
      answerIndex: 0,
      level: "C1",
      options: ["Today", "Tomorrow", "Friday", "Monday"],
      passage,
      question: "When?",
      skill: "listening",
    })),
  }),
}));

describe(fillLanguageBatch, () => {
  it("keeps the playable question when a different clip and a different scenario fail", async () => {
    const input = {
      language: "fr",
      moreTime: false,
      target: { kind: "languageLevel", level: "C1", targetLanguage: "de" },
    } as const;

    const pick = async () => foundRow(await pickBank(db, input, [])).request;
    const { scope, languageBatches } = await pick();
    const batch = foundRow(languageBatches.find(({ mode }) => mode === "listening"));

    vi.mocked(generateConversationScenario)
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValue(taskResult(RENTING_SCENARIO));

    vi.mocked(voiceSharedClip).mockImplementation(async ({ language, text }) => {
      if (text === "Second") {
        throw new Error("Unavailable");
      }

      await mediaAssetFixture({
        kind: "audio",
        language,
        reuseKey: getSpeechClipKey({ language, text }),
      });
    });

    await fillLanguageBatch({
      batch: { ...batch, count: 3 },
      scope,
      userId: randomUUID(),
      workflowRunId: randomUUID(),
    });

    const next = await pick();

    expect(next.languageBatches.find(({ mode }) => mode === "listening")?.count).toBe(
      batch.count - 1,
    );
  });
});
