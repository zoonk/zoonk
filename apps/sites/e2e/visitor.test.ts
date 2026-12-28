import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { authorizeSite } from "@zoonk/auth/site-login";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { attachFile } from "@zoonk/e2e/attach-file";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { createAccount } from "./site-account";
import { expect, test } from "./test";
import { addCourse, subscribeCompany, visitedCompany } from "./visited-company";

const RUN_TIMEOUT_MS = 30_000;

test("a visitor's words become a plan on that company's site, and a refresh keeps the place", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Halden Lamps" });
  await page.goto(company.url);

  await expect(
    page.getByRole("heading", { level: 1, name: `${company.name} Academy` }),
  ).toBeVisible();

  // The connection drops just as the reading is done: the answer still comes, with nothing to press.
  await page.route("**/v1/brand-requests/*", (route) => route.abort(), { times: 1 });

  await page
    .getByRole("textbox", { name: "What do you want to do?" })
    .fill("get paid sooner by my customers");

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

  await expect(
    page.getByRole("heading", { level: 1, name: `${company.name} Academy` }),
  ).toBeVisible();

  await expect(page.getByRole("link", { name: "Today" })).toHaveCount(0);

  await page.goBack();

  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/today");

  // The next day the company's address opens the plan.
  await page.goto(company.url);
  await page.waitForURL("**/today");
});

test("a visitor finds a course by a few words or by its topic, whose address can be shared", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Alder Lamps" });

  const [wall, ceiling] = await Promise.all([
    brandTopicFixture({ organizationId: company.organizationId, words: { en: "On the wall" } }),
    brandTopicFixture({
      organizationId: company.organizationId,
      position: 1,
      words: { en: "On the ceiling" },
    }),
  ]);

  await Promise.all([
    addCourse(company, { title: "Stop a lamp that flickers", topicId: wall.id }),
    ...["one", "two", "three", "four", "five", "six", "seven"].map((name) =>
      addCourse(company, {
        line: "A hook holds more than a nail.",
        title: `Hang lamp ${name}`,
        topicId: ceiling.id,
      }),
    ),
  ]);

  await page.goto(company.url);

  const courses = page
    .getByRole("region", { name: "Courses" })
    .getByRole("link", { name: /lamp/iu });

  await expect(courses).toHaveCount(8);

  const field = page.getByRole("textbox", { name: "What do you want to do?" });
  await expectHydrated(field);
  await field.fill("why does my lamp flicker");

  await expect(courses).toHaveCount(1);
  await expect(courses).toHaveAccessibleName(/Stop a lamp that flickers/u);

  // Picking a topic is another question, so the words go.
  await page.getByRole("link", { exact: true, name: "On the ceiling" }).click();
  await page.waitForURL("**/topics/on-the-ceiling");

  await expect(courses).toHaveCount(7);
  await expect(field).toHaveValue("");

  await page.reload();

  await expect(courses).toHaveCount(7);

  await page.goBack();

  await expect(courses).toHaveCount(8);
});

test("a problem the company can't solve says so, and changing it keeps the words", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Fjord Lamps" });
  const words = "do something beyond lamps";
  await page.goto(company.url);
  await page.getByRole("textbox", { name: "What do you want to do?" }).fill(words);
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

test("a guest goes from an unclaimed page's private link to a plan and its first lesson, with a file", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Reed Lamps", site: { claimedAt: null } });
  await page.goto(`${company.url}/open/${company.previewKey}`);

  const table = "Hour,Visitors\n8 am,900\n9 am,12600\n10 am,8200\n";

  await attachFile({
    file: { buffer: Buffer.from(table), mimeType: "text/csv", name: "visitors.csv" },
    organizationId: company.organizationId,
    page,
    text: table,
  });

  await expect(page.getByText("visitors.csv")).toBeVisible();

  await page.getByRole("textbox").first().fill("keep my shop open on sale day");
  await page.getByRole("button", { name: "Build my plan" }).click();

  await expect(page.getByRole("heading", { name: "Here’s what we understood" })).toBeVisible({
    timeout: RUN_TIMEOUT_MS,
  });

  // The link's key opens the page and stays in its cookie, out of what the page holds or links to.
  expect(page.url()).not.toContain(company.previewKey);
  expect(await page.content()).not.toContain(company.previewKey);

  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/today");
  await page.getByRole("button", { name: "Start" }).click({ timeout: RUN_TIMEOUT_MS });
  await page.waitForURL("**/learn/**");

  // The first lesson opens on their own numbers.
  await expect(page.getByRole("figure", { name: "Your numbers" })).toContainText("12,600");
});

