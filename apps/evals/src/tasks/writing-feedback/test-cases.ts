import { type TestCase } from "@/lib/types";
import { type WritingFeedbackInput } from "@zoonk/ai/tasks/grading/writing-feedback";
import walks from "./walks.json";

export const TEST_CASES: TestCase<unknown, WritingFeedbackInput>[] = walks.flatMap(
  ({ answers, parts, ...exercise }) =>
    answers.map(({ expectations, id, texts }) => ({
      expectations,
      id,
      userInput: {
        ...exercise,
        parts: parts.map((part, index) => ({ ...part, text: texts[index] ?? "" })),
      },
    })),
);
