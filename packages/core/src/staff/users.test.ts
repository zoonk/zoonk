import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { findStaffUser } from "./users";

// The API route suite verifies real CLI tokens; these tests isolate user lookup rules.
vi.mock("./get-staff-actor", () => ({
  getStaffActor: async () => ({ clientId: "zoonk-cli", status: "ready", userId: "staff-fixture" }),
}));

describe("staff user lookup", () => {
  it("treats percent signs and underscores as literal lookup characters", async () => {
    const marker = randomUUID().slice(0, 8);
    const user = await userFixture({ email: `abc${marker}@wild.test` });
    await prisma.user.update({ data: { username: `abc${marker}` }, where: { id: user.id } });

    await Promise.all(
      ["%", `_bc${marker}@wild.test`, `_bc${marker}`].map(async (query) => {
        await expect(findStaffUser({ query })).resolves.toStrictEqual({
          status: "ready",
          user: null,
        });
      }),
    );
  });

  it("finds exact email, username or id and includes account and effective-plan facts", async () => {
    const user = await userFixture();
    const username = `staff_${randomUUID()}`;

    await prisma.user.update({
      data: { banReason: "Fixture ban", banned: true, username },
      where: { id: user.id },
    });

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    await Promise.all(
      [user.email.toUpperCase(), username.toUpperCase(), user.id].map(async (query) => {
        await expect(findStaffUser({ query })).resolves.toMatchObject({
          status: "ready",
          user: {
            banReason: "Fixture ban",
            banned: true,
            effectivePlan: "plus",
            email: user.email,
            id: user.id,
            isAnonymous: false,
            name: user.name,
            role: "user",
            username,
          },
        });
      }),
    );

    await expect(findStaffUser({ query: user.email.slice(1) })).resolves.toStrictEqual({
      status: "ready",
      user: null,
    });
  });

  it("uses the canonical native entitlement expiry rule instead of trusting active status", async () => {
    const [expired, current] = await Promise.all([userFixture(), userFixture()]);

    await prisma.subscription.createMany({
      data: [
        {
          periodEnd: new Date("2020-01-01"),
          plan: "plus",
          provider: "apple",
          providerSubscriptionId: randomUUID(),
          referenceId: expired.id,
          status: "active",
          userId: expired.id,
        },
        {
          cancelAtPeriodEnd: true,
          periodEnd: new Date("2030-01-01"),
          plan: "plus",
          provider: "google",
          providerSubscriptionId: randomUUID(),
          referenceId: current.id,
          status: "active",
          userId: current.id,
        },
      ],
    });

    await expect(findStaffUser({ query: expired.id })).resolves.toMatchObject({
      status: "ready",
      user: { effectivePlan: "free" },
    });

    await expect(findStaffUser({ query: current.id })).resolves.toMatchObject({
      status: "ready",
      user: { effectivePlan: "plus" },
    });
  });
});
