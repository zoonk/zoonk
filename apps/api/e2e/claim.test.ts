import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { codeOf } from "@zoonk/core/brands/pages/claim-code";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

/** A code just mailed for an unclaimed page, and the screen its company's site opens to enter it. */
async function askedCode() {
  const domain = `oak-${randomUUID()}.com`;
  const { organization } = await brandSiteFixture({ name: "Oak Lamps", site: { claimedAt: null } });
  const organizationId = organization.id;

  await db
    .update(tables.organizations)
    .set({ domain })
    .where(eq(tables.organizations.id, organizationId));

  const email = `claire@${domain}`;

  const { id } = foundRow(
    await db
      .insert(tables.verifications)
      .values({
        expiresAt: new Date(Date.now() + 10 * MS_PER_MINUTE),
        identifier: `brand-claim-visitor:${organizationId}:${email}`,
        value: randomUUID(),
      })
      .returning(),
  );

  const site = `https://${organization.slug}.zoonk.app`;
  const claim = "/claim?method=email&name=claire";
  const callback = `${site}/auth/callback?next=${encodeURIComponent(claim)}&state=state`;

  return {
    claimUrl: `${site}${claim}`,
    email,
    /** The code in the last email. */
    mailed: async () => codeOf(foundRow(await db.query.verifications.findFirst({ where: { id } }))),
    organizationId,
    path: `/auth/en/claim?${new URLSearchParams({ code: id, redirectTo: callback }).toString()}`,
    site,
  };
}

function codeField(page: Page) {
  return page.getByRole("textbox", { name: "Code from the email" });
}

/** This suite has no company sites, so where the page goes is read from the request. */
function sentBack({ page, site }: { page: Page; site: string }) {
  return page.waitForRequest(
    (request) =>
      request.isNavigationRequest() && request.url().startsWith(`${site}/auth/callback?`),
  );
}

test.describe("Entering the code for a company's page", () => {
  test("a founder with no account signs in with it and goes straight back with the address proved", async ({
    page,
  }) => {
    const { claimUrl, email, mailed, organizationId, path, site } = await askedCode();
    await page.goto(path);

    await expect(page.getByText(email)).toBeVisible();

    await expect(page.getByRole("link", { name: "Change email" })).toHaveAttribute(
      "href",
      claimUrl,
    );

    const back = sentBack({ page, site });
    await codeField(page).fill(await mailed());

    expect(new URL((await back).url()).searchParams.get("token")).toBeTruthy();

    const { id: sessionId } = foundRow(
      await db.query.sessions.findFirst({ where: { user: { email } } }),
    );

    await expect(
      db.query.verifications.findFirst({
        where: { identifier: `brand-claim-proven:${sessionId}:${organizationId}` },
      }),
    ).resolves.toMatchObject({ value: email });

    // Nothing is taken here: the company's own page does that.
    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }),
    ).resolves.toMatchObject({ claimedAt: null });
  });

  test("a wrong code is gone after one try, and a new one signs in", async ({ page }) => {
    const { mailed, path, site } = await askedCode();
    const first = await mailed();
    await page.goto(path);
    await codeField(page).fill(first === "12345678" ? "87654321" : "12345678");

    await expect(page.getByText("That code isn’t right.")).toBeVisible();

    await page.getByRole("button", { name: "Send a new code" }).click();

    await expect(page.getByText("We emailed you again.")).toBeVisible();

    const second = await mailed();

    expect(second).not.toBe(first);

    const back = sentBack({ page, site });
    await codeField(page).fill(second);
    await back;
  });
});
