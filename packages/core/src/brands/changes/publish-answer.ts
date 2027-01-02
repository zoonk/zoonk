import { type BrandRefusal } from "../_utils/brand-actor";
import { type publishBrandChanges } from "./publish-brand-changes";

/**
 * What came of someone's own edit. `published` with no `batchId` was live already, so nothing takes
 * it back. `changed`: somebody else changed it first, so nothing was written over. `kept` names the
 * fields that happened to while the rest went live. `finishing` (some of it couldn't be written yet),
 * `preparing` and `limitReached` finish later with `publishPreparedChanges`.
 */
export type PublishAnswer = Answered | { status: "published" };

type Answered =
  | BrandRefusal
  | {
      batchId: string;
      kept?: string[];
      status: "finishing" | "limitReached" | "preparing" | "published";
    }
  | { status: "changed" | "invalid" | "subscriptionNeeded" };

export function toPublishAnswer(result: Awaited<ReturnType<typeof publishBrandChanges>>): Answered {
  if (result.status === "published") {
    if (result.fixes.some((fix) => fix.status === "approved")) {
      return { batchId: result.batchId, status: "finishing" };
    }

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
