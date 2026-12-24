import { type WorkAnswer } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readSavedAnswer } from "./saved-answer";

/** Their own words, or what they wrote on paper: code never marked those. */
export function isForTeacher({ answer, words }: Pick<WorkAnswer, "answer" | "words">): boolean {
  return words !== null || readSavedAnswer(answer).picture !== undefined;
}

/** What a question of a piece of work is worth. */
export function getPoints({ content, questionKey }: { content: unknown; questionKey: string }) {
  const questions =
    isJsonObject(content) && Array.isArray(content.questions) ? content.questions : [];

  const found = questions.find((one: unknown) => isJsonObject(one) && one.id === questionKey);
  return isJsonObject(found) && typeof found.points === "number" ? found.points : null;
}

/** What a good answer to each question says, for whoever reads theirs. */
export function listExpected(content: unknown): Map<string, string> {
  const questions =
    isJsonObject(content) && Array.isArray(content.questions) ? content.questions : [];

  return new Map(
    questions.flatMap((question: unknown) => {
      if (!isJsonObject(question) || typeof question.id !== "string") {
        return [];
      }

      const inside = isJsonObject(question.content) ? question.content : {};
      const expected = [question.correctAnswer, inside.sampleAnswer];
      const text = expected.find((one) => typeof one === "string");
      return text ? [[question.id, text] as const] : [];
    }),
  );
}
