import { randomUUID } from "node:crypto";
import { instant } from "@next/playwright";
import { type LessonVisitInput } from "@zoonk/core/brands/lessons/contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { PRODUCT_ACTION, RINGED, pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { createAccount } from "./site-account";
import { expect, test } from "./test";
import { subscribeCompany, visitedCompany } from "./visited-company";

test("a visitor taps through a lesson on the real product, to the company's button and the next one", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Halden Lamps" });
  const place = { organizationId: company.organizationId, productId: company.product.id };

  const [first, second] = await Promise.all([
    pageCourseFixture({ ...place, title: "Turn on a lamp" }),
    pageCourseFixture({ ...place, position: 1, title: "Dim it for reading" }),
  ]);

  const visits: LessonVisitInput[] = [];

  page.on("request", (request) => {
    if (request.url().endsWith(`/lessons/${first.lessons[0]?.id}/visits`)) {
      visits.push(request.postDataJSON());
    }
  });

  await page.goto(company.url);

  await expect(page.getByRole("heading", { level: 1, name: company.name })).toBeVisible();

  await page.getByRole("link", { name: /Turn on a lamp/u }).click();
  await page.waitForURL("**/lessons/*");

  await page.getByRole("button", { exact: true, name: RINGED }).click();

  await expect(page.getByRole("link", { name: PRODUCT_ACTION.label })).toHaveAttribute(
    "href",
    PRODUCT_ACTION.url,
  );

  const screens = await db.query.steps.findMany({
    columns: { id: true },
    orderBy: { position: "asc" },
    where: { lessonId: foundRow(first.lessons[0]).id },
  });

  await expect
    .poll(() => visits.flatMap(({ reached = [] }) => reached))
    .toStrictEqual(screens.map(({ id }) => id));

  expect(visits.filter(({ opened }) => opened)).toHaveLength(1);
  expect(visits.filter(({ finished }) => finished)).toHaveLength(1);

  await page.getByRole("link", { name: "Next: Dim it for reading" }).click();
  await page.waitForURL(`**/lessons/${second.course.slug}`);

  // Back is the page from any lesson, with a check on the one this device finished.
  await page.goBack();
  await page.waitForURL(company.url);

  await expect(page.getByRole("link", { name: /Turn on a lamp.*Finished/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dim it for reading.*Finished/u })).toHaveCount(0);

  await expect(
    db.$count(tables.goals, eq(tables.goals.organizationId, company.organizationId)),
  ).resolves.toBe(0);
});

