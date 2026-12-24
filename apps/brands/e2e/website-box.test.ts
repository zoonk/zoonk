import { type Page, test as base, expect } from "@playwright/test";
import { centerOf, expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { FAKE_API_URL } from "./fake-api-url";

const test = base.extend({
  // oxlint-disable-next-line no-empty-pattern -- Playwright reads which fixtures this one needs from its first argument.
  baseURL: async ({}, use) => {
    await use(process.env.E2E_BASE_URL);
  },
});

/** The first screen's box; the page ends on a second one. */
function getBox(page: Page) {
  return {
    make: page.getByRole("button", { exact: true, name: "Start" }).first(),
    website: page.getByRole("textbox", { name: "Our website is" }).first(),
  };
}

test("a company types its website and its page opens", async ({ page }) => {
  await page.goto("/");
  const { website } = getBox(page);
  const answer = Promise.withResolvers<null>();

  await page.route("/", async (route) => {
    if (route.request().method() === "POST") {
      await answer.promise;
    }

    await route.continue();
  });

  await website.fill("www.acme.example/shop");
  await website.press("Enter");

  // The page being made shows from the press, before anything has answered.
  await expect(page.getByRole("dialog", { name: "Reading your website" })).toContainText(
    "acme.example",
  );

  answer.resolve(null);

  await expect(page).toHaveURL(`${FAKE_API_URL}/made/www.acme.example`);
});

test("a website that can't be read is explained, and what was typed stays", async ({ page }) => {
  await page.goto("/");
  const { make, website } = getBox(page);

  await website.fill("my shop");
  await make.click();

  await expect(page.getByText("Type a website, such as yourcompany.com.")).toBeVisible();
  await expect(website).toHaveValue("my shop");

  await expect(website).toBeFocused();

  await website.fill("down.example");
  await make.click();

  await expect(page.getByText("We couldn’t read your website. Try again.")).toBeVisible();
  await expect(website).toHaveValue("down.example");

  await website.fill("acme.example");
  await make.click();

  await expect(page).toHaveURL(`${FAKE_API_URL}/made/acme.example`);
});

test("someone who comes back from their page can try another website", async ({ page }) => {
  // An empty answer opens nothing, so this page is still here when the browser shows it again.
  await page.route(`${FAKE_API_URL}/made/first.example`, (route) => route.fulfill({ status: 204 }));
  await page.goto("/");
  const { make, website } = getBox(page);

  await website.fill("first.example");
  const opening = page.waitForRequest(`${FAKE_API_URL}/made/first.example`);
  await make.click();
  await opening;

  const wait = page.getByRole("dialog", { name: "Reading your website" });

  await expect(wait).toBeVisible();
  await expect(wait).toContainText("first.example");

  // What a browser says when Back restores a page as it was left. Tests run without that cache.
  await page.evaluate(() => {
    globalThis.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });

  await expect(wait).toBeHidden();

  await website.fill("second.example");
  await make.click();

  await expect(page).toHaveURL(`${FAKE_API_URL}/made/second.example`);
});

test("a website sent before the page's code arrives still gets its page", async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto("/", { waitUntil: "commit" });
  const { make, website } = getBox(page);

  await website.pressSequentially("acme.example");
  const { x, y } = await centerOf(make);
  await page.mouse.click(x, y);
  await release();

  await expect(page).toHaveURL(`${FAKE_API_URL}/made/acme.example`);
});

test("a picked language stays on the next page, whatever the browser speaks", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL: process.env.E2E_BASE_URL, locale: "pt-BR" });

  const page = await context.newPage();
  await page.goto("/");

  await expect(page).toHaveURL(/\/pt$/u);

  const languages = page.locator("[popovertarget=languages-menu]");
  await expectHydrated(languages);
  await languages.click();
  await page.getByRole("link", { name: "English (US)" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Type your website.");

  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("link", { name: "Pricing" })
    .click();

  await expect(page).toHaveURL(/\/pricing$/u);

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

/** Nobody has said yes here, so only where the law asks for none is a visit counted. */
for (const { country, isCounted } of [
  { country: "DE", isCounted: false },
  { country: "US", isCounted: true },
]) {
  test(`a visit from ${country} is ${isCounted ? "" : "not "}counted before anybody is asked`, async ({
    baseURL,
    browser,
  }) => {
    const context = await browser.newContext({
      baseURL,
      extraHTTPHeaders: { "x-vercel-ip-country": country },
    });

    const page = await context.newPage();
    const counts: string[] = [];

    page.on("request", (request) =>
      counts.push(...(/\/_vercel\/insights\//u.exec(request.url()) ?? [])),
    );

    await page.goto("/pricing");

    // A pointer goes on moving, so what it did before the page listened doesn't matter.
    await expect
      .poll(async () => {
        await page.mouse.move(100, 100);
        await page.mouse.move(200, 200);
        const cookies = await context.cookies();
        return cookies.find(({ name }) => name === "ZOONK_COUNTRY")?.value;
      })
      .toBe(country);

    if (isCounted) {
      await expect.poll(() => counts.length).toBeGreaterThan(0);
    } else {
      // The script would have been asked for by the time the next page is open.
      await page.goto("/terms");
      await page.mouse.move(100, 100);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      expect(counts).toStrictEqual([]);
    }

    await context.close();
  });
}
