import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { taskResult } from "../_test-utils/recorded-outputs";
import { repairExamWordsWorkflow } from "./repair-exam-words-workflow";

vi.mock("@zoonk/ai/tasks/research/translate-exam-words", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  translateExamWords: vi.fn(),
}));

describe(repairExamWordsWorkflow, () => {
  it("saves missing exam wording in workflow steps and reuses it on a fresh run", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const words = new Map(Object.entries(EGE_WORDS));

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) =>
      taskResult({
        words: Object.fromEntries(lines.map(({ text }) => [text, words.get(text) ?? text])),
      }),
    );

    const args = [{ examBlueprintId: exam.id, language: "en" }] as const;
    const run = await start(repairExamWordsWorkflow, [...args]);

    await run.returnValue;

    await expect(
      prisma.examBlueprintWords.findUnique({
        where: { blueprintLanguage: { examBlueprintId: exam.id, language: "en" } },
      }),
    ).resolves.toMatchObject({ words: EGE_WORDS });

    expect(translateExamWords).toHaveBeenCalledTimes(2);

    vi.mocked(translateExamWords).mockClear();

    const repeated = await start(repairExamWordsWorkflow, [...args]);

    await repeated.returnValue;

    expect(translateExamWords).not.toHaveBeenCalled();
  });
});
