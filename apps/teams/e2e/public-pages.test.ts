import { COUNTED_VISITS, expectVisitCounted } from "@zoonk/e2e/counted-visits";
import { expect, test } from "@zoonk/e2e/fixtures";

const PAGES = [
  { headline: "Train your team on anything.", path: "/" },
  { headline: "Type a subject. Get a course.", path: "/courses" },
  { headline: "Training laws, in plain words.", path: "/required" },
  {
    headline: "Labor Law 201-g Sexual harassment at work, New York, every year",
    path: "/required/us-harassment-new-york",
  },
  { headline: "Lift trucks: what the law asks", path: "/required/gb-forklifts" },
  { headline: "The hard call, before the hard call.", path: "/practice" },
  { headline: "Ask the AI you already use.", path: "/your-ai" },
  { headline: "Start free. Pay with a team.", path: "/pricing" },
  { headline: "You see who finished. Never what they got wrong.", path: "/privacy" },
  { headline: "Terms for teams", path: "/terms" },
  { headline: "Train your team from your own AI", path: "/docs" },
  { headline: "Everything a tool can do", path: "/docs/tools" },
];

const SCREENS = [
  { name: "phone", viewport: { height: 844, width: 390 } },
  { name: "laptop", viewport: { height: 900, width: 1440 } },
];

for (const { name, viewport } of SCREENS) {
  test(`a visitor on a ${name} opens every page, with nothing cut off, no error and no call to our API`, async ({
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

    await page.setViewportSize(viewport);

    for (const { headline, path } of PAGES) {
      // oxlint-disable-next-line no-await-in-loop -- One tab reads the pages one after another.
      const response = await page.goto(path);

      expect(response?.status()).toBe(200);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(page.getByRole("heading", { level: 1, name: headline })).toBeVisible();

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const past = await page.evaluate(
        () => document.documentElement.scrollWidth - globalThis.innerWidth,
      );

      expect(past).toBeLessThanOrEqual(0);
    }

    expect({ calls, errors }).toStrictEqual({ calls: [], errors: [] });
  });
}

test("the menu's words never run into each other, however long they are and wide the laptop is", async ({
  page,
}) => {
  for (const width of [1024, 1280, 1366, 1440]) {
    // oxlint-disable-next-line no-await-in-loop -- One tab is resized and read, one page at a time.
    await page.setViewportSize({ height: 700, width });

    for (const locale of ["es", "pl", "pt"]) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await page.goto(`/${locale}/pricing`);

      const top = page.getByRole("banner");
      const words = top.getByRole("navigation");

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(words.or(top.getByRole("button"))).toHaveCount(1);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const boxes = await top.getByRole("link").evaluateAll((links) =>
        links.map((link) => {
          const { left, right } = link.getBoundingClientRect();
          return { left, right };
        }),
      );

      const overlaps = boxes.filter((box, index) => box.left < (boxes[index - 1]?.right ?? 0));

      expect(overlaps, `${locale} at ${width}`).toStrictEqual([]);
    }
  }
});

test("what a visitor typed goes with them before any script loads", async ({
  baseURL,
  browser,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto("/pt");
  await page.getByRole("textbox").first().fill("atender melhor");
  await page.getByRole("textbox").first().press("Enter");

  await expect(page).toHaveURL(/\/pt\/start\?need=atender\+melhor$/u);

  await page.close();
});

test("pressing an example writes it in the box, ready to send", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "better Excel" }).click();

  await expect(page.getByRole("textbox", { name: "Our team needs" }).first()).toHaveValue(
    "better Excel",
  );
});

test("the example month follows the team's size and the calls it turns off", async ({ page }) => {
  await page.goto("/pricing");

  await expect(page.getByText("A month, about")).toBeVisible();
  await expect(page.getByText("$60", { exact: true })).toBeVisible();

  await page.getByRole("switch", { name: "Practice calls" }).click();

  await expect(page.getByText("$58", { exact: true })).toBeVisible();

  const people = page.getByRole("slider", { name: "People in your team" });
  await people.press("ArrowRight");
  await people.press("ArrowRight");

  await expect(page.getByRole("heading", { name: "12 people" })).toBeVisible();

  await people.press("End");

  await expect(page.getByText("$1,164", { exact: true })).toBeVisible();

  await people.press("Home");

  await expect(page.getByRole("heading", { name: "Just you" })).toBeVisible();
  await expect(page.getByText("$1,164", { exact: true })).toBeHidden();
});

