import { type CompanyHold } from "../../teams/money/hold-for-company";

/** Why the company's money wasn't set aside, in the words a page of practice has for it. */
export const HOLD_REFUSALS: Record<
  Exclude<CompanyHold["status"], "held">,
  "full" | "noPlan" | "off"
> = { full: "full", off: "off", personFull: "full", unpaid: "noPlan" };
