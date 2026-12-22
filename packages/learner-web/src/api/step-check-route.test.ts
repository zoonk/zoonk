import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postCheck } from "./step-check-route";

function sendCheck(body: unknown) {
  const request = new Request("http://localhost:9000/api/steps/step/checks", {
    body: JSON.stringify(body),
    headers: { Host: "localhost:9000", Origin: "http://localhost:9000" },
    method: "POST",
  });

  return postCheck(request, { params: Promise.resolve({ stepId: crypto.randomUUID() }) });
}

describe("lesson step check route", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [401, "failed"],
    [503, "failed"],
    [409, "refused"],
    [404, "refused"],
    [422, "refused"],
  ])(
    "maps API status %i to %s so only recoverable answers stay queued",
    async (status, expected) => {
      vi.stubGlobal("fetch", async () => new Response(null, { status }));

      const response = await sendCheck({
        answer: { kind: "check", optionId: "right" },
        attemptId: crypto.randomUUID(),
        durationMs: 4000,
        runId: crypto.randomUUID(),
        timeZone: "UTC",
      });

      await expect(response.json()).resolves.toStrictEqual({ status: expected });
    },
  );

  it("refuses an answer no retry can fix", async () => {
    const response = await sendCheck({ answer: { kind: "check" } });

    await expect(response.json()).resolves.toStrictEqual({ status: "refused" });
  });
});
