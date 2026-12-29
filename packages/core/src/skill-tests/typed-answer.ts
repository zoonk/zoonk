import { toTypedAnswerKey } from "@zoonk/ai/tasks/grading/typed-answer-match";

export function acceptsTestAnswer({
  acceptedAnswers,
  answer,
  language,
}: {
  acceptedAnswers: readonly string[];
  answer: string;
  language: string;
}): boolean {
  const key = toTypedAnswerKey(answer, language);
  return key.length > 0 && acceptedAnswers.some((text) => toTypedAnswerKey(text, language) === key);
}
