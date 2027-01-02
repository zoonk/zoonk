import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { mayChangeSchool } from "../access/run-school-capability";
import { getSchoolContract } from "../plans/get-contract";
import { askBill } from "./ask-bill";
import { type SchoolBill } from "./bill-ask";
import { changePlan } from "./change-plan";

/**
 * What Stripe says of the school's bill, for somebody who sees its money. Null when Stripe doesn't answer, or
 * when a contract or its network pays.
 */
export async function getSchoolBill({
  schoolId,
}: {
  schoolId: string;
}): Promise<SchoolBill | null> {
  "use cache: private";

  const contract = await getSchoolContract({ schoolId });

  if (contract.status !== "ready" || !(contract.data.isCard || contract.data.offers)) {
    return null;
  }

  const { data, error } = await safeAsync(() => askBill({ ask: "read", schoolId }));

  if (error) {
    reportFailure("A school's bill couldn't be read", { error, key: schoolId });
  }

  return data?.bill ?? null;
}

/** For someone back from paying, whose payment Stripe may tell us about later. */
export async function settlePayment({ schoolId }: { schoolId: string }): Promise<boolean> {
  const allowed = await mayChangeSchool(changePlan, { schoolId, what: "checkout" });

  if (allowed.status !== "ready" && allowed.status !== "secondStepNeeded") {
    return false;
  }

  await askBill({ ask: "sync", schoolId });
  return true;
}
