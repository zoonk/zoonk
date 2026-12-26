import { type WorkAnswer } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { listGivenQuestions } from "./given-questions";
import { readSavedAnswer } from "./saved-answer";

/** Their own words, or what they wrote on paper: code never marked those. */
export function isForTeacher({ answer, words }: Pick<WorkAnswer, "answer" | "words">): boolean {
  return words !== null || readSavedAnswer(answer).picture !== undefined;
}

/** What a question of a piece of work is worth. */
export function getPoints({ content, questionKey }: { content: unknown; questionKey: string }) {
  const found = listGivenQuestions(content).find(({ id }) => id === questionKey);
  return typeof found?.points === "number" ? found.points : null;
}

/** What a good answer to each question says, for whoever reads theirs. */
export function listExpected(content: unknown): Map<string, string> {
  return new Map(
    listGivenQuestions(content).flatMap((question) => {
      const inside = isJsonObject(question.content) ? question.content : {};
      const expected = [question.correctAnswer, inside.sampleAnswer];
      const text = expected.find((one) => typeof one === "string");
      return text ? [[question.id, text] as const] : [];
    }),
  );
}
