import { type Attempt } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type ScreenTry } from "../lesson-run";

/** A saved answer as the rules for missed screens read it. Only a covered line's recording says whether the learner looked. */
export function toScreenTry({
  answer,
  isCorrect,
}: Pick<Attempt, "answer" | "isCorrect">): ScreenTry {
  return {
    answerKind: getString(answer, "kind"),
    fromMemory: isJsonObject(answer) && typeof answer.usedHelp === "boolean",
    isCorrect,
  };
}
