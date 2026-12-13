import { type MockOptionView } from "./mock-contract";

export function countOptionQuestions(option: MockOptionView): number {
  const written = option.sections?.filter(({ kind }) => kind === "written") ?? [];

  if (written.some(({ questions }) => questions === null)) {
    return option.questions;
  }

  return written.reduce((total, part) => total + (part.questions ?? 0), option.questions);
}
