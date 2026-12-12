import { getCourseStartRemedy } from "@/components/public/course-start-remedy";
import { postAsLearner } from "@/lib/api/learner-api";
import { describe, expect, it, vi } from "vitest";
import { startPlanLinkGoal } from "./start-plan-link-goal";

vi.mock("@/lib/api/learner-api", () => ({ postAsLearner: vi.fn() }));

describe("Starting a shared plan", () => {
  it.each([
    ["SIGN_UP_REQUIRED", undefined, "signUpRequired", "signUp"],
    ["SLOW_DOWN", undefined, "slowDown", null],
    ["GOAL_LIMIT_REACHED", { period: "total", resource: "goal", tier: "guest" }, "guest", "signUp"],
    [
      "GOAL_LIMIT_REACHED",
      { period: "total", resource: "activeGoals", tier: "free" },
      "activeGoals",
      "upgrade",
    ],
    ["GOAL_LIMIT_REACHED", { period: "day", resource: "goal", tier: "free" }, "dailyGoals", null],
    ["GOAL_LIMIT_REACHED", { period: "day", resource: "goal", tier: "plus" }, "dailyGoals", null],
    [
      "GOAL_LIMIT_REACHED",
      { period: "rolling30Days", resource: "goal", tier: "free" },
      "monthlyGoals",
      "subscribe",
    ],
  ] as const)("offers the next step for %s %j", async (code, details, reason, remedy) => {
    vi.mocked(postAsLearner).mockResolvedValue({
      json: { error: { code, details } },
      ok: false,
      status: code === "SIGN_UP_REQUIRED" ? 403 : 429,
    });

    const result = await startPlanLinkGoal({ input: {}, planId: crypto.randomUUID() });

    expect(result).toMatchObject({ reason, status: "limitReached" });
    expect(result.status !== "started" && getCourseStartRemedy(result)).toBe(remedy);
  });
});
