import { type Filter, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";

export function getQuestionMistakeId(snapshot: unknown): string | undefined {
  return isJsonObject(snapshot) && typeof snapshot.mistakeId === "string"
    ? snapshot.mistakeId
    : undefined;
}

export function mistakeQuestionWhere(mistakeId: string | undefined): Filter<"LessonQuestion"> {
  return (question, tools) => {
    const asked = jsonAt(tools, question.contextSnapshot, ["mistakeId"]);
    return mistakeId === undefined ? asked.isNull() : asked.eq(mistakeId);
  };
}
