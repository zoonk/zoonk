import { db, eq, foundRow, tables } from "@zoonk/db";
import { attachFile } from "@zoonk/e2e/attach-file";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { expect, test } from "./fixtures";

const PHOTO = {
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
  mimeType: "image/png",
  name: "chain.png",
};

test("a visitor brings a photo to a company, and a send that fails loses neither it nor their words", async ({
  page,
}) => {
  const { organization } = await brandSiteFixture({ name: `Halden Bikes ${uniqueTag()}` });
  const isSite = eq(tables.brandSites.organizationId, organization.id);
  const words = "stop my chain slipping on hills";
  const box = page.getByRole("textbox", { name: "I want to" });
  const material = page.getByRole("list", { name: "Your material" });
  const send = page.getByRole("button", { name: "Build my plan" });

  await page.goto(`/b/${organization.slug}`);
  await expectHydrated(box);
  await attachFile({ file: PHOTO, page, text: "A worn bike chain" });
  await box.fill(words);

  await expect(material).toContainText("chain");

  await db.update(tables.brandSites).set({ removedAt: new Date() }).where(isSite);
  await send.click();

  await expect(page.locator("[data-slot=company-box] [role=alert]")).toBeVisible();
  await expect(box).toHaveValue(words);
  await expect(material).toContainText("chain");

  await db.update(tables.brandSites).set({ removedAt: null }).where(isSite);
  await send.click();

  await expect(page).toHaveURL(/\/ask\/[0-9a-f-]{36}$/u);

  const request = foundRow(
    await db.query.onboardingDrafts.findFirst({ where: { organizationId: organization.id } }),
  );

  expect(request).toMatchObject({ prompt: words, sourceIds: [expect.any(String)] });
});