test("a page nobody has claimed exists only for whoever has its link", async ({
  baseURL,
  page,
  request,
}) => {
  const company = await visitedCompany({ name: "Tide Lamps", site: { claimedAt: null } });
  await page.goto(company.url);

  await expect(page.getByRole("link", { name: "Build an academy for your company" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Tide Lamps");

  const files = await Promise.all(
    ["/robots.txt", "/sitemap.xml", "/share-card"].map((path) =>
      request.get(`${baseURL}${path}`, { headers: { host: company.host } }),
    ),
  );

  expect(files.map((response) => response.status())).toStrictEqual(files.map(() => 404));

  await page.goto(`${company.url}/open/${company.previewKey}`);

  await expect(
    page.getByRole("heading", { level: 1, name: `${company.name} Academy` }),
  ).toBeVisible();

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);

  const course = await addCourse(company);
  await page.goto(`${company.url}/courses/${course.slug}`);

  await expect(page.getByRole("heading", { level: 1, name: course.title })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);

  await page.goBack();
  await page.getByRole("link", { name: "Make it yours" }).click();

  await expect(page.getByRole("heading", { name: "Where should we save it?" })).toBeVisible();
});

test("someone with no account fixes what we found, enters one code and has their academy built from it", async ({
  page,
}) => {
  const company = await visitedCompany({
    name: "Moss Lamps",
    site: { claimedAt: null, state: "found" },
  });

  const { organizationId, product } = company;
  const domain = `${company.slug}.com`;

  // Nobody runs an unclaimed page, whatever the fixture says.
  await Promise.all([
    db
      .update(tables.organizations)
      .set({ domain })
      .where(eq(tables.organizations.id, organizationId)),
    db.delete(tables.members).where(eq(tables.members.organizationId, organizationId)),
  ]);

  const email = `claire@${domain}`;
  await page.goto(`${company.url}/open/${company.previewKey}`);

  await expect(page.getByRole("heading", { name: "Is this you?" })).toBeVisible();

  await page.getByRole("button", { name: `Remove ${product.name}` }).click();
  await page.getByRole("button", { name: "Add something you sell" }).click();
  await page.getByRole("textbox", { name: "Add something you sell" }).fill("Desk lamps");
  await page.getByRole("button", { name: "Save" }).click();

  // Their browser keeps it: nobody has shown the company is theirs yet.
  await page.reload();

  await expect(page.getByRole("listitem")).toHaveText(["Desk lamps"]);

  await expect(
    db.$count(tables.products, matching.products({ archivedAt: { isNull: true }, organizationId })),
  ).resolves.toBe(1);

  await page.getByRole("link", { name: "Yes" }).click();
  await page.getByRole("textbox", { name: "Your work email" }).fill("claire");

  const asked = page.waitForRequest((request) => request.url().includes("/auth/en/claim?"));
  await page.getByRole("button", { name: "Send me a code" }).click();
  const login = await asked;
  const { searchParams } = new URL(login.url());

  // The browser's own error page has to be there first, or it interrupts the way back.
  await expect(page).toHaveURL("chrome-error://chromewebdata/");

  await expect(
    db.query.verifications.findFirst({ where: { id: searchParams.get("code") ?? "" } }),
  ).resolves.toMatchObject({ identifier: `brand-claim-visitor:${organizationId}:${email}` });

  // This suite has no zoonk.com, so the test enters the code there, then sends them back.
  const { userId } = await createAccount({ email });
  const session = foundRow(await db.query.sessions.findFirst({ where: { userId } }));
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + MS_PER_MINUTE);

  await db.insert(tables.verifications).values([
    { expiresAt, identifier: `one-time-token:${token}`, value: session.token },
    { expiresAt, identifier: `brand-claim-proven:${session.id}:${organizationId}`, value: email },
  ]);

  const callback = new URL(searchParams.get("redirectTo") ?? "");
  callback.searchParams.set("token", token);
  await page.goto(callback.toString());

  await page.waitForURL("**/setup");

  await expect(page.getByRole("heading", { name: "What else should we read?" })).toBeVisible();

  await expect(
    db.query.organizations.findFirst({
      columns: {},
      where: { id: organizationId },
      with: {
        members: { columns: { userId: true } },
        products: { columns: { name: true }, where: { archivedAt: { isNull: true } } },
      },
    }),
  ).resolves.toStrictEqual({ members: [{ userId }], products: [{ name: "Desk lamps" }] });

  await page.getByRole("button", { name: "Build my academy" }).click();

  await expect(page.getByRole("heading", { name: "Writing your academy" })).toBeVisible();

  await expect(
    db.query.academyWrites.findMany({
      columns: {},
      where: { product: { organizationId } },
      with: { product: { columns: { name: true } } },
    }),
  ).resolves.toStrictEqual([{ product: { name: "Desk lamps" } }]);
});

test("an owner looks over the academy alone, and going live opens it to everyone", async ({
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Alder Lamps", site: { state: "draft" } });
  const { host, organizationId, slug, url } = company;

  const [{ cookies, userId }, course] = await Promise.all([createAccount(), addCourse(company)]);
  await db.insert(tables.members).values({ organizationId, role: "owner", userId });

  await visitSite({ cookie: cookies, host });
  await page.goto(url);

  await expect(page.getByRole("heading", { name: "Alder Lamps Academy" })).toBeVisible();
  await expect(page.getByText("Only you see this")).toBeVisible();
  await expect(page.getByRole("link", { name: course.title })).toBeVisible();

  await page.getByRole("link", { name: "Go live" }).click();
  await page.getByRole("textbox").fill(slug);
  const press = page.getByRole("button", { name: "Go live" });

  await expect(press).toBeEnabled();

  const answering = page.waitForResponse((response) => response.request().method() === "POST");
  await press.click();
  const answer = await answering;

  // Safari and Firefox would cut a page drawn again off as they leave, and show an error instead.
  expect(answer.headers()["x-action-redirect"]).toContain(url);
  expect(answer.headers()["content-type"] ?? "").not.toContain("text/x-component");

  await expect(page.getByRole("heading", { name: "Your academy is live" })).toBeVisible();

  await page.context().clearCookies();
  await page.goto(url);

  await expect(page.getByRole("link", { name: course.title })).toBeVisible();
  await expect(page.getByText("Only you see this")).toBeHidden();
});

test("Make it yours shows the claim from its prefetch", async ({ page }) => {
  const company = await visitedCompany({ name: "Moss Lamps", site: { claimedAt: null } });
  const prefetched = waitForFullPrefetch(page, "/claim");
  await page.goto(`${company.url}/open/${company.previewKey}`);
  const claim = page.getByRole("link", { name: "Make it yours" });
  await expectHydrated(claim);
  await prefetched;

  await instant(page, async () => {
    await claim.click();

    await expect(page.getByRole("textbox", { name: "Your work email" })).toBeVisible();
  });
});

test("someone logged in with another address sees who the page goes to, and can use the proved one instead", async ({
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Slate Lamps", site: { claimedAt: null } });
  const { host, organizationId } = company;
  const domain = `${company.slug}.com`;
  const email = `claire@${domain}`;

  const [{ cookies, userId }] = await Promise.all([
    createAccount(),
    db
      .update(tables.organizations)
      .set({ domain })
      .where(eq(tables.organizations.id, organizationId))
      .returning()
      .then(foundRow),
    db.delete(tables.members).where(eq(tables.members.organizationId, organizationId)),
  ]);

  const session = foundRow(
    await db.query.sessions.findFirst({ where: { userId }, with: { user: true } }),
  );

  await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + MS_PER_MINUTE),
      identifier: `brand-claim-proven:${session.id}:${organizationId}`,
      value: email,
    });

  await visitSite({ cookie: cookies, host });
  await page.goto(`${company.url}/open/${company.previewKey}`);
  await page.goto(`${company.url}/claim`);

  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("The page’s owner")).toBeVisible();
  await expect(page.getByText(session.user.email)).toBeVisible();

  const asked = page.waitForRequest((request) => request.url().includes("/auth/en/claim?"));
  await page.getByRole("button", { name: "Use another account" }).click();
  const login = await asked;
  const id = new URL(login.url()).searchParams.get("code") ?? "";

  // A new code to the proved address, and the other account is logged out with nothing taken.
  await expect(db.query.verifications.findFirst({ where: { id } })).resolves.toMatchObject({
    identifier: `brand-claim-visitor:${organizationId}:${email}`,
  });

  await expect(db.$count(tables.sessions, eq(tables.sessions.userId, userId))).resolves.toBe(0);

  await expect(
    db.$count(tables.members, eq(tables.members.organizationId, organizationId)),
  ).resolves.toBe(0);
});

