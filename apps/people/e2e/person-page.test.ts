import { gzipSync } from "node:zlib";
import { type Page, expect, test } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { waitForStaticPagePrefetch } from "@zoonk/e2e/full-prefetch";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { CACHE_SECRET } from "./cache-secret";

const NORA = "nora-lindqvist";

/** Where the project's page is: its id is the database's. */
async function findBoat(): Promise<string> {
  const project = foundRow(
    await db.query.projects.findFirst({
      where: { title: "A boat in two halves", user: { username: "nora_lindqvist" } },
    }),
  );

  return `/projects/${project.id}`;
}

/** Somebody's address, as a browser on this machine reaches it. */
function urlOf(name: string, path = "/") {
  return `http://${name}.localhost:${process.env.E2E_PORT}${path}`;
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
  await expect(page.getByRole("img", { name: "Confirmed by Marlowick" })).toHaveCount(1);

  await tabs.getByRole("link", { name: "Skills" }).click();

  await expect(page).toHaveURL(urlOf(NORA, "/skills"));

  const english = page.getByRole("listitem").filter({ hasText: "English" });

  await expect(english).toContainText(/B2.*Tested.*Oct 2026/u);

  await tabs.getByRole("link", { name: "Projects" }).click();

  await expect(page.getByRole("link", { name: /A boat in two halves/u })).toBeVisible();
});

test("the words around a page are in the visitor's language, or else its owner's", async ({
  request,
}) => {
  const read = async (language: string) => {
    const page = await request.get(urlOf(NORA, "/skills"), {
      headers: { "accept-language": language },
    });

    return page.text();
  };

  const [portuguese, japanese, unknown] = await Promise.all([
    read("pt-BR,pt;q=0.9,en;q=0.8"),
    read("zh-CN,zh;q=0.9,ja;q=0.8"),
    read("nl"),
  ]);

  expect(portuguese).toContain("<title>Habilidades · Nora Lindqvist</title>");
  expect(japanese).toContain("<title>スキル · Nora Lindqvist</title>");
  expect(unknown).toContain("<title>Skills · Nora Lindqvist</title>");
});

test("a project opens from its picture and leads to the others", async ({ page }) => {
  const boat = await findBoat();
  await openWithPrefetched(page, boat);
  await page.getByRole("link", { name: "A boat in two halves" }).click();

  await expect(page).toHaveURL(urlOf(NORA, boat));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A boat in two halves");
  await expect(page.getByText("Wood joinery")).toBeVisible();
  await expect(page.getByRole("link", { name: /Sewing a first sail/u })).toBeVisible();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the whole page reads, its links work and interests filter", async ({ page }) => {
    await page.goto(urlOf(NORA));
    await page.getByRole("link", { name: "Interests" }).first().click();

    await expect(page.getByText("The Salt Orchard")).toBeVisible();

    await page.getByText("Listen", { exact: true }).click();

    await expect(page.getByText("Harbor field recordings")).toBeVisible();
    await expect(page.getByText("The Salt Orchard")).toBeHidden();
  });
});

