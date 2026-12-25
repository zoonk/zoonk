import { db, foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockAdminSession } from "../_test-utils/mock-session";
import { withApproval } from "../_test-utils/staff-approval";
import { subscribeEmailToNewsletter } from "./subscribe-email-to-newsletter";
import { unsubscribeNewsletterForAdmin } from "./unsubscribe-newsletter-for-admin";

describe(unsubscribeNewsletterForAdmin, () => {
  it("keeps an address off after support turns it off, even when it's typed again", async () => {
    const admin = await userFixture({ role: "admin" });
    const email = `asked-out-${crypto.randomUUID()}@example.com`;

    await subscribeEmailToNewsletter({ email, locale: "en", source: "blog" });
    const row = foundRow(await db.query.newsletterSubscribers.findFirst({ where: { email } }));

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    await expect(
      withApproval(key, (approval) =>
        unsubscribeNewsletterForAdmin({ approval, subscriberId: row.id }),
      ),
    ).resolves.toStrictEqual({ status: "ready" });

    await subscribeEmailToNewsletter({ email, locale: "en", source: "blog" });

    await expect(
      db.query.newsletterSubscribers.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toMatchObject({ unsubscribedAt: expect.any(Date) });
  });

  it("changes nothing without a passkey approval", async () => {
    const admin = await userFixture({ role: "admin" });
    const email = `kept-${crypto.randomUUID()}@example.com`;

    await subscribeEmailToNewsletter({ email, locale: "en", source: "blog" });
    const row = foundRow(await db.query.newsletterSubscribers.findFirst({ where: { email } }));

    mockAdminSession(admin.id);
    await passkeyFixture(admin.id);

    await expect(unsubscribeNewsletterForAdmin({ subscriberId: row.id })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(
      db.query.newsletterSubscribers.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toMatchObject({ unsubscribedAt: null });
  });
});
