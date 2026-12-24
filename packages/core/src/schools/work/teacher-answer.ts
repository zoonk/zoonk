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
