import { COUNTED_VISITS, expectVisitCounted } from "@zoonk/e2e/counted-visits";
import { expect, test } from "@zoonk/e2e/fixtures";
import { watchTrouble } from "@zoonk/e2e/page-trouble";
import { type writeItems } from "../../../packages/core/src/schools/_test-utils/written-item";
import { runInCore } from "./run-in-core";

test("the school's name typed on the home page goes with the visitor, before any script loads", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto("/pt");
  await page.getByRole("textbox").first().fill("Escola Jardim das Águas");
  await page.getByRole("textbox").first().press("Enter");

  await expect(page).toHaveURL(/\/pt\/new\?name=Escola\+Jardim\+das\+%C3%81guas$/u);

  await page.close();
});

const PUBLIC_PAGES = [
  "/",
  "/features",
  "/features/teachers",
  "/features/students",
  "/features/families",
  "/features/principals",
  "/duolingo-for-schools",
  "/pricing",
  "/towns",
  "/safety",
  "/contact",
];

test("a visitor reads every public page without a call to our API or an error", async ({
  page,
}) => {
  const trouble = watchTrouble(page);

  for (const path of PUBLIC_PAGES) {
    // oxlint-disable-next-line no-await-in-loop -- One tab reads the pages one after another.
    const response = await page.goto(path);

    expect(response?.status()).toBe(200);
  }

  expect(trouble).toStrictEqual({ calls: [], errors: [] });
});

test("a school sees the price of the country it's in, for its size", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    extraHTTPHeaders: { "x-vercel-ip-country": "BR" },
  });

  for (const path of ["/pricing", "/"]) {
    // oxlint-disable-next-line no-await-in-loop -- One tab reads the pages one after another.
    await page.goto(path);
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await page.getByRole("slider", { name: "Students in your school" }).press("End");

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await expect(page.getByText("R$55,000 a month")).toBeVisible();
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await expect(page.getByText("R$20,000 a month")).toBeVisible();
  }

  await page.close();
});

test("a visitor writes to us from the footer without leaving the site", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByRole("link", { name: "Write to us" }).click();

  // The page it leaves has a form with the same boxes.
  await expect(page).toHaveURL(/\/contact$/u);

  await page.getByRole("textbox", { name: "Your name" }).fill("Ana Prado");
  await page.getByRole("textbox", { name: "Email" }).fill("ana@zoonk.test");
  await page.getByRole("textbox", { name: "Your message" }).fill("Do you have a class for art?");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByRole("status")).toHaveText("Thank you. We’ll write to you soon.");
});

test("an AI agent asking for Markdown reads the prices of every country", async ({ request }) => {
  const response = await request.get("/pricing", { headers: { accept: "text/markdown" } });

  expect(response.headers()["content-type"]).toContain("text/markdown");
  expect(await response.text()).toContain("School R$4, School and lessons R$11");
});

test("whoever searched a code reads its class without the answers, and finds no page for one nobody wrote", async ({
  page,
  request,
}) => {
  const written = await runInCore("write-curriculum.ts", null);
  const { curriculum } = JSON.parse(written) as Awaited<ReturnType<typeof writeItems>>;
  const code = `${curriculum}-one`;

  const response = await page.goto(`/codes/world/${code}`);

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: /Item 1/u })).toBeVisible();
  await expect(page.getByText("Fold the strip.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" }).first()).toBeVisible();
  await expect(page.getByText("Shade a third of the strip.")).toBeVisible();
  await expect(page.getByText("One quarter")).toBeVisible();
  await expect(page.getByRole("link", { name: /Answers/u })).toHaveAttribute("href", /\/new$/u);

  const sent = await Promise.all(
    ["text/html", "text/markdown"].map(async (accept) => {
      const answer = await request.get(`/codes/world/${code}`, { headers: { accept } });
      return answer.text();
    }),
  );

  // A student searches for it too.
  expect(sent.join("\n")).not.toMatch(
    /isCorrect|Compares the folds|Counts the parts|Two of the six pieces|Shades three pieces/u,
  );

  const missing = await request.get(`/codes/world/${curriculum}-two`);

  expect(missing.status()).toBe(404);
});

// copied-on-purpose: Playwright runs only the tests written in a file of the app.
for (const { country, isCounted } of COUNTED_VISITS) {
  test(`a visit from ${country} is ${isCounted ? "" : "not "}counted before anybody is asked`, ({
    baseURL,
    browser,
  }) => expectVisitCounted({ baseURL, browser, country, isCounted, next: "/safety" }));
}
