import { type ExamStructure } from "../../library/exams/blueprint-contract";

const CLASS_TEST_QUESTIONS = 10;
const CLASS_TEST_MINUTES = 30;

export function withClassTestMock({
  ownerId,
  structure,
}: {
  ownerId: string | null;
  structure: ExamStructure;
}): ExamStructure {
  if (!ownerId || structure.mock) {
    return structure;
  }

  return {
    ...structure,
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method: "raw" },
      sections: [],
      timeLimitMinutes: CLASS_TEST_MINUTES,
      totalQuestions: CLASS_TEST_QUESTIONS,
    },
  };
}