test("a website being read keeps asking whether it's done", async ({ page }) => {
  const company = await visitedCompany({
    name: "Fern Lamps",
    site: { claimedAt: null, state: "reading" },
  });

  const answer = page.waitForResponse((response) => response.url().endsWith("/page-progress"));
  await page.goto(`${company.url}/open/${company.previewKey}`);

  await expect(page.getByRole("heading", { name: "Reading your website" })).toBeVisible();

  const response = await answer;

  expect(response.status()).toBe(200);
});

test("a company that isn't live sends everyone to a login, and its claim still opens", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Birch Lamps", site: { state: "draft" } });

  for (const path of ["/", "/start", "/products", "/dashboard"]) {
    // oxlint-disable-next-line no-await-in-loop -- One browser opens one address after the other.
    await page.goto(company.url + path);

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await expect(page.locator("body")).not.toContainText("Birch Lamps");
  }

  await page.goto(`${company.url}/claim`);

  await expect(page.getByRole("heading", { name: "Show it’s your website" })).toBeVisible();
});

test("a claimed page is found at the company's own address, in the languages it offers", async ({
  baseURL,
  page,
  request,
}) => {
  const company = await visitedCompany({ name: "Oak Lamps", site: { languages: ["en", "pt"] } });
  const hostname = `learn-${randomUUID()}.example`;

  const [course] = await Promise.all([
    addCourse(company),
    subscribeCompany(company.organizationId),
    db
      .insert(tables.brandDomains)
      .values({
        challenge: randomUUID(),
        hostname,
        organizationId: company.organizationId,
        verifiedAt: new Date(),
      })
      .returning()
      .then(foundRow),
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

  const picture = await page.locator('meta[property="og:image"]').getAttribute("content");

  const pictures = await Promise.all(
    [new URL(picture ?? "").pathname, `/en/share-card?course=${course.slug}`].map((path) =>
      request.get(`${baseURL}${path}`, { headers: { host: company.host } }),
    ),
  );

  expect(pictures.map((image) => image.headers()["content-type"])).toStrictEqual([
    "image/png",
    "image/png",
  ]);

  const sitemap = await request.get(`${baseURL}/sitemap.xml`, { headers: { host: company.host } });
  const listed = await sitemap.text();

  expect(listed).toContain(`<loc>https://${hostname}/courses/${course.slug}</loc>`);

  expect(listed).toContain(`<loc>https://${hostname}/pt/products/${company.product.slug}</loc>`);

  // A language it doesn't offer opens the same page in its main one.
  await page.goto(`${company.url}/fr/products/${company.product.slug}`);
  await page.waitForURL(`**/en/products/${company.product.slug}`);

  await expect(page.getByRole("heading", { name: company.product.name })).toBeVisible();
});

test("a visitor starts a course from its page and lands on their day", async ({ page }) => {
  const company = await visitedCompany({ name: "Alder Lamps" });
  const course = await addCourse(company);
  await page.goto(`${company.url}/courses/${course.slug}`);
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForURL("**/today");

  await expect(
    db.$count(
      tables.goals,
      matching.goals({ organizationId: company.organizationId, title: course.title }),
    ),
  ).resolves.toBe(1);
});

test("someone logged in who hasn't accepted what a company sees is asked to, instead of failing", async ({
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Rowan Lamps" });

  const [course, { cookies, userId }] = await Promise.all([
    addCourse(company),
    createAccount(),
    subscribeCompany(company.organizationId),
  ]);

  // Its own team, who open its page before anyone else.
  await db
    .insert(tables.members)
    .values({ organizationId: company.organizationId, role: "owner", userId });

  const path = `/courses/${course.slug}`;
  await page.goto(`${await visitSite({ cookie: cookies, host: company.host })}${path}`);

  // This suite has no zoonk.com, where the notice is.
  const asked = page.waitForRequest((request) => new URL(request.url()).pathname === "/login");
  await page.getByRole("button", { name: "Start" }).click();
  const request = await asked;

  expect(new URL(request.url()).searchParams.get("next")).toBe(path);

  await expect(
    db.$count(tables.goals, eq(tables.goals.organizationId, company.organizationId)),
  ).resolves.toBe(0);
});

test("a course's printed address opens the company's page once the course is hidden", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Pine Lamps" });
  const course = await addCourse(company, { hiddenAt: new Date() });

  await page.goto(`${company.url}/courses/${course.slug}`);

  await expect(page.getByRole("heading", { level: 1, name: "Pine Lamps Academy" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`^${company.url}/?$`, "u"));
});

test("an address the page had before opens it at its new one, and keeps whoever has a plan there", async ({
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Ash Lamps" });
  const { host, organizationId, product, slug } = company;
  const old = `${slug}-com`;
  await db.insert(tables.brandPastAddresses).values({ organizationId, slug: old });

  const path = `/products/${product.slug}?from=email`;
  await page.goto(`https://${old}.zoonk.app${path}`);
  await page.waitForURL(`https://${host}${path}`);

  await expect(page.getByRole("heading", { name: product.name })).toBeVisible();

  const { cookies } = await createAccount();
  await visitSite({ cookie: cookies, host: `${old}.zoonk.app` });
  await page.goto(`https://${old}.zoonk.app${path}`);

  await expect(page.getByRole("heading", { name: product.name })).toBeVisible();

  expect(new URL(page.url()).hostname).toBe(`${old}.zoonk.app`);
});

test("a plan someone built before signing up is the paying company's, not one of their own", async ({
  page,
}) => {
  const { name, organizationId } = await visitedCompany({ name: "Birch Lamps" });
  const hostname = `learn-${randomUUID()}.example`;
  const verifiedAt = new Date();

  const [subscription, domain, { cookies, userId }] = await Promise.all([
    subscribeCompany(organizationId),
    db
      .insert(tables.brandDomains)
      .values({ challenge: randomUUID(), hostname, organizationId, verifiedAt })
      .returning()
      .then(foundRow),
    createAccount(),
  ]);

  await page.goto(`https://${hostname}`);

  await page
    .getByRole("textbox", { name: "What do you want to do?" })
    .fill("get paid sooner by my customers");

  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/ask/*");

  await expect(page.getByRole("heading", { name: "Here’s what we understood" })).toBeVisible({
    timeout: RUN_TIMEOUT_MS,
  });

  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.waitForURL("**/today");

  // This suite has no zoonk.com, so the test signs up and agrees there, then sends them back.
  const asked = page.waitForRequest((request) => request.url().includes("/api/site-login?"));
  await page.evaluate(() => globalThis.location.assign("/login"));
  const login = await asked;
  const { searchParams } = new URL(login.url());

  // The browser's own error page has to be there first, or it interrupts the way back.
  await expect(page).toHaveURL("chrome-error://chromewebdata/");

  await db.insert(tables.brandPeople).values({ consentedAt: new Date(), organizationId, userId });

  const state = searchParams.get("state") ?? "";

  const code = await authorizeSite({
    challenge: searchParams.get("challenge") ?? "",
    headers: new Headers({ cookie: cookies }),
    site: {
      domainId: domain.id,
      hostname,
      organizationId,
      subscriptionId: subscription.id,
      verifiedAt,
    },
    state,
  });

  const callback = new URLSearchParams({ code: code ?? "", state });
  await page.goto(`https://${hostname}/auth/callback?${callback.toString()}`);
  await page.waitForURL("**/today");

  await expect(page.getByRole("link", { name }).first()).toBeVisible();

  const goal = foundRow(await db.query.goals.findFirst({ where: { organizationId, userId } }));

  await expect(
    db.query.usageRecords.findFirst({ where: { kind: "goal", targetId: goal.id, userId } }),
  ).resolves.toMatchObject({ sponsorOrganizationId: organizationId });
});

test("Back from a course returns to the group a visitor jumped to", async ({ page }) => {
  const company = await visitedCompany({ name: "Halden Lamps" });

  const [course] = await Promise.all([
    addCourse(company, { title: "Light a hallway all night", topic: "Hotels" }),
    addCourse(company, { topic: "Homes" }),
  ]);

  await page.goto(company.url);

  const home = page.getByRole("heading", { level: 1, name: `${company.name} Academy` });
  const jump = page.getByRole("link", { exact: true, name: "Hotels" });
  await expectHydrated(jump);
  await jump.click();
  await page.waitForURL("**/#courses-*");

  await page.getByRole("link", { name: course.title }).click();

  await expect(page.getByRole("heading", { level: 1, name: course.title })).toBeVisible();

  await page.goBack();

  await expect(home).toBeVisible();
  await expect(page.getByRole("link", { name: course.title })).toBeInViewport();
});
