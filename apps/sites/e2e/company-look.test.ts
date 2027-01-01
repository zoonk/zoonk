import { type Page } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { expect, test } from "./test";
import { visitedCompany } from "./visited-company";

const PAPER = "rgb(251, 247, 239)";

const LOOK = {
  colors: { button: "#1f6b57", page: "#fbf7ef", text: "#22302b" },
  corner: "pill",
  dark: null,
  text: { fontId: null, kind: "sans" },
  title: { fontId: null, kind: "serif", tracking: -12, weight: 500 },
};

const painted = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("a company's page and lessons wear its own look on every device, and a login doesn't", async ({
  page,
}) => {
  // A page the company made light stays light for whoever's device is dark.
  await page.emulateMedia({ colorScheme: "dark" });
  const company = await visitedCompany({ name: "Halden Lamps", site: { look: LOOK } });

  const { course } = await pageCourseFixture({
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  await page.goto(company.url);

  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /ui-serif/u);
  await expect.poll(() => painted(page)).toBe(PAPER);

  await page.getByRole("link", { name: course.title }).click();
  const button = page.getByRole("button", { name: "Continue" });

  await expect(button).toBeVisible();
  await expect.poll(() => painted(page)).toBe(PAPER);

  await page.goto(`${company.url}/claim`);

  await expect(page.locator("body")).not.toHaveCSS("background-color", PAPER);
});

test("the first HTML asks for the look before it's known whose page it is", async ({
  baseURL,
  request,
}) => {
  const company = await visitedCompany({ name: "Moss Lamps", site: { look: LOOK } });
  const html = await request.get(`${baseURL}/`, { headers: { host: company.host } });
  const [head = ""] = (await html.text()).split("</head>");

  expect(head).toContain('href="/look.css"');
});

test("each address answers with its own company's look and typefaces alone", async ({
  baseURL,
  request,
}) => {
  const [mine, theirs, unclaimed] = await Promise.all([
    visitedCompany({ name: "Fjord Lamps", site: { look: LOOK } }),
    visitedCompany({ name: "Cliff Lamps" }),
    visitedCompany({ name: "Tide Lamps", site: { claimedAt: null, look: LOOK } }),
  ]);

  const font = await db
    .insert(tables.brandFonts)
    .values({
      files: [
        {
          digest: "digest",
          format: "woff2",
          letters: null,
          pathname: "fonts/one",
          weights: { from: 400, to: 400 },
        },
      ],
      metrics: { ascent: 1, descent: 0.2, lineGap: 0, width: 0.5 },
      name: "Fjord Sans",
      organizationId: mine.organizationId,
    })
    .returning()
    .then(foundRow);

  const ask = (path: string, { host }: { host: string }) =>
    request.get(`${baseURL}${path}`, { headers: { host } });

  const [own, other, nobodys] = await Promise.all(
    [mine, theirs, unclaimed].map(async (company) => (await ask("/look.css", company)).text()),
  );

  expect(own).toContain("--primary:#1f6b57");
  expect(other).toBe("");
  expect(nobodys).toBe("");

  const [elsewhere, missing] = await Promise.all([
    ask(`/look/${font.id}/0`, theirs),
    ask(`/look/${font.id}/1`, mine),
  ]);

  expect(elsewhere.status()).toBe(404);
  expect(missing.status()).toBe(404);
});
