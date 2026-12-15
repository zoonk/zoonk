import {
  type FreshnessCheck,
  type FreshnessTarget,
  checkFreshness,
} from "@zoonk/core/library/exams/check-freshness";
import { readPublicPages } from "../../research/read-upload-workflow";

export async function checkFreshnessStep(target: FreshnessTarget): Promise<FreshnessCheck> {
  "use step";

  return checkFreshness({ readScan: readPublicPages, target });
}
