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
import { wordExamWorkflow } from "./word-exam-workflow";

vi.mock("@zoonk/ai/tasks/research/translate-exam-words", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  translateExamWords: vi.fn(),
}));

describe(wordExamWorkflow, () => {
  it("saves missing exam wording in workflow steps and reuses it on a fresh run", async () => {
    const exam = await examBlueprintFixture(EGE_ROW);
    const words = new Map(Object.entries(EGE_WORDS));

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) =>
      taskResult({
        words: Object.fromEntries(lines.map(({ text }) => [text, words.get(text) ?? text])),
      }),
    );

    const args = [{ examBlueprintId: exam.id, language: "en" }] as const;

    const [first, second] = await Promise.all([
      start(wordExamWorkflow, [...args]),
      start(wordExamWorkflow, [...args]),
    ]);

    await Promise.all([first.returnValue, second.returnValue]);

    await expect(
      prisma.examBlueprintWords.findUnique({
        where: { blueprintLanguage: { examBlueprintId: exam.id, language: "en" } },
      }),
    ).resolves.toMatchObject({ words: EGE_WORDS });

    expect(translateExamWords).toHaveBeenCalledOnce();

    vi.mocked(translateExamWords).mockClear();

    const repeated = await start(wordExamWorkflow, [...args]);

    await repeated.returnValue;

    expect(translateExamWords).not.toHaveBeenCalled();
  });
});
