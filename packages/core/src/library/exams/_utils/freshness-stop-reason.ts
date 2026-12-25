import { type FreshnessStopReason } from "../check-freshness";

export function getExamStopReason({
  learners,
  stop,
  url,
}: {
  learners: number;
  stop: "examPassed" | null;
  url: string | null | undefined;
}): FreshnessStopReason | null {
  if (stop) {
    return stop;
  }

  if (learners === 0) {
    return "noLearners";
  }

  return url ? null : "noUrl";
}

export function getSourceStopReason({
  inUse,
  replaced,
  url,
}: {
  inUse: boolean;
  replaced: boolean;
  url: string | null | undefined;
}): FreshnessStopReason | null {
  if (replaced) {
    return "replaced";
  }

  if (!url) {
    return "noUrl";
  }

  return inUse ? null : "noLearners";
}
