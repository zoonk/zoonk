import {
  gradeMockTypedAnswer,
  listMockTypedAnswers,
} from "@zoonk/core/exams/mocks/grade-mock-typed-answers";
import { settleMock } from "@zoonk/core/exams/mocks/settle-mock";

export async function listMockTypedAnswersStep(input: { mockId: string; userId: string }) {
  "use step";
  return listMockTypedAnswers(input);
}

export async function gradeMockTypedAnswerStep(input: {
  itemId: string;
  mockId: string;
  userId: string;
}) {
  "use step";
  await gradeMockTypedAnswer(input);
}

export async function settleMockStep(input: Parameters<typeof settleMock>[0]) {
  "use step";
  await settleMock(input);
}
