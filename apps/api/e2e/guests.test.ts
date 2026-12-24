import { and, prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { createGuest } from "./helpers/bearer";

test.describe("Guests API", () => {
  let baseURL: string;

  test.beforeAll(() => {
    baseURL = process.env.E2E_BASE_URL ?? "";
  });

  test("creates a guest who can use the product within the guest allowance", async () => {
    const { guestApi } = await createGuest(baseURL);

    const [allowance, profile, again] = await Promise.all([
      guestApi.get("/v1/me/allowance"),
      guestApi.get("/v1/me/learning-profile"),
      guestApi.post("/v1/guests"),
    ]);

    await expect(allowance.json()).resolves.toMatchObject({
      generatedLessons: { limit: 1, used: 0 },
      tier: "guest",
    });

    expect(profile.status()).toBe(200);
    expect(again.status()).toBe(409);

    await guestApi.dispose();
  });

  test("moves the guest's profile to the account they sign up with", async () => {
    const { guestApi, token } = await createGuest(baseURL);

    await guestApi.patch("/v1/me/learning-profile", {
      data: { buddy: { kind: "otto", name: "Octo" } },
    });

    const guest = await prisma.orm.public.UserLearningProfile.where((row) =>
      and(
        row.buddyKind.eq("otto"),
        row.user.some((user) =>
          and(
            user.isAnonymous.eq(true),
            user.sessions.some((session) => session.token.eq(token)),
          ),
        ),
      ),
    ).firstOrThrow();

    const email = `e2e-guest-${uniqueTag()}@zoonk.test`;

    const signUp = await guestApi.post("/v1/auth/sign-up/email", {
      data: { email, name: "E2E Guest", password: "password123" },
      headers: { Origin: new URL(baseURL).origin },
    });

    expect(signUp.ok()).toBe(true);

    await expect(
      prisma.orm.public.UserLearningProfile.where((row) =>
        row.user.some((user) => user.email.eq(email)),
      ).first(),
    ).resolves.toMatchObject({ buddyKind: "otto", buddyName: "Octo" });

    await expect(prisma.orm.public.User.where({ id: guest.userId }).first()).resolves.toBeNull();

    await guestApi.dispose();
  });
});