test("a visitor in Brazil reads prices in reais at the same address, also after moving to another page", async ({
  baseURL,
  browser,
}) => {
  const page = await browser.newPage({
    baseURL,
    extraHTTPHeaders: { "x-vercel-ip-country": "BR" },
  });

  await page.goto("/en/pricing");

  await expect(page.getByRole("main").getByText("R$19", { exact: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/en\/pricing$/u);

  await page.getByRole("link", { name: "Courses" }).first().click();

  await expect(page.getByText("R$19 a month for each person, however many")).toBeVisible();

  await page.close();
});

test("an AI agent asking for Markdown reads the prices of its reader's country and of every other", async ({
  request,
}) => {
  const read = async (country: string) => {
    const response = await request.get("/pricing", {
      headers: { accept: "text/markdown", "x-vercel-ip-country": country },
    });

    expect(response.headers()["content-type"]).toContain("text/markdown");

    return response.text();
  };

  const [american, brazilian] = await Promise.all([read("US"), read("BR")]);

  expect(american).toContain("$5");
  expect(brazilian).toContain("R$19");
  expect(american).toContain("BRL: 19 a month for each person");
});

test("a law's page names its lessons, answers a question once it's pressed, and only opens in the languages it has", async ({
  page,
}) => {
  await page.goto("/pt/required/br-harassment");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lei 14.457");

  await expect(page.getByRole("link", { name: "Ler a lei" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.planalto\.gov\.br\//u,
  );

  await expect(
    page.getByRole("main").getByRole("listitem").filter({ hasText: "O que é assédio" }).first(),
  ).toBeVisible();

  await page.goto("/en/required/br-harassment");

  const coverage = page.getByText(/^Check it yourself/u);

  await expect(coverage).toBeHidden();

  await page.getByText("Does this course cover what the law asks?").click();

  await expect(coverage).toBeVisible();

  await page.goto("/fr/required/br-harassment");

  await expect(page).toHaveURL(/\/en\/required\/br-harassment$/u);
  await expect(page.locator("link[rel=alternate][hreflang]")).toHaveCount(3);
});

test("before any script loads, somebody in Texas who handles food finds their laws, and nobody else's", async ({
  baseURL,
  browser,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto("/required");

  const laws = page.getByRole("main").getByRole("listitem").getByRole("link");
  const food = laws.filter({ hasText: "Food safety" });
  const newYork = laws.filter({ hasText: "Sexual harassment at work, New York" });

  await expect(page.getByRole("radio", { name: "United States" })).toBeChecked();
  await expect(laws.filter({ hasText: "Fire and emergencies" }).first()).toBeVisible();
  await expect(newYork).toBeHidden();
  await expect(food.filter({ visible: true })).toHaveCount(0);

  const state = page.getByRole("combobox", { name: "Which state?" });
  await state.selectOption("New York");

  await expect(newYork).toBeVisible();

  const forklifts = page.getByText("Forklifts", { exact: true }).first();

  await expect(forklifts).toBeHidden();

  await page.getByText("More kinds").click();

  await expect(forklifts).toBeVisible();

  await state.selectOption("Texas");
  await page.getByText("Food", { exact: true }).click();

  await expect(food.filter({ visible: true })).toHaveAttribute(
    "href",
    "/required/us-food-handlers",
  );

  await expect(newYork).toBeHidden();

  await page.getByText("Brazil", { exact: true }).click();

  await expect(laws.filter({ hasText: "Handling food" })).toBeVisible();
  await expect(food.filter({ visible: true })).toHaveCount(0);

  await page.close();
});

test("whoever reads about the laws in Portuguese finds Brazil's", async ({ page }) => {
  await page.goto("/pt/required");

  await expect(page.getByRole("radio", { name: "Brasil" })).toBeChecked();

  await page.getByRole("link", { name: "Assédio" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lei 14.457");
});

test("pressing one of the people to practice with opens that one", async ({ page }) => {
  await page.goto("/practice");
  await page.getByRole("link", { name: "Tom, a customer" }).click();

  await expect(page.getByRole("button", { name: "Answer Tom" })).toBeVisible();
});

// copied-on-purpose: Playwright runs only the tests written in a file of the app.
for (const { country, isCounted } of COUNTED_VISITS) {
  test(`a visit from ${country} is ${isCounted ? "" : "not "}counted before anybody is asked`, ({
    baseURL,
    browser,
  }) => expectVisitCounted({ baseURL, browser, country, isCounted }));
}
