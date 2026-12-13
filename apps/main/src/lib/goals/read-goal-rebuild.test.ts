import { summaryOf } from "@/lib/learner/_test-utils/learner-page";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readGoalRebuild } from "./read-goal-rebuild";

describe(readGoalRebuild, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["preparing", "failed", "none"] as const)(
    "reads an audience-only rebuild as %s",
    async (rebuild) => {
      const goal = { audience: { rebuild }, contentCountry: null, id: "goal" };
      const summary = { ...summaryOf("learner"), goals: [goal] };

      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ status: "ready", summary })),
      );

      await expect(readGoalRebuild("goal")).resolves.toBe(rebuild);
    },
  );
});
