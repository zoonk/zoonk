import { deviceStorage } from "../../_utils/device-storage";

type AnswerDraft<TAnswer extends { itemId: string }> = { answers: TAnswer[] };

function isDraft<TAnswer extends { itemId: string }>(
  value: unknown,
): value is AnswerDraft<TAnswer> {
  return (
    typeof value === "object" &&
    value !== null &&
    "answers" in value &&
    Array.isArray(value.answers)
  );
}

export function readAnswerDraft<TAnswer extends { itemId: string }>(key: string): TAnswer[] {
  const draft = deviceStorage.getJson(key);
  return isDraft<TAnswer>(draft) ? draft.answers : [];
}

export function writeAnswerDraft<TAnswer extends { itemId: string }>({
  answers,
  key,
}: {
  answers: TAnswer[];
  key: string;
}) {
  deviceStorage.set(key, JSON.stringify({ answers }));
}

function getRequestIdKey(key: string): string {
  return `${key}:requestId`;
}

/**
 * Kept until the draft is cleared, so a reload after a send whose response never came sends the
 * same id and the run counts once. `fallback` is used when none is kept, and without storage.
 */
export function keepDraftRequestId({ fallback, key }: { fallback: string; key: string }): string {
  const kept = deviceStorage.get(getRequestIdKey(key));

  if (kept) {
    return kept;
  }

  deviceStorage.set(getRequestIdKey(key), fallback);
  return fallback;
}

export function clearAnswerDraft(key: string) {
  deviceStorage.remove(key);
  deviceStorage.remove(getRequestIdKey(key));
}

type DraftQuestion = { format: string; itemId: string; select?: number | "all" | null };

/** A draft an earlier version of the screen wrote can hold another kind's answer, such as a pick for an order. */
function fitsQuestion(answer: object, { format, select }: DraftQuestion): boolean {
  if ("dontKnow" in answer) {
    return true;
  }

  if (format === "order") {
    return "order" in answer;
  }

  if (format === "matchPairs") {
    return "matches" in answer;
  }

  if (format === "trueFalse") {
    return "isTrue" in answer;
  }

  return (select ?? 1) === 1 ? "selectedIndex" in answer : "selectedIndexes" in answer;
}

/**
 * Goes on from the first saved answer that isn't its question's, or isn't of its kind. Stops short
 * of the last question, so a reload while the answers were graded asks it again instead of finishing
 * on its own.
 */
export function getResumableAnswers<TAnswer extends { answer: object; itemId: string }>({
  answers,
  questions,
}: {
  answers: readonly TAnswer[];
  questions: readonly DraftQuestion[];
}): TAnswer[] {
  const differs = answers.findIndex((answer, index) => {
    const question = questions[index];
    return answer.itemId !== question?.itemId || !fitsQuestion(answer.answer, question);
  });

  const prefix = differs === -1 ? answers : answers.slice(0, differs);

  return prefix.slice(0, Math.max(0, questions.length - 1));
}
