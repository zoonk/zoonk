import { type JsonObject, isJsonObject } from "@zoonk/utils/json";

type StoredQuestion = JsonObject & { id: string };

/** The questions of a piece of work as they were saved, whichever kind asked them. */
export function listGivenQuestions(content: unknown): StoredQuestion[] {
  const questions =
    isJsonObject(content) && Array.isArray(content.questions) ? content.questions : [];

  return questions.filter(
    (question: unknown): question is StoredQuestion =>
      isJsonObject(question) && typeof question.id === "string",
  );
}
