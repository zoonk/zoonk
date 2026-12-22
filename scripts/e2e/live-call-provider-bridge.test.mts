import { describe, expect, it } from "vitest";
import { startLiveCallTestProvider } from "./live-call-provider-bridge.mts";

describe("the no-spend live-call bridge", () => {
  it("says a session it never made is over, so a call an earlier run left open still settles", async () => {
    const bridge = await startLiveCallTestProvider();

    try {
      const response = await fetch(`${bridge.url}/sessions/live_from_earlier/check`, {
        body: "{}",
        method: "POST",
      });

      await expect(response.json()).resolves.toStrictEqual({ standing: "ended" });
    } finally {
      await bridge.close();
    }
  });
});
