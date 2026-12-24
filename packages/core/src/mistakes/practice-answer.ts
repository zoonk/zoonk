import { type Filter, jsonAt } from "@zoonk/db";

export const NOT_MISTAKE_PRACTICE: Filter<"Attempt"> = (attempt, tools) =>
  jsonAt(tools, attempt.answer, ["practiceMistakeId"]).isNull();
