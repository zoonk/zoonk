import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { typedGrade } from "../../lesson-player/_test-utils/typed-grade";
import { type TypedGrading, findSharedGrade, gradeForEveryone } from "./shared-grades";

const cobalt = {
  acceptedAnswers: ["Co"],
  answer: "CO",
  keyPoints: ["Writes the symbol of cobalt"],
  language: "en",
  practicedLanguage: null,
  question: "What is the symbol of cobalt?",
  sampleAnswer: "Co",
} satisfies TypedGrading;

async function saved(grading: TypedGrading, id?: string) {
  const question = {
    itemId: id ?? (await itemFixture({ format: "typed", skillId: (await skillFixture()).id })).id,
  };

  vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
    taskResult(typedGrade({ feedback: "That's another one.", isCorrect: false, score: 0 }).data),
  );

  await gradeForEveryone({ analytics: undefined, grading, question });
  return question;
}

describe("shared grades", () => {
  it("keeps apart answers and questions a model could grade differently", async () => {
    const question = await saved(cobalt);

    const find = (change: Partial<TypedGrading>) =>
      findSharedGrade({ grading: { ...cobalt, ...change }, question });

    await expect(find({ answer: " cO. " })).resolves.toMatchObject({ isCorrect: false });

    const others = await Promise.all([
      find({ answer: "Co" }),
      find({ answer: "CO₂" }),
      find({ practicedLanguage: "en" }),
      find({ acceptedAnswers: ["CO"] }),
      find({ keyPoints: ["Writes the symbol of carbon monoxide"] }),
      find({ sampleAnswer: "CO" }),
    ]);

    expect(others).toStrictEqual([null, null, null, null, null, null]);
  });

  it("never keeps a long answer, which may say something personal", async () => {
    const long = { ...cobalt, answer: `My name is Ana and ${"I moved here last year ".repeat(4)}` };
    const question = await saved(long);

    await expect(findSharedGrade({ grading: long, question })).resolves.toBeNull();
  });

  it("still grades an answer to a question deleted since the learner missed it", async () => {
    const question = await saved(cobalt, crypto.randomUUID());

    await expect(findSharedGrade({ grading: cobalt, question })).resolves.toBeNull();
  });
});
