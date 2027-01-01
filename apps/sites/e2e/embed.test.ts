import { type BrowserContext, type Page } from "@playwright/test";
import { type LessonVisitInput } from "@zoonk/core/brands/lessons/contract";
import { db, foundRow } from "@zoonk/db";
import { PRODUCT_ACTION, RINGED, pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { openDashboard } from "./open-dashboard";
import { fillRoute, siteRoutes } from "./site-routes";
import { expect, test } from "./test";
import { visitedCompany } from "./visited-company";

const HELP = "https://help.example/";
const ARTICLE_LINES = 30;

/** Someone else's page, long enough to scroll, with `code` pasted into it as it was copied. */
async function openArticle({ code, context }: { code: string; context: BrowserContext }) {
  const lines = "<p>Do it as you leave the job.</p>".repeat(ARTICLE_LINES);

  await context.route(HELP, (route) =>
    route.fulfill({
      body: `<!doctype html><title>Help</title><input aria-label="Search">${code}${lines}`,
      contentType: "text/html",
    }),
  );

  // Every company's address is this machine's own here, which a page of the internet has to ask for.
  await context.grantPermissions(["local-network-access"], { origin: HELP });

  const page = await context.newPage();
  await page.goto(HELP);
  return page;
}

const frameOf = (page: Page, index = 0) => page.locator("iframe").nth(index).contentFrame();

const readDay = (lessonId: string) => db.query.brandLessonDays.findFirst({ where: { lessonId } });

test("the code a team copies plays its lesson inside another site, which keeps its focus, its place and its page", async ({
  browser,
  context,
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Halden Lamps" });
  const { organizationId } = company;

  const [{ lessons }] = await Promise.all([
    pageCourseFixture({ organizationId, productId: company.product.id }),
    context.grantPermissions(["clipboard-read", "clipboard-write"]),
  ]);

  const { id: lessonId } = foundRow(lessons[0]);

  await openDashboard({
    host: company.host,
    organizationId,
    page,
    path: `lessons/${lessonId}?published=1`,
    visitSite,
  });

  await page.getByRole("button", { name: "Copy code for your website" }).click();

  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();

  const code = await page.evaluate(() => navigator.clipboard.readText());
  const reader = await browser.newContext();
  const visits: { cookie: string | undefined; sent: LessonVisitInput }[] = [];

  reader.on("request", (request) => {
    if (request.url().endsWith("/visits")) {
      visits.push({ cookie: request.headers().cookie, sent: request.postDataJSON() });
    }
  });

  await reader.route(PRODUCT_ACTION.url, (route) => route.fulfill({ body: "The product" }));
  const article = await openArticle({ code: code + code, context: reader });
  const search = article.getByRole("textbox", { name: "Search" });
  await search.focus();
  const [first, second] = [frameOf(article), frameOf(article, 1)];

  await expect(first.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
  await expect(second.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
  await expect(search).toBeFocused();

  const top = await article.evaluate(() => scrollY);
  await first.getByRole("button", { exact: true, name: RINGED }).click();
  const product = first.getByRole("link", { name: PRODUCT_ACTION.label });

  await expect(product).toBeVisible();
  // The other one stays where it was.
  await expect(second.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
  expect(await article.evaluate(() => scrollY)).toBe(top);

  const [tab] = await Promise.all([reader.waitForEvent("page"), product.click()]);

  expect(tab.url()).toBe(PRODUCT_ACTION.url);
  expect(article.url()).toBe(HELP);

  await first.getByRole("button", { name: "Start again" }).click();
  await first.getByRole("button", { exact: true, name: RINGED }).click();

  await expect(product).toBeVisible();

  await second.getByRole("button", { exact: true, name: RINGED }).click();

  await expect
    .poll(() => readDay(lessonId))
    .toMatchObject({
      embeddedFinished: 2,
      embeddedOpened: 2,
      embeddedWentOn: 1,
      finished: 2,
      opened: 2,
      wentOn: 1,
    });

  expect(visits.filter(({ sent }) => sent.opened)).toHaveLength(2);
  expect(visits.every(({ cookie, sent }) => sent.embedded && cookie === undefined)).toBe(true);
  await expect(reader.cookies()).resolves.toStrictEqual([]);
});

test("a lesson with no product to open stays on its last screen inside another site, however fast someone taps, and plays again", async ({
  browser,
}) => {
  const company = await visitedCompany({ name: "Larch Lamps" });

  const { lessons } = await pageCourseFixture({
    action: null,
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  const src = `${company.url}/en/embed/${foundRow(lessons[0]).id}`;
  const code = `<iframe src="${src}" width="343" height="500"></iframe>`;
  const phone = await browser.newContext({ hasTouch: true });
  const article = await openArticle({ code, context: phone });
  const frame = frameOf(article);
  const next = frame.getByRole("button", { name: "Continue" });
  const again = frame.getByRole("button", { name: "Start again" });

  await expect(next).toBeEnabled();

  const box = await next.boundingBox();
  const [x, y] = [(box?.x ?? 0) + 10, (box?.y ?? 0) + 10];

  // "Start again" comes up under the second tap.
  await article.touchscreen.tap(x, y);
  await article.touchscreen.tap(x, y);

  await expect(frame.getByRole("main").getByText("The lamp is on.").last()).toBeVisible();
  await expect(next).toBeHidden();

  await again.press("ArrowRight");

  await expect(again).toBeVisible();

  await again.click();

  await expect(frame.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
});

test("a lesson that left says so inside the page that holds it, and leads to the company's others", async ({
  context,
}) => {
  const company = await visitedCompany({ name: "Pine Lamps" });

  const { lessons } = await pageCourseFixture({
    hiddenAt: new Date(),
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  const src = `${company.url}/en/embed/${foundRow(lessons[0]).id}`;
  const article = await openArticle({ code: `<iframe src="${src}"></iframe>`, context });
  const frame = frameOf(article);

  await expect(frame.getByText("This lesson isn’t here anymore.")).toBeVisible();

  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    frame.getByRole("link", { name: "Pine Lamps’s lessons" }).click(),
  ]);

  await expect(tab.getByRole("heading", { level: 1, name: company.name })).toBeVisible();
  expect(article.url()).toBe(HELP);
});

test("only a lesson's own address opens in someone else's frame", async ({ baseURL, request }) => {
  const company = await visitedCompany({ name: "Birch Lamps" });

  const { lessons } = await pageCourseFixture({
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  const embed = `/en/embed/${foundRow(lessons[0]).id}`;

  const read = async (path: string) => {
    const response = await request.get(`${baseURL}${path}`, {
      headers: { host: company.host },
      maxRedirects: 0,
    });

    const { "content-security-policy": policy, "x-frame-options": frame } = response.headers();

    return {
      cookie: response.headers()["set-cookie"],
      frame,
      path,
      policy,
      status: response.status(),
    };
  };

  await expect(read(embed)).resolves.toStrictEqual({
    cookie: undefined,
    frame: undefined,
    path: embed,
    policy: "frame-ancestors *",
    status: 200,
  });

  const others = await Promise.all(
    [
      ...siteRoutes.map((route) => `/en/${fillRoute(route, {})}`.replace(/\/$/u, "")),
      "/",
      "/look.css",
      "/en/embed/not-an-id",
      `${embed}/more`,
      `/en/lessons${embed}`,
    ].map((path) => read(path)),
  );

  expect(others.filter(({ frame, policy }) => frame !== "DENY" || policy)).toStrictEqual([]);
});
