import { AppleStoreError } from "@zoonk/core/subscriptions/apple-store-error";
import { describe, expect, it } from "vitest";
import { getAppleNotificationErrorResponse } from "./apple-notification-error";

describe(getAppleNotificationErrorResponse, () => {
  it("keeps provider outages retryable through a server error", () => {
    expect(getAppleNotificationErrorResponse(new AppleStoreError("unavailable"))).toBeNull();
  });
});
