import { AppleSubscriptionError } from "@zoonk/core/subscriptions/apple-subscription-error";
import { describe, expect, it } from "vitest";
import { getAppleSubscriptionErrorResponse } from "./apple-subscription-error";

describe(getAppleSubscriptionErrorResponse, () => {
  it("keeps provider outages retryable through the shared internal boundary", () => {
    expect(getAppleSubscriptionErrorResponse(new AppleSubscriptionError("unavailable"))).toBeNull();
  });
});
