import { randomUUID } from "node:crypto";
import { expect, test } from "./fixtures";

test.describe("Private file route", () => {
  test("asks a visitor to sign in and doesn't show one learner another's file", async ({
    page,
    userWithoutProgress,
  }) => {
    const path = `/api/files/images/${randomUUID()}/step.webp`;

    const [visitorResponse, otherResponse] = await Promise.all([
      page.request.get(path),
      userWithoutProgress.request.get(path),
    ]);

    expect(visitorResponse.status()).toBe(401);
    expect(otherResponse.status()).toBe(404);
  });
});
