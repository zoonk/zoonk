import { useLearnerAllowance } from "../../_components/allowance-context";
import { findShownAllowance } from "../../_components/allowance-item";
import { useLiveLimit } from "../../_components/live-limit";

/** A free learner's uploads, once three or fewer are left, and the limit once none are. */
export function useShownUploads() {
  const uploads = findShownAllowance({ allowance: useLearnerAllowance(), kind: "upload" });
  const limit = useLiveLimit(uploads?.limit ?? null);
  return uploads?.limit && !limit ? null : uploads;
}
