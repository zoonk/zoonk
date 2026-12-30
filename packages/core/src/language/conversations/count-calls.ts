import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { finishedCalls } from "./_utils/finished-calls";

/** GET-only, after ownership authorization. */
export async function countCalls(scope: { goalId: string; userId: string }): Promise<number> {
  const where = await finishedCalls(scope);
  return db.$count(tables.languageConversations, matching.languageConversations(where));
}
