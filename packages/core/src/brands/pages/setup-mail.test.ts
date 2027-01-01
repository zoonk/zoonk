import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { claimWaitingMail, returnSetupMail } from "./setup-mail";

const inSetup = () =>
  brandSiteFixture({ site: { claimedAt: new Date(), state: "draft" } }).then(
    ({ organization }) => organization.id,
  );

describe(claimWaitingMail, () => {
  it("reminds a company once, a day after it stopped, and never once it's live", async () => {
    const [left, live] = await Promise.all([inSetup(), inSetup()]);
    const ours = new Set([left, live]);
    const now = new Date();
    const tomorrow = new Date(now.getTime() + MS_PER_DAY + 1000);

    // Two sweeps at once send one mail.
    const remind = async (at: Date) => {
      const mails = await Promise.all([1, 2].map(() => claimWaitingMail(at)));
      return mails.flat().flatMap(({ organizationId: id }) => (ours.has(id) ? id : []));
    };

    await db
      .update(tables.brandSites)
      .set({ state: "ready" })
      .where(eq(tables.brandSites.organizationId, live));

    await expect(remind(now)).resolves.toStrictEqual([]);
    await expect(remind(tomorrow)).resolves.toStrictEqual([left]);
    await expect(remind(tomorrow)).resolves.toStrictEqual([]);

    await returnSetupMail({ organizationId: left });

    await expect(remind(tomorrow)).resolves.toStrictEqual([left]);
  });
});
