import { AppleSubscriptionError } from "@zoonk/core/subscriptions/apple-subscription-error";
import { describe, expect, it } from "vitest";
import { getAppleNotificationErrorResponse } from "./apple-notification-error";

describe(getAppleNotificationErrorResponse, () => {
  it("keeps provider outages retryable through a server error", () => {
    expect(getAppleNotificationErrorResponse(new AppleSubscriptionError("unavailable"))).toBeNull();
  });
});
