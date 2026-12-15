"use server";

import { cancelWebPlus } from "@zoonk/core/subscriptions/web-plus-cancellation";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

export type CancelPlusResult = "canceled" | "failed" | "unavailable";

export async function cancelPlusAction(): Promise<CancelPlusResult> {
  const { data, error } = await safeAsync(() => cancelWebPlus());

  if (error) {
    reportFailure("Failed to cancel Plus", { error, key: "cancelPlusAction" });
    return "failed";
  }

  return data?.status === "canceled" ? "canceled" : "unavailable";
}
