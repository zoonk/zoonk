import { type MockAnswer } from "@zoonk/core/exams/mocks/mock-answer-contract";
import { isMockAnswerPresent } from "@zoonk/core/exams/mocks/mock-answer-presence";
import { type MockDraft } from "@zoonk/core/exams/mocks/mock-view-contract";
import { type MockRunner } from "./mock-context";

export function sameMockAnswer(first: MockAnswer | null, second: MockAnswer | null): boolean {
  return first === second || JSON.stringify(first) === JSON.stringify(second);
}

export function isDraftAnswered(draft: MockDraft | undefined): boolean {
  return isMockAnswerPresent(draft?.answer);
}

export function countsTowardMockProgress(
  {
    drafts,
    failedDrafts,
    savedDrafts,
  }: Pick<MockRunner, "drafts" | "failedDrafts" | "savedDrafts">,
  itemId: string,
): boolean {
  const draft = drafts[itemId];
  const failed = failedDrafts[itemId];

  return (
    draft !== undefined &&
    isDraftAnswered(draft) &&
    (!failed ||
      !sameMockAnswer(draft.answer, failed.answer) ||
      sameMockAnswer(draft.answer, savedDrafts[itemId]?.answer ?? null))
  );
}
