import { db, foundRow } from "@zoonk/db";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";

/** The quote an app showing the change right now holds, which an accept sends back. */
export async function seenQuote(changeId: string): Promise<string | null> {
  const change = foundRow(await db.query.planChanges.findFirst({ where: { id: changeId } }));
  return getPathQuote(parsePlanChangePayload(change.payload).pathEffect);
}
