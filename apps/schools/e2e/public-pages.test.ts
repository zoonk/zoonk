import { expect, test } from "@zoonk/e2e/fixtures";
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
  "/pricing",
  "/towns",
  "/safety",
];

test("a visitor reads every public page without a call to our API or an error", async ({
  page,
}) => {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());

    if (origin !== process.env.E2E_BASE_URL || /^\/(?:api|v1)\//u.test(pathname)) {
      calls.push(request.url());
    }
  });

  for (const path of PUBLIC_PAGES) {
    // oxlint-disable-next-line no-await-in-loop -- One tab reads the pages one after another.
    const response = await page.goto(path);

    expect(response?.status()).toBe(200);
  }

  expect({ calls, errors }).toStrictEqual({ calls: [], errors: [] });
});

test("a school sees its own country's price for its size", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByRole("combobox", { name: "Country" }).selectOption("Brazil, public schools");
  await page.getByRole("slider", { name: "Students in your school" }).press("End");

  await expect(page.getByText("R$450,000 a year")).toBeVisible();
  await expect(page.getByText("R$180,000 a year")).toBeVisible();
});

test("an AI agent asking for Markdown reads the prices of every country", async ({ request }) => {
  const response = await request.get("/pricing", { headers: { accept: "text/markdown" } });

  expect(response.headers()["content-type"]).toContain("text/markdown");
  expect(await response.text()).toContain("School 48, School and lessons 180");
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
