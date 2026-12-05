import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { recordGenerationWait } from "./record-generation-wait";

describe(recordGenerationWait, () => {
  it("records nothing without a session", async () => {
    mockSession(null);

    await expect(
      recordGenerationWait({ contentKind: "curriculum", milliseconds: 40_000 }),
    ).resolves.toStrictEqual({ status: "unauthorized" });

    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});
