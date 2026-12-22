import { type BrandRefusal } from "../_utils/brand-actor";
import { type publishBrandChanges } from "./publish-brand-changes";

/**
 * What came of someone's own edit. `changed`: somebody else changed it first, so nothing was
 * written over. `preparing` and `limitReached` finish later with `publishPreparedChanges`.
 */
export type PublishAnswer =
  | BrandRefusal
  | { batchId: string; status: "limitReached" | "preparing" | "published" }
  | { status: "changed" | "invalid" | "subscriptionNeeded" };

export function toPublishAnswer(
  result: Awaited<ReturnType<typeof publishBrandChanges>>,
): PublishAnswer {
  if (result.status === "published") {
    return result.fixes.every((fix) => fix.status === "applied")
      ? { batchId: result.batchId, status: "published" }
      : { status: "changed" };
  }

  if (result.status === "limitReached" || result.status === "preparing") {
    return { batchId: result.batchId, status: result.status };
  }

  return result.status === "invalid" ||
    result.status === "notFound" ||
    result.status === "tooManyWaiting"
    ? { status: "invalid" }
    : { status: result.status };
}
