import { type Filter, jsonAt } from "@zoonk/db";

export const NOT_MISTAKE_PRACTICE = {
  RAW: (row) => jsonAt(row.answer, ["practiceMistakeId"]).isNull(),
} satisfies Filter<"attempts">;
