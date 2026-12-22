import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expect, test } from "./test";
import { subscribeCompany, visitedCompany } from "./visited-company";

const RUN_TIMEOUT_MS = 30_000;

test("a visitor's words become a plan on that company's site, and a refresh keeps the place", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Halden Lamps" });
  await page.goto(company.url);

  await expect(page.getByRole("heading", { level: 1, name: company.question })).toBeVisible();

  await page.getByRole("textbox", { name: "I want to" }).fill("get paid sooner by my customers");
  await page.getByRole("button", { name: "Build my plan" }).click();

  // Their own words show while they're read.
  await page.waitForURL("**/ask/*");

  await expect(page.getByText("Get paid sooner by my customers").first()).toBeVisible();

  await expect(page.getByRole("heading", { name: "Here’s what we understood" })).toBeVisible({
    timeout: RUN_TIMEOUT_MS,
  });

  await expect(page.getByRole("main").getByText(company.product.name)).toBeVisible();

  await page.reload();

  await expect(page.getByText("Get paid sooner by my customers").first()).toBeVisible();

  // They look around the company's page before deciding, which has nothing of theirs to open yet.
  await page.getByRole("link", { name: company.name }).click();

  await expect(page.getByRole("heading", { level: 1, name: company.question })).toBeVisible();
  await expect(page.getByRole("link", { name: "Today" })).toHaveCount(0);

  await page.goBack();

  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/today");

  // The next day the company's address opens the plan.
  await page.goto(company.url);
  await page.waitForURL("**/today");
});

test("a problem the company can't solve says so, and changing it keeps the words", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Fjord Lamps" });
  const words = "do something beyond lamps";
  await page.goto(company.url);
  await page.getByRole("textbox", { name: "I want to" }).fill(words);
  await page.getByRole("button", { name: "Build my plan" }).click();

  await expect(page.getByRole("heading", { name: "This one goes beyond Fjord Lamps" })).toBeVisible(
    { timeout: RUN_TIMEOUT_MS },
  );

  await expect(page.getByRole("link", { name: "Learn it on Zoonk" })).toHaveAttribute(
    "href",
    new RegExp(`/start\\?goal=${encodeURIComponent(words)}$`, "u"),
  );

  await page.getByRole("button", { name: "Change it" }).click();

  await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(words);
});

test("a page nobody has claimed exists only for whoever has its link", async ({
  baseURL,
  page,
  request,
}) => {
  const company = await visitedCompany({ name: "Tide Lamps", site: { claimedAt: null } });
  await page.goto(company.url);

  await expect(page.getByRole("link", { name: "Make a page for your company" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Tide Lamps");

  const files = await Promise.all(
    ["/robots.txt", "/sitemap.xml", "/share-card"].map((path) =>
      request.get(`${baseURL}${path}`, { headers: { host: company.host } }),
    ),
  );

  expect(files.map((response) => response.status())).toStrictEqual(files.map(() => 404));

  await page.goto(`${company.url}/open/${company.previewKey}`);

  await expect(page.getByRole("heading", { level: 1, name: company.question })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);

  await page.getByRole("link", { name: "Make it yours" }).click();

  await expect(page.getByLabel("Your page’s address")).toHaveValue(company.slug);
});

test("a claimed page is found at the company's own address, in the languages it offers", async ({
  baseURL,
  page,
  request,
}) => {
  const company = await visitedCompany({ name: "Oak Lamps", site: { languages: ["en", "pt"] } });
  const hostname = `learn-${randomUUID()}.example`;

  await Promise.all([
    subscribeCompany(company.organizationId),
    prisma.brandDomain.create({
      data: {
        challenge: randomUUID(),
        hostname,
        organizationId: company.organizationId,
        verifiedAt: new Date(),
      },
    }),
  ]);

  await page.goto(company.url);

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`^https://${hostname}/?$`, "u"),
  );

  await expect(page.locator('link[hreflang="pt"]')).toHaveAttribute(
    "href",
    `https://${hostname}/pt`,
  );

  await expect(page.locator('link[hreflang="fr"]')).toHaveCount(0);

  const sitemap = await request.get(`${baseURL}/sitemap.xml`, { headers: { host: company.host } });

  expect(await sitemap.text()).toContain(
    `<loc>https://${hostname}/pt/products/${company.product.slug}</loc>`,
  );

  // A language it doesn't offer opens the same page in its main one.
  await page.goto(`${company.url}/fr/products/${company.product.slug}`);
  await page.waitForURL(`**/en/products/${company.product.slug}`);

  await expect(page.getByRole("heading", { name: company.product.name })).toBeVisible();
});
