import { MAX_ONBOARDING_ANSWER_LENGTH } from "@zoonk/core/view-models/onboarding/onboarding-limits";
import { isJsonObject } from "@zoonk/utils/json";
import { deviceStorage } from "../../_utils/device-storage";

/** The first answer has its own Continue, but the pair goes to the server together. */
export function followUpDraft(goalId: string) {
  const key = `zoonk:follow-up:${goalId}`;

  return {
    clear: () => deviceStorage.remove(key),
    keep: (question: string, previous: string, answer: string) =>
      deviceStorage.set(key, JSON.stringify({ answer, previous, question })),
    read(question: string, previous: string) {
      const draft = deviceStorage.getJson(key);

      return isJsonObject(draft) &&
        draft.question === question &&
        draft.previous === previous &&
        typeof draft.answer === "string" &&
        draft.answer.length <= MAX_ONBOARDING_ANSWER_LENGTH
        ? draft.answer
        : null;
    },
    saved(answer: string) {
      const draft = deviceStorage.getJson(key);

      if (isJsonObject(draft) && draft.answer === answer) {
        deviceStorage.remove(key);
      }
    },
  };
}