test("a small laptop shows the whole line under a tall picture", async ({ page }) => {
  await page.setViewportSize({ height: 625, width: 1366 });
  const company = await visitedCompany({ name: "Birch Lamps" });

  const { course } = await pageCourseFixture({
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  await page.goto(`${company.url}/lessons/${course.slug}`);

  await expect(
    page.getByRole("main").getByText(`Press the ${RINGED}.`).filter({ visible: true }),
  ).toBeInViewport({ ratio: 1 });
});

test("a visitor who doesn't find it sends the company their words, and can try again when it fails", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Fjord Lamps" });
  const words = "can I dim it from bed?";
  await page.goto(company.url);

  const field = page.getByRole("textbox", { name: "Looking for something else?" });
  const send = page.getByRole("button", { name: "Send this to Fjord Lamps" });
  await expectHydrated(field);
  await page.route("**/v1/brands/*/asks", (route) => route.abort(), { times: 1 });
  await field.fill(words);
  await send.click();

  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(field).toHaveValue(words);

  await send.click();

  await expect(page.getByText("Sent to Fjord Lamps")).toBeVisible();

  await expect(
    db.query.brandProblems.findFirst({
      where: { fromVisitor: true, organizationId: company.organizationId },
    }),
  ).resolves.toMatchObject({ askCount: 1, title: words });
});

test("someone takes a course with no account, goes on where they stopped and ends in the product", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Moss Lamps" });
  const place = { organizationId: company.organizationId, productId: company.product.id };

  const [{ course, lessons }, single] = await Promise.all([
    pageCourseFixture({ ...place, chapters: 2, title: "Hang a lamp" }),
    pageCourseFixture({ ...place, position: 1 }),
  ]);

  const [first, second] = lessons;

  const play = async () => {
    await page.getByRole("button", { exact: true, name: RINGED }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
  };

  await page.goto(`${company.url}/courses/${single.course.slug}`);
  await page.waitForURL(`**/lessons/${single.course.slug}`);

  await page.goto(company.url);
  await page.getByRole("link", { name: /Hang a lamp.*2 lessons/u }).click();
  await page.waitForURL(`**/courses/${course.slug}`);

  await expect(page.getByRole("heading", { name: "Hang a lamp, chapter 2" })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Start" }).click();
  await page.waitForURL(`**/lessons/${course.slug}/${first?.slug}`);
  await play();

  await expect(page.getByRole("link", { name: "Next: Hang a lamp, part 2" })).toBeVisible();

  await page.goto(`${company.url}/courses/${course.slug}`);

  await expect(page.getByRole("link", { name: /Finished.*Hang a lamp, part 1/u })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Continue" }).click();
  await page.waitForURL(`**/lessons/${course.slug}/${second?.slug}`);
  await play();

  await expect(page.getByRole("link", { name: PRODUCT_ACTION.label })).toHaveAttribute(
    "href",
    PRODUCT_ACTION.url,
  );
});

test("a lesson left halfway opens on the screen someone had open, and ticks only what they saw", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Fern Lamps" });

  const { course, lessons } = await pageCourseFixture({
    chapters: 2,
    organizationId: company.organizationId,
    productId: company.product.id,
    title: "Hang a lamp",
  });

  const first = foundRow(lessons[0]);

  await Promise.all([
    libraryStepFixture({ content: { text: "Dim it." }, lessonId: first.id, position: 2 }),
    libraryStepFixture({ content: { text: "Dust it." }, lessonId: first.id, position: 3 }),
  ]);

  const stopped = page.getByRole("main").getByText("The lamp is on.").last();
  const row = (name: RegExp) => page.getByRole("complementary").getByRole("button", { name });
  await page.goto(`${company.url}/lessons/${course.slug}/${first.slug}`);
  await row(/Dim it/u).click();

  await expect(page.getByRole("main").getByText("Dim it.").last()).toBeVisible();
  await expect(row(/The lamp is on\s*, read/u)).toHaveCount(0);

  await row(/The lamp is on/u).click();

  await expect(stopped).toBeVisible();
  await expect(row(/Dim it\s*, read/u)).toBeVisible();

  await page.getByRole("link", { name: "Hang a lamp" }).click();
  await page.waitForURL(`**/courses/${course.slug}`);
  await page.getByRole("link", { name: /Hang a lamp, part 1/u }).click();

  await expect(stopped).toBeVisible();
});

test("a search finds a lesson inside a course by what its screens say", async ({ page }) => {
  const company = await visitedCompany({ name: "Alder Lamps" });

  const { course, lessons } = await pageCourseFixture({
    chapters: 2,
    lessons: 10,
    organizationId: company.organizationId,
    productId: company.product.id,
    title: "Hang a lamp",
  });

  const found = foundRow(lessons[4]);

  await db
    .update(tables.steps)
    .set({ content: { text: "No light? Look at the fuse box first." } })
    .where(matching.steps({ lessonId: found.id, position: 1 }));

  await page.goto(company.url);
  const field = page.getByRole("searchbox", { name: "What do you want to do?" });
  await expectHydrated(field);
  await field.fill("fuse");
  await page.getByRole("link", { name: /Hang a lamp, part 5/u }).click();
  await page.waitForURL(`**/lessons/${course.slug}/${found.slug}`);

  await page.goto(`${company.url}/products`);
  await expectHydrated(page.getByRole("link", { name: "Courses" }));
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search or ask" }).fill("fuse");
  await page.getByRole("option", { name: /Hang a lamp, part 5/u }).click();
  await page.waitForURL(`**/lessons/${course.slug}/${found.slug}`);
});

test("every screen of a lesson is in its page's HTML and on paper", async ({ page }) => {
  const company = await visitedCompany({ name: "Birch Lamps" });

  const { course } = await pageCourseFixture({
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  const response = await page.goto(`${company.url}/lessons/${course.slug}`);
  const html = await response?.text();

  expect(html).toContain("The lamp is on.");
  expect(html).toContain('"@type":"HowTo"');

  await page.emulateMedia({ media: "print" });

  await expect(page.getByText("The lamp is on.")).toBeVisible();
  await expect(page.getByRole("img", { name: "A lamp beside its switch" })).toBeVisible();
});

test("an AI agent reads a course and its lessons as text", async ({ baseURL, request }) => {
  const company = await visitedCompany({ name: "Hazel Lamps" });

  const { course, lessons } = await pageCourseFixture({
    chapters: 2,
    lessons: 4,
    organizationId: company.organizationId,
    productId: company.product.id,
    title: "Wire a lamp",
  });

  const second = foundRow(lessons[1]);
  const code = '```ts title="lamp.ts" {2}\nconst lamp = open();\nawait lamp.on();\n```';

  await db
    .update(tables.steps)
    .set({ content: { text: `Turn it on.\n\n${code}` } })
    .where(matching.steps({ lessonId: second.id, position: 1 }));

  const path = `/lessons/${course.slug}/${second.slug}`;
  const { host } = company;
  const index = await request.get(`${baseURL}/llms.txt`, { headers: { host } });

  expect(index.headers()["content-type"]).toContain("text/markdown");
  await expect(index.text()).resolves.toContain(`${path}.md`);

  const asked = await request.get(`${baseURL}${path}`, {
    headers: { accept: "text/markdown", host },
  });

  await expect(asked.text()).resolves.toContain(code);
});

test("a team plays its page's lessons before the page is live, and nobody else can", async ({
  browser,
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Rowan Lamps", site: { state: "draft" } });

  const [{ course }, { cookies, userId }] = await Promise.all([
    pageCourseFixture({ organizationId: company.organizationId, productId: company.product.id }),
    createAccount(),
  ]);

  await db
    .insert(tables.members)
    .values({ organizationId: company.organizationId, role: "owner", userId });

  const stranger = await browser.newPage();
  await stranger.goto(`${company.url}/lessons/${course.slug}`);

  await expect(stranger.getByRole("button", { exact: true, name: RINGED })).toHaveCount(0);

  const url = await visitSite({ cookie: cookies, host: company.host });
  await page.goto(`${url}/lessons/${course.slug}`);

  await expect(page.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
});

test("a visitor of a page with many lessons finds one by a few words or by its topic", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Alder Lamps" });
  const { organizationId, product } = company;

  const [wall, ceiling] = await Promise.all([
    brandTopicFixture({ organizationId, words: { en: "On the wall" } }),
    brandTopicFixture({ organizationId, position: 1, words: { en: "On the ceiling" } }),
  ]);

  const place = { organizationId, productId: product.id };

  await Promise.all([
    pageCourseFixture({ ...place, title: "Stop a lamp that flickers", topicId: wall.id }),
    ...["one", "two", "three", "four", "five", "six", "seven"].map((name, index) =>
      pageCourseFixture({
        ...place,
        position: index + 1,
        title: `Hang lamp ${name}`,
        topicId: ceiling.id,
      }),
    ),
  ]);

  await page.goto(company.url);
  const lessons = page.getByRole("main").getByRole("link", { name: /lamp /u });

  await expect(lessons).toHaveCount(8);

  const field = page.getByRole("searchbox", { name: "What do you want to do?" });
  await expectHydrated(field);
  await field.fill("why does my lamp flicker");

  await expect(lessons).toHaveCount(1);
  await expect(lessons).toHaveAccessibleName(/Stop a lamp that flickers/u);

  await field.fill("change my delivery");

  await expect(page.getByRole("button", { name: "Send this to Alder Lamps" })).toBeEnabled();

  // Picking a topic is another question, so the words go.
  await page.getByRole("link", { exact: true, name: "On the ceiling" }).click();
  await page.waitForURL("**/topics/on-the-ceiling");

  await expect(lessons).toHaveCount(7);
  await expect(field).toHaveValue("");

  await page.reload();

  await expect(lessons).toHaveCount(7);

  await page.goBack();

  await expect(lessons).toHaveCount(8);
});

test("a lesson's printed address opens the company's page once the lesson is hidden", async ({
  page,
}) => {
  const company = await visitedCompany({ name: "Pine Lamps" });

  const { course } = await pageCourseFixture({
    hiddenAt: new Date(),
    organizationId: company.organizationId,
    productId: company.product.id,
  });

  await page.goto(`${company.url}/lessons/${course.slug}`);

  await expect(page.getByRole("heading", { level: 1, name: "Pine Lamps" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`^${company.url}/?$`, "u"));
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

  await expect(page.getByRole("heading", { level: 1, name: company.name })).toBeVisible();

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);

  await page.getByRole("link", { name: "Make it yours" }).click();

  await expect(page.getByRole("heading", { name: "Where should we save it?" })).toBeVisible();
});

test("someone with no account fixes what we found, enters one code and is led to their first lesson", async ({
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

  await expect(page.getByRole("heading", { name: "Your page is ready" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Desk lamps" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Make your first lesson" })).toHaveAttribute(
    "href",
    /\/dashboard\/lessons\/new$/u,
  );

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

  await page.getByRole("link", { name: "Later" }).click();

  await expect(page.getByText("Only you see this")).toBeVisible();

  await expect(
    db.$count(tables.academyCourses, matching.academyCourses({ course: { organizationId } })),
  ).resolves.toBe(0);
});

test("an owner looks over the page alone, and going live opens it to everyone", async ({
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Alder Lamps", site: { state: "draft" } });
  const { host, organizationId, slug, url } = company;

  const [{ cookies, userId }, { course }] = await Promise.all([
    createAccount(),
    pageCourseFixture({ organizationId, productId: company.product.id }),
  ]);

  await db.insert(tables.members).values({ organizationId, role: "owner", userId });

  await visitSite({ cookie: cookies, host });
  await page.goto(url);

  await expect(page.getByRole("heading", { level: 1, name: "Alder Lamps" })).toBeVisible();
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

  await expect(page.getByRole("heading", { name: "Your page is live" })).toBeVisible();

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

  const [{ course }] = await Promise.all([
    pageCourseFixture({ organizationId: company.organizationId, productId: company.product.id }),
    subscribeCompany(company.organizationId),
    db
      .insert(tables.siteDomains)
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
    [new URL(picture ?? "").pathname, `/en/share-card?lesson=${course.slug}`].map((path) =>
      request.get(`${baseURL}${path}`, { headers: { host: company.host } }),
    ),
  );

  expect(pictures.map((image) => image.headers()["content-type"])).toStrictEqual([
    "image/png",
    "image/png",
  ]);

  const sitemap = await request.get(`${baseURL}/sitemap.xml`, { headers: { host: company.host } });
  const listed = await sitemap.text();

  expect(listed).toContain(`<loc>https://${hostname}/lessons/${course.slug}</loc>`);

  expect(listed).toContain(`<loc>https://${hostname}/pt/products/${company.product.slug}</loc>`);

  // A language it doesn't offer opens the same page in its main one.
  await page.goto(`${company.url}/fr/products/${company.product.slug}`);
  await page.waitForURL(`**/en/products/${company.product.slug}`);

  await expect(page.getByRole("heading", { name: company.product.name })).toBeVisible();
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