test("a tab with nothing in it, or the first, sends its visitor to the page's start", async ({
  page,
}) => {
  await page.goto(urlOf("jonas-weber", "/projects"));

  await expect(page).toHaveURL(urlOf("jonas-weber"));

  await page.goto(urlOf("rui-tavares", "/projects"));

  await expect(page).toHaveURL(urlOf("rui-tavares"));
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

test("an address leads on when its owner moved or stopped paying, and shows nothing private", async ({
  request,
}) => {
  const open = (name: string) => request.get(urlOf(name), { maxRedirects: 0 });

  const [left, unpaid, unpublished, removed, inside] = await Promise.all([
    open("nora-boats"),
    open("mina-okafor"),
    open("leo-marsh"),
    open("vera-stone"),
    request.get(urlOf(NORA, "/jonas-weber.zoonk.me")),
  ]);

  expect(left.headers().location).toBe("https://nora-lindqvist.zoonk.me");
  expect(unpaid.headers().location).toMatch(/\/@mina_okafor$/u);

  expect([unpublished, removed, inside].map((page) => page.status())).toStrictEqual([
    404, 404, 404,
  ]);
});

/** A subscriber whose page others can open, with a photo they show. */
async function subscriber() {
  const person = await personFixture({ profile: { line: "I bake bread.", showsPhoto: true } });
  const photo = `https://${PUBLIC_IMAGE_HOSTS[0]}/${getPagePictureFolder(person.id)}photo.webp`;

  await Promise.all([
    db.update(tables.users).set({ image: photo }).where(eq(tables.users.id, person.id)),
    subscriptionFixture({ referenceId: person.id }),
  ]);

  return { ...person, name: person.username.replaceAll("_", "-"), photo };
}

test("a page takes an edit the moment it's told, and only from our own apps", async ({
  request,
}) => {
  const { id, name, photo } = await subscriber();
  const read = () => request.get(urlOf(name)).then((page) => page.text());

  await expect(read()).resolves.toContain(photo);

  await db
    .update(tables.profiles)
    .set({ line: "I bake rye bread.", showsPhoto: false })
    .where(eq(tables.profiles.userId, id));

  const tell = (secret: string) =>
    request.post(`http://localhost:${process.env.E2E_PORT}/api/cache/tags`, {
      data: { tags: [`person:${id}`] },
      headers: { "x-app-cache-secret": secret },
    });

  expect((await tell("a guess")).status()).toBe(401);
  await expect(read()).resolves.toContain("I bake bread.");

  expect((await tell(CACHE_SECRET)).status()).toBe(200);

  const edited = await read();

  expect(edited).toContain("I bake rye bread.");
  expect(edited).not.toContain(photo);
});

test("a shared link has a picture, for someone who shows a photo and someone who doesn't", async ({
  request,
}) => {
  const { name } = await subscriber();

  const pictures = await Promise.all(
    [name, NORA].map((owner) => request.get(urlOf(owner, "/share-card"))),
  );

  for (const picture of pictures) {
    expect(picture.status()).toBe(200);
    expect(picture.headers()["content-type"]).toBe("image/png");
  }
});

test("a domain of their own opens their page, and is the address search engines keep", async ({
  request,
}) => {
  const { id, name } = await subscriber();
  const hostname = `${name}.example.com`;

  await db
    .insert(tables.siteDomains)
    .values({ challenge: id, hostname, provedAt: new Date(), userId: id, verifiedAt: new Date() });

  const answers = await Promise.all(
    [hostname, `${name}.zoonk.me`].map((host) =>
      request.get(`http://localhost:${process.env.E2E_PORT}/`, { headers: { host } }),
    ),
  );

  const pages = await Promise.all(answers.map((answer) => answer.text()));

  for (const page of pages) {
    expect(page).toContain(`<link rel="canonical" href="https://${hostname}/"/>`);
  }
});

test("search engines find only who wants to be found", async ({ page, request }) => {
  await page.goto(urlOf(NORA, "/skills"));

  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    "https://nora-lindqvist.zoonk.me/skills",
  );

  const [boat, sitemap] = await Promise.all([findBoat(), request.get(urlOf(NORA, "/sitemap.xml"))]);

  await expect(sitemap.text()).resolves.toContain(`https://nora-lindqvist.zoonk.me${boat}`);

  await page.goto(urlOf("jonas-weber", "/skills"));

  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex, nofollow");

  const hidden = await request.get(urlOf("jonas-weber", "/sitemap.xml"));

  expect(hidden.status()).toBe(404);
});

test("a visit sets no cookie and asks no other site for anything", async ({ context, page }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));
  await openWithPrefetched(page, "/projects", "/skills", "/interests");

  expect([...hosts].filter(Boolean)).toStrictEqual([`${NORA}.localhost`]);
  await expect(context.cookies()).resolves.toStrictEqual([]);
});

/** What a phone on a slow line downloads before a page reads: gzipped, as every host sends it. */
test("a page stays light", async ({ page, request }) => {
  const weigh = async (path: string) => {
    const response = await request.get(urlOf(NORA, path));
    return gzipSync(await response.body()).length;
  };

  const boat = await findBoat();

  const [home, project, skills] = await Promise.all([weigh("/"), weigh(boat), weigh("/skills")]);

  expect(Math.max(home, project, skills)).toBeLessThan(15_000);

  await page.goto(urlOf(NORA));

  const scripts = await page
    .locator("script[src]:not([nomodule])")
    .evaluateAll((all) => all.map((script) => script.getAttribute("src") ?? ""));

  const sizes = await Promise.all(scripts.map((path) => weigh(path)));

  // React and Next.js alone. Ours would come on top.
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(150_000);
});
