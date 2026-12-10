import { prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";
import { type PlanChangeQuote } from "../plan-decision-contract";

/** The quote an app showing the change right now holds, which an accept sends back. */
export async function seenQuote(changeId: string): Promise<PlanChangeQuote | null> {
  const change = await prisma.planChange.findUniqueOrThrow({ where: { id: changeId } });
  return getPathQuote(parsePlanChangePayload(change.payload).pathEffect);
}
