import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { toJobsPageState } from "./jobs-page-state";

const now = new Date("2026-12-22T12:00:00Z");
const earlier = new Date(now.getTime() - MS_PER_HOUR);

function stateOf({
  hasJobs = false,
  hash = null,
  readAt = null,
  savedAt = now,
}: {
  hasJobs?: boolean;
  hash?: string | null;
  readAt?: Date | null;
  savedAt?: Date;
}) {
  const site = { jobsHash: hash, jobsReadAt: readAt, jobsSavedAt: savedAt };
  return toJobsPageState({ hasJobs, now, site });
}

describe(toJobsPageState, () => {
  it("waits for a page just saved, and never says it's still reading one that failed", () => {
    expect(stateOf({})).toBe("reading");
    expect(stateOf({ hash: "a", readAt: now })).toBe("reading");
    expect(stateOf({ hasJobs: true, hash: "a", readAt: now })).toBe("arriving");
    expect(stateOf({ hasJobs: true, hash: "a", readAt: earlier })).toBe("read");

    expect(stateOf({ savedAt: earlier })).toBe("unreadable");
    expect(stateOf({ readAt: now })).toBe("empty");
    expect(stateOf({ hash: "a", readAt: earlier })).toBe("empty");
  });
});
