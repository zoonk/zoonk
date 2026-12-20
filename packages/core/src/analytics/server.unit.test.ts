import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackServerEvent } from "./server";
import { buildSharedEventProperties } from "./shared-properties";

vi.unmock("./server");

const posthogClient = vi.hoisted(() => ({ capture: vi.fn(), shutdown: vi.fn() }));

vi.mock("posthog-node", () => ({
  PostHog: vi.fn(
    class {
      capture = posthogClient.capture;
      shutdown = posthogClient.shutdown;
    },
  ),
}));

const shared = buildSharedEventProperties({ isGuest: false, locale: "pt", platform: "web" });

describe(trackServerEvent, () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://posthog.test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "project-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("never fails the caller and still closes the client when PostHog throws", async () => {
    posthogClient.capture.mockImplementationOnce(() => {
      throw new Error("PostHog is down");
    });

    await expect(
      trackServerEvent({
        distinctId: "user-id",
        name: "Sign In Completed",
        person: { analyticsDisabled: false },
        shared,
      }),
    ).resolves.toBeUndefined();

    expect(posthogClient.shutdown).toHaveBeenCalledOnce();
  });
});
