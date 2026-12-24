import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { codeOf } from "@zoonk/core/brands/pages/claim-code";
import { found, prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

/** A code just mailed for an unclaimed page, and the screen its company's site opens to enter it. */
async function askedCode() {
  const domain = `oak-${randomUUID()}.com`;
  const { organization } = await brandSiteFixture({ name: "Oak Lamps", site: { claimedAt: null } });
  const organizationId = organization.id;
  await found(prisma.orm.public.Organization.where({ id: organizationId }).updateAll({ domain }));
  const email = `claire@${domain}`;

  const { id } = await prisma.orm.public.Verification.create({
    expiresAt: new Date(Date.now() + 10 * MS_PER_MINUTE),
    identifier: `brand-claim-visitor:${organizationId}:${email}`,
    value: randomUUID(),
  });

  const site = `https://${organization.slug}.zoonk.app`;
  const claim = `/claim?method=email&name=claire&slug=${organization.slug}`;
  const callback = `${site}/auth/callback?next=${encodeURIComponent(claim)}&state=state`;

  return {
    claimUrl: `${site}${claim}`,
    email,
    /** The code in the last email. */
    mailed: async () => codeOf(await prisma.orm.public.Verification.where({ id }).firstOrThrow()),
    organizationId,
    path: `/auth/en/claim?${new URLSearchParams({ code: id, redirectTo: callback }).toString()}`,
    site,
  };
}

function codeField(page: Page) {
  return page.getByRole("textbox", { name: "Code from the email" });
}

test.describe("Entering the code for a company's page", () => {
  test("a founder with no account signs in with it, says their name and goes back with the address proved", async ({
    page,
  }) => {
    const { claimUrl, email, mailed, organizationId, path, site } = await askedCode();
    await page.route(`${site}/**`, (route) => route.fulfill({ body: "The company's page" }));
    await page.goto(path);

    await expect(page.getByText(email)).toBeVisible();

    await expect(page.getByRole("link", { name: "Change email" })).toHaveAttribute(
      "href",
      claimUrl,
    );

    await codeField(page).fill(await mailed());
    await page.waitForURL(/\/auth\/en\/setup/u);

    await page.getByRole("textbox").fill("Claire Moreau");
    await page.getByRole("button", { name: /^continue$/iu }).click();
    await page.waitForURL(`${site}/auth/callback?**`);

    expect(new URL(page.url()).searchParams.get("token")).toBeTruthy();

    const { id: sessionId } = await prisma.orm.public.Session.where((row) =>
      row.user.some((user) => user.email.eq(email)),
    ).firstOrThrow();

    await expect(
      prisma.orm.public.Verification.where({
        identifier: `brand-claim-proven:${sessionId}:${organizationId}`,
      }).first(),
    ).resolves.toMatchObject({ value: email });

    // Nothing is taken until they press on the company's page.
    await expect(
      prisma.orm.public.BrandSite.where({ organizationId }).first(),
    ).resolves.toMatchObject({ claimedAt: null });
  });

  test("a wrong code is gone after one try, and a new one signs in", async ({ page }) => {
    const { mailed, path } = await askedCode();
    const first = await mailed();
    await page.goto(path);
    await codeField(page).fill(first === "12345678" ? "87654321" : "12345678");

    await expect(page.getByText("That code isn’t right.")).toBeVisible();

    await page.getByRole("button", { name: "Send a new code" }).click();

    await expect(page.getByText("We emailed you again.")).toBeVisible();

    const second = await mailed();

    expect(second).not.toBe(first);

    await codeField(page).fill(second);
    await page.waitForURL(/\/auth\/en\/setup/u);
  });
});
