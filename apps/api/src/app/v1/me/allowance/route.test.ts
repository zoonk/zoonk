import { conversationRefusalError } from "@/lib/language-errors";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { describe, expect, it } from "vitest";

describe("rolling allowances", () => {
  it.each(["callSeconds", "aiSpend"] as const)(
    "preserves the call refusal shape for rolling %s",
    async (resource) => {
      const availableAt = new Date("2026-12-20T12:00:00Z");

      const response = conversationRefusalError({
        limit: { availableAt, limit: 300, period: "rolling30Days", resource, tier: "free" },
        status: "limitReached",
      });

      expect(response?.status).toBe(429);

      await expect(response?.json()).resolves.toMatchObject({
        error: {
          code: "CONVERSATION_LIMIT_REACHED",
          details: { availableAt: availableAt.toISOString(), period: "rolling30Days", resource },
        },
      });
    },
  );

  it.each([
    ["free", 402],
    ["guest", 403],
    ["plus", 429],
  ] as const)("preserves %s usage status and serializes the date", async (tier, status) => {
    const availableAt = new Date("2026-12-20T12:00:00Z");

    const response = usageDecisionError({
      limit: { availableAt, limit: 10, period: "rolling30Days", resource: "mindMap", tier },
      status: "limitReached",
    });

    expect(response.status).toBe(status);

    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "USAGE_LIMIT_REACHED",
        details: { limit: { availableAt: availableAt.toISOString(), period: "rolling30Days" } },
      },
    });
  });
});
