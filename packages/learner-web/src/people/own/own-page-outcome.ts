import { type RefusedUsage, isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { type OwnPageWriteResult } from "@zoonk/core/people/profile/write-result";
import { logWarning } from "@zoonk/utils/logger";

/**
 * How a change to one's own page went. `refused`: words others would read didn't pass: those `texts`, in
 * the things `ids` names. `limited`: too many checks for now. `full`: no room for one more.
 */
export type OwnPageOutcome =
  | { ids: string[]; status: "refused"; texts: string[] }
  | { status: "failed" | "full" | "limited" | "saved" };

export const FAILED: OwnPageOutcome = { status: "failed" };

/** The page itself comes back with the action's own render, so the screen needs only how it went. */
export function toOutcome(result: OwnPageWriteResult | RefusedUsage): OwnPageOutcome {
  if (result.status === "refused") {
    return { ids: result.ids, status: "refused", texts: result.texts };
  }

  if (isRefusedUsage(result)) {
    return { status: "limited" };
  }

  if (result.status === "saved" || result.status === "full") {
    return { status: result.status };
  }

  logWarning(`A change to one's own page didn't save: ${result.status}`);
  return FAILED;
}
