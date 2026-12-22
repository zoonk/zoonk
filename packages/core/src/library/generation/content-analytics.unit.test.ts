import { describe, expect, it } from "vitest";
import { EVERYONE, onlyLearner } from "../private-to";
import { toContentAnalytics } from "./content-analytics";

type Scope = Parameters<typeof toContentAnalytics>[0]["scope"];

function scopeOf(scope: Scope) {
  return toContentAnalytics({ scope, workflowRunId: "run" }).contentScope;
}

// Only "shared" content may reach an AI provider that trains on what it's sent.
describe(toContentAnalytics, () => {
  it("shares only what everyone may read, never a learner's or a company team's", () => {
    expect(scopeOf(EVERYONE)).toBe("shared");
    expect(scopeOf({ visibility: "public" })).toBe("shared");

    expect(scopeOf(onlyLearner("learner"))).toBe("personal");
    expect(scopeOf({ ownerId: null, teamId: "company" })).toBe("personal");
    expect(scopeOf({ visibility: "private" })).toBe("personal");
  });

  it("doesn't compile for a call that leaves out whether it's a team's", () => {
    // @ts-expect-error -- Content with no owner may still be a team's.
    const forgotten: Scope = { ownerId: null };

    expect(forgotten).toBeDefined();
  });
});
