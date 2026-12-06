import { getFromBrowser } from "@/lib/api/browser-api";
import { describe, expect, it, vi } from "vitest";
import { readGoalRebuild } from "./read-goal-rebuild";

vi.mock("@/lib/api/browser-api", () => ({ getFromBrowser: vi.fn() }));

describe(readGoalRebuild, () => {
  it.each(["preparing", "failed", "none"] as const)(
    "reads an audience-only rebuild as %s",
    async (rebuild) => {
      vi.mocked(getFromBrowser).mockResolvedValue(
        Response.json({ audience: { rebuild }, contentCountry: null }),
      );

      await expect(readGoalRebuild("goal")).resolves.toBe(rebuild);
    },
  );
});
