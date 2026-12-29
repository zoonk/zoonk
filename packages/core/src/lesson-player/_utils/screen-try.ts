import { type Attempt } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type ScreenTry } from "../lesson-run";

/** Only a covered line's recording says whether the learner looked at it first. */
export function wasLineCovered(saved: unknown): boolean {
  return isJsonObject(saved) && typeof saved.usedHelp === "boolean";
}

/** A saved answer as the rules for missed screens read it. */
export function toScreenTry({
  answer,
  isCorrect,
}: Pick<Attempt, "answer" | "isCorrect">): ScreenTry {
  return { answerKind: getString(answer, "kind"), fromMemory: wasLineCovered(answer), isCorrect };
}
