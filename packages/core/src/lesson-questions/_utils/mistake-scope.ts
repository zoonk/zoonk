import { type Filter, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";

export function getQuestionMistakeId(snapshot: unknown): string | undefined {
  return isJsonObject(snapshot) && typeof snapshot.mistakeId === "string"
    ? snapshot.mistakeId
    : undefined;
}

export function mistakeQuestionWhere(mistakeId: string | undefined) {
  return {
    RAW: (row) => {
      const saved = jsonAt(row.contextSnapshot, ["mistakeId"]);
      return mistakeId ? saved.eq(mistakeId) : saved.isNull();
    },
  } satisfies Filter<"lessonQuestions">;
}
