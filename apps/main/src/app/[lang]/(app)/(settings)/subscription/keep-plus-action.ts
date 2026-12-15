"use server";

import { keepWebPlus } from "@zoonk/core/subscriptions/web-plus-cancellation";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

export type KeepPlusResult = "failed" | "kept" | "unavailable";

export async function keepPlusAction(): Promise<KeepPlusResult> {
  const { data, error } = await safeAsync(() => keepWebPlus());

  if (error) {
    reportFailure("Failed to keep Plus", { error, key: "keepPlusAction" });
    return "failed";
  }

  return data?.status === "kept" ? "kept" : "unavailable";
}
