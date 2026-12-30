import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { openBlobs } from "@zoonk/e2e/open-blobs";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";

test("sends the pictures a company's AI asked for, under the ids it writes with", async ({
  context,
  page,
  visitSite,
}) => {
  const [account, { organization }] = await Promise.all([siteAccount(), brandSiteFixture()]);
  const organizationId = organization.id;
  const askId = randomUUID();

  const pictures = ["The invoice, sent", "The list it's on"].map((shows) => ({
    id: randomUUID(),
    shows,
  }));

  await Promise.all([
    openBlobs(context),
    db.insert(tables.members).values({ organizationId, role: "member", userId: account.userId }),
    db
      .insert(tables.verifications)
      .values({
        expiresAt: new Date(Date.now() + MS_PER_DAY),
        identifier: `brand-pictures:${askId}`,
        value: JSON.stringify({ organizationId, pictures }),
      }),
  ]);

  const origin = await visitSite({
    cookie: account.cookies,
    host: `${organization.slug}.zoonk.app`,
  });

  await page.goto(`${origin}/dashboard/pictures/${askId}`);
  const [first, second] = pictures.map(({ shows }) => page.getByLabel(shows));
  await expectHydrated(page.getByLabel("The invoice, sent"));
  const buffer = await page.screenshot({ clip: { height: 640, width: 900, x: 0, y: 0 } });
  await first?.setInputFiles({ buffer, mimeType: "image/png", name: "sent.png" });
  await page.getByRole("button", { name: "Send 1 picture" }).click();

  await expect(page.getByText("Sent", { exact: true })).toBeVisible();

  await second?.setInputFiles({ buffer, mimeType: "image/png", name: "list.png" });
  await page.getByRole("button", { name: "Send 1 picture" }).click();

  await expect(page.getByText("Your AI has them all.")).toBeVisible();

  const kept = await db.query.brandAttachments.findMany({ where: { organizationId } });

  expect(kept.map(({ id }) => id).toSorted()).toStrictEqual(
    pictures.map(({ id }) => id).toSorted(),
  );
});
