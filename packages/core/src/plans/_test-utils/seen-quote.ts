import { prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";

/** The quote an app showing the change right now holds, which an accept sends back. */
export async function seenQuote(changeId: string): Promise<string | null> {
  const change = await prisma.orm.public.PlanChange.where({ id: changeId }).firstOrThrow();
  return getPathQuote(parsePlanChangePayload(change.payload).pathEffect);
}
