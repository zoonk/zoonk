"use server";
import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

export async function loadCalls({ goalId, cursor }: { goalId: string; cursor: string }) {
  if (!uuidSchema().safeParse(goalId).success || !uuidSchema().safeParse(cursor).success) {
    return null;
  }

  const result = await listCalls({ cursor, goalId });
  return result.status === "ready" ? result.history : null;
}
