import { gzipSync } from "node:zlib";
import { type Page, expect, test } from "@playwright/test";
import { waitForStaticPagePrefetch } from "@zoonk/e2e/full-prefetch";

const NORA = "nora-lindqvist";
const BOAT = "/projects/0193a000-0000-7000-8000-000000000001";

/** Somebody's address, as a browser on this machine reaches it. */
function urlOf(name: string, path = "/") {
  return `http://${name}.localhost:${process.env.E2E_PEOPLE_PORT}${path}`;
}

/** Opens a page, waits for these to load ahead, then holds the server's answers back: what opens after was ready. */
async function openWithPrefetched(page: Page, ...paths: string[]) {
  await Promise.all([
    page.goto(urlOf(NORA)),
    ...paths.map((path) => waitForStaticPagePrefetch(page, path)),
  ]);

  await page.route("**/*_rsc=*", () => {});
}

test("a page opens on experience, and each tab opens from what was loaded ahead", async ({
  page,
}) => {
  await openWithPrefetched(page, "/projects", "/skills");
  const tabs = page.getByRole("navigation", { name: "Nora Lindqvist" });

  await expect(tabs.getByRole("link", { name: "Experience" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await expect(page.getByRole("heading", { name: "Boatbuilder" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Confirmed by Havn Boatyard" })).toHaveCount(2);

  await tabs.getByRole("link", { name: "Skills" }).click();

  await expect(page).toHaveURL(urlOf(NORA, "/skills"));
  await expect(page.getByText("B2 · Tested · Oct 2026")).toBeVisible();

  await tabs.getByRole("link", { name: "Projects" }).click();

  await expect(page.getByRole("link", { name: /A boat in two halves/u })).toBeVisible();
});

test("a project opens from its picture and leads to the others", async ({ page }) => {
  await openWithPrefetched(page, BOAT);
  await page.getByRole("link", { name: "A boat in two halves" }).click();

  await expect(page).toHaveURL(urlOf(NORA, BOAT));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A boat in two halves");
  await expect(page.getByText("Wood joinery")).toBeVisible();
  await expect(page.getByRole("link", { name: /Sewing a first sail/u })).toBeVisible();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the whole page reads, its links work and interests filter", async ({ page }) => {
    await page.goto(urlOf(NORA));
    await page.getByRole("link", { name: "Interests" }).first().click();

    await expect(page.getByText("The Summer Book")).toBeVisible();

    await page.getByText("Listen", { exact: true }).click();

    await expect(page.getByText("Agnes Obel")).toBeVisible();
    await expect(page.getByText("The Summer Book")).toBeHidden();
  });
});

test("a tab with nothing in it, or the first, sends its visitor to the page's start", async ({
  page,
}) => {
  await page.goto(urlOf("jonas-weber", "/projects"));

  await expect(page).toHaveURL(urlOf("jonas-weber"));

  await page.goto(urlOf("rui", "/projects"));

  await expect(page).toHaveURL(urlOf("rui"));
  await expect(page.getByText("A barraca da feira de sábado")).toBeVisible();
});

test("an address nobody has answers 404 and says what Zoonk is", async ({ page }) => {
  const answer = await page.goto(urlOf("nobody-here"));

  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Nobody has this page yet" })).toBeVisible();

  const project = await page.goto(urlOf(NORA, "/projects/none"));

  expect(project?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("an old address leads to the new one, and never to somebody else's pages", async ({
  request,
}) => {
  const old = await request.get(urlOf("nora"), { maxRedirects: 0 });

  expect(old.status()).toBe(308);
  expect(old.headers().location).toBe("https://nora-lindqvist.zoonk.me/");

  const inside = await request.get(urlOf(NORA, "/jonas-weber.zoonk.me"));

  expect(inside.status()).toBe(404);
});

test("search engines find only who wants to be found", async ({ page, request }) => {
  await page.goto(urlOf(NORA, "/skills"));

  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    "https://nora-lindqvist.zoonk.me/skills",
  );

  const sitemap = await request.get(urlOf(NORA, "/sitemap.xml"));

  await expect(sitemap.text()).resolves.toContain(`https://nora-lindqvist.zoonk.me${BOAT}`);

  await page.goto(urlOf("jonas-weber", "/skills"));

  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex, nofollow");

  const hidden = await request.get(urlOf("jonas-weber", "/sitemap.xml"));

  expect(hidden.status()).toBe(404);
});

test("a visit sets no cookie and asks no other site for anything", async ({ context, page }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));
  await openWithPrefetched(page, "/projects", "/skills", "/interests", BOAT);

  expect([...hosts].filter(Boolean)).toStrictEqual([`${NORA}.localhost`]);
  await expect(context.cookies()).resolves.toStrictEqual([]);
});

/** What a phone on a slow line downloads before a page reads: gzipped, as every host sends it. */
test("a page stays light", async ({ page, request }) => {
  const weigh = async (path: string) => {
    const response = await request.get(urlOf(NORA, path));
    return gzipSync(await response.body()).length;
  };

  const [home, project, skills] = await Promise.all([weigh("/"), weigh(BOAT), weigh("/skills")]);

  expect(Math.max(home, project, skills)).toBeLessThan(15_000);

  await page.goto(urlOf(NORA));

  const scripts = await page
    .locator("script[src]:not([nomodule])")
    .evaluateAll((all) => all.map((script) => script.getAttribute("src") ?? ""));

  const sizes = await Promise.all(scripts.map((path) => weigh(path)));

  // React and Next.js alone. Ours would come on top.
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(150_000);
});
