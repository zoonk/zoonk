import { listPricesAt } from "@zoonk/ai/pricing/call-cost";

/** Today's, so a run costs what an announced change makes it cost. */
export const PRICES = listPricesAt(new Date());
