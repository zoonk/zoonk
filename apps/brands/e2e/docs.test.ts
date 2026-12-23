import { devices, expect, test } from "@playwright/test";
import { expectHydrated } from "@zoonk/e2e/hydration";

test.use({ viewport: devices["iPhone 15"].viewport });

test("the guide moves between pages without loading the site again, in the reader's language", async ({
  page,
}) => {
  const documents: string[] = [];

  page.on("request", (request) => {
    if (request.isNavigationRequest()) {
      documents.push(request.url());
    }
  });

  await page.goto(`${process.env.E2E_BASE_URL}/pt/docs`);
  const pages = page.locator("[popovertarget=docs-pages]");
  await expectHydrated(pages);

  await pages.click();

  await page
    .getByRole("navigation", { name: "Docs" })
    .getByRole("link", { exact: true, name: "Claude" })
    .click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connect Claude");
  await expect(page).toHaveURL(/\/pt\/docs\/claude$/u);
  await expect(page.getByRole("navigation", { name: "Docs" })).toBeHidden();

  await page.getByRole("article").getByRole("link", { name: "what you can ask" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What you can ask");
  expect(documents).toHaveLength(1);
});
