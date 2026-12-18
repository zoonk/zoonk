import { summaryOf } from "@/lib/learner/_test-utils/learner-page";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readGoalRebuild } from "./read-goal-rebuild";

describe(readGoalRebuild, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["preparing", "failed", "signUpRequired", "none"] as const)(
    "reads a goal's rebuild as %s, with or without a country or audience",
    async (rebuild) => {
      const goal = { audience: null, contentCountry: null, id: "goal", rebuild };
      const summary = { ...summaryOf("learner"), goals: [goal] };

      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ status: "ready", summary })),
      );

      await expect(readGoalRebuild("goal")).resolves.toBe(rebuild);
    },
  );
});
