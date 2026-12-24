import { found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { payingCompany, setAiPrice } from "../_test-utils/company-learner";
import { saveConsent } from "../brands/sites/_utils/save-consent";
import { registerServerSinks } from "../server-sinks";
import { countActiveGoalsLeft } from "./_utils/active-goals-left";

async function startedGoal({
  organizationId,
  userId,
}: {
  organizationId?: string;
  userId: string;
}) {
  const goal = await goalFixture({ organizationId, userId });

  await prisma.orm.public.UsageRecord.create({
    countedAt: new Date(),
    kind: "goal",
    targetId: goal.id,
    userId,
  });

  return goal;
}

/** Someone with two goals of their own, who as a guest just started a plan with a company. */
async function visitor(organizationId: string) {
  const [guest, account] = await Promise.all([userFixture(), userFixture()]);
  await found(prisma.orm.public.User.where({ id: guest.id }).updateAll({ isAnonymous: true }));

  await Promise.all([
    startedGoal({ organizationId, userId: guest.id }),
    startedGoal({ userId: account.id }),
    startedGoal({ userId: account.id }),
  ]);

  return {
    agree: () => saveConsent({ organizationId, userId: account.id }),
    left: () => countActiveGoalsLeft({ tier: "free", userId: account.id }),
    signUp: () => linkGuestAccount({ account: { id: account.id }, guestUserId: guest.id }),
  };
}

describe("a company's plan someone started as a guest", () => {
  beforeAll(() => {
    registerServerSinks();
  });

  beforeEach(() => setAiPrice());

  afterEach(() => vi.unstubAllEnvs());

  it.each(["agrees first", "signs up first"])(
    "takes none of their own places when someone %s, and never does later",
    async (order) => {
      const { organizationId, subscription } = await payingCompany();
      const { agree, left, signUp } = await visitor(organizationId);

      await (order === "agrees first" ? agree().then(signUp) : signUp().then(agree));

      await expect(left()).resolves.toBe(1);

      await found(
        prisma.orm.public.Subscription.where({ id: subscription.id }).updateAll({
          endedAt: new Date(),
          status: "canceled",
        }),
      );

      await expect(left()).resolves.toBe(1);
    },
  );

  it("stays their own until they agree, and when the company doesn't pay", async () => {
    const [paying, free] = await Promise.all([payingCompany(), payingCompany()]);

    await found(
      prisma.orm.public.Subscription.where({ id: free.subscription.id }).updateAll({
        endedAt: new Date(),
        status: "canceled",
      }),
    );

    const [silent, unpaid] = await Promise.all([
      visitor(paying.organizationId),
      visitor(free.organizationId),
    ]);

    await Promise.all([silent.signUp(), unpaid.signUp().then(unpaid.agree)]);

    await expect(Promise.all([silent.left(), unpaid.left()])).resolves.toStrictEqual([0, 0]);
  });
});
