import { type BrandSite } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

/** Long enough to read a jobs page and every job on it. */
const READING_MS = 10 * MS_PER_MINUTE;

/**
 * `reading` until its first job is in, then `arriving` while the others may still come. `empty`: it
 * lists no job we could read. `unreadable`: it never opened.
 */
export type JobsPageState = "arriving" | "empty" | "read" | "reading" | "unreadable";

/** Saving a page clears what was read from the one before, so nothing here is about an older one. */
export function toJobsPageState({
  hasJobs,
  now,
  site: { jobsHash, jobsReadAt, jobsSavedAt },
}: {
  /** At least one job came from the page. */
  hasJobs: boolean;
  now: Date;
  site: Pick<BrandSite, "jobsHash" | "jobsReadAt" | "jobsSavedAt">;
}): JobsPageState {
  const startedAt = jobsReadAt ?? jobsSavedAt;
  const isRecent = startedAt !== null && now.getTime() - startedAt.getTime() < READING_MS;

  if (!jobsReadAt) {
    return isRecent ? "reading" : "unreadable";
  }

  if (isRecent && jobsHash) {
    return hasJobs ? "arriving" : "reading";
  }

  return hasJobs ? "read" : "empty";
}
