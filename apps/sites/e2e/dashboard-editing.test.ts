import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Page, type Route } from "@playwright/test";
import { type Filter, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";
import { subscribeCompany } from "./visited-company";

const TYPEFACE = join(
  import.meta.dirname,
  "../../../packages/core/src/library/drawings/page/fonts/geist-mono-latin.woff2",
);

async function ownCompany() {
  const [account, company] = await Promise.all([siteAccount(), brandSiteFixture()]);
  const organizationId = company.organization.id;

  await Promise.all([
    subscribeCompany(organizationId),
    db.insert(tables.members).values({ organizationId, role: "owner", userId: account.userId }),
  ]);

  return { ...company, cookie: account.cookies, host: `${company.organization.slug}.zoonk.app` };
}

/** Keeps what the page sends from here on waiting, until it's let go. */
async function holdActions(page: Page, send: (route: Route) => Promise<void>) {
  const gate = Promise.withResolvers<null>();

  await page.route("**/dashboard/**", async (route) => {
    if (route.request().method() === "POST") {
      await gate.promise;
      await send(route);
    } else {
      await route.continue();
    }
  });

  return () => gate.resolve(null);
}

/**
 * No model answers in these tests, so the server's own refusal arrives as the answer it would have
 * been. It's sent to the test server by name: only the browser knows where a company's address is.
 */
async function answerWith({
  baseURL,
  route,
  text,
}: {
  baseURL: string;
  route: Route;
  text: string;
}) {
  const sent = new URL(route.request().url());
  const { pathname, search } = sent;

  const response = await route.fetch({
    headers: {
      ...(await route.request().allHeaders()),
      host: sent.host,
      "x-forwarded-proto": "https",
    },
    url: `${baseURL}${pathname}${search}`,
  });

  const body = await response.text();

  await route.fulfill({
    body: body.replace(/\{"status":"\w+"\}/u, JSON.stringify({ status: "ready", text })),
    response,
  });
}

test("keeps what someone typed when a teammate changed it first, and takes no edit it wouldn't save", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, organization, page: words } = await ownCompany();
  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/settings/page`);

  const line = page.getByRole("textbox", { name: "Line under your name" });
  const name = page.getByRole("textbox", { exact: true, name: "Name" });
  const publish = page.getByRole("button", { name: "Publish" });

  await line.fill("Which bill is late?");
  await name.fill("Papertrail Books");

  await db
    .update(tables.brandPages)
    .set({ line: "Who owes you money?" })
    .where(eq(tables.brandPages.id, words.id));

  const letGo = await holdActions(page, (route) => route.continue());
  await publish.click();

  await expect(line).toBeDisabled();
  await expect(name).toBeDisabled();

  letGo();

  await expect(page.getByText("changed this to “Who owes you money?”")).toBeVisible();
  await expect(line).toHaveValue("Which bill is late?");

  await expect
    .poll(() => db.query.brandPages.findFirst({ where: { id: words.id } }).then(foundRow))
    .toMatchObject({ line: "Who owes you money?" });

  await expect
    .poll(() => db.query.organizations.findFirst({ where: { id: organization.id } }))
    .toMatchObject({ name: "Papertrail Books" });

  await publish.click();

  await expect
    .poll(() => db.query.brandPages.findFirst({ where: { id: words.id } }).then(foundRow))
    .toMatchObject({ line: "Which bill is late?" });
});

/** What the company's page is painted and titled with, as anyone sees it. */
function readPageLook(page: Page) {
  return page
    .getByRole("heading", { level: 1 })
    .evaluate((title) => ({
      face: getComputedStyle(title).fontFamily,
      page: getComputedStyle(document.documentElement).getPropertyValue("--background"),
    }));
}

test("gives the page its company's color and typeface, seen before they're live, and takes them back", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, organization } = await ownCompany();
  const origin = await visitSite({ cookie, host });
  const publicPage = `${origin}/start`;

  await page.goto(publicPage);
  const before = await readPageLook(page);
  await page.goto(`${origin}/dashboard/settings/page`);

  const look = page.getByRole("region", { name: "Your colors and typeface" });
  const preview = page.locator("[data-look-scope]").filter({ visible: true }).first();

  await look.getByRole("switch").click();
  await look.getByLabel("Page color").fill("#fbf7ef");

  await expect(preview).toHaveCSS("background-color", "rgb(251, 247, 239)");

  await look.getByRole("button", { name: /^Titles/u }).click();
  const list = page.getByRole("dialog", { name: "Titles" });
  const files = list.getByLabel("Add your own");

  await files.setInputFiles({
    buffer: Buffer.from("Read me first"),
    mimeType: "text/plain",
    name: "License.txt",
  });

  await expect(list.getByRole("alert")).toContainText("License.txt");

  await files.setInputFiles({
    buffer: await readFile(TYPEFACE),
    mimeType: "font/woff2",
    name: "Halden-Regular.woff2",
  });

  await expect(list).toBeHidden();
  await expect(look.getByRole("button", { name: "Titles Halden" })).toBeVisible();

  await page.getByRole("button", { name: "Publish" }).click();

  await expect(page.locator("[data-slot=toast-title]")).toHaveText("Your page is updated");

  const typeface = await db.query.brandFonts
    .findFirst({ where: { organizationId: organization.id } })
    .then(foundRow);

  const visitor = await page.context().newPage();
  const file = visitor.waitForResponse(`**/look/${typeface.id}/0`);
  await visitor.goto(publicPage);

  expect((await file).status()).toBe(200);

  await expect(readPageLook(visitor)).resolves.toMatchObject({
    face: expect.stringContaining(typeface.id),
    page: "#fbf7ef",
  });

  await page.locator("[data-slot=toast]").getByRole("button", { name: "Undo" }).click();

  await expect(look.getByRole("switch")).not.toBeChecked();

  await visitor.reload();

  await expect(readPageLook(visitor)).resolves.toStrictEqual(before);
});

test("keeps what someone typed in a sheet that closes under them, until it's published", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, organization } = await ownCompany();
  await brandTopicFixture({ organizationId: organization.id, words: { en: "Getting paid" } });
  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/courses/arrange`);

  const add = page.getByRole("button", { exact: true, name: "Add a topic" });
  const sheet = page.getByRole("dialog", { name: "New topic" });
  const name = sheet.getByRole("textbox", { exact: true, name: "Name" });

  await add.click();
  await name.fill("Late payments");
  await page.keyboard.press("Escape");

  await expect(name).toBeHidden();
  await expect(add).toBeFocused();

  await add.click();

  await expect(name).toHaveValue("Late payments");

  await sheet.getByRole("button", { exact: true, name: "Add" }).click();

  await expect(page.getByRole("button", { name: "Change “Late payments”" })).toBeVisible();

  await add.click();

  await expect(name).toHaveValue("");
});

test("adds a product by hand, and puts it back once it's removed", async ({ page, visitSite }) => {
  const { cookie, host, organization } = await ownCompany();
  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/products`);

  const add = page.getByRole("button", { exact: true, name: "Add" });
  const sheet = page.getByRole("dialog", { name: "New product" });
  const name = sheet.getByRole("textbox", { exact: true, name: "Name" });
  const receipts = page.getByRole("link", { name: "Papertrail Receipts" });
  const title = page.getByRole("heading", { level: 1, name: "Papertrail Receipts" });

  await add.click();
  await name.fill("Papertrail Receipts");
  await sheet.getByRole("textbox", { name: "Line under its name" }).fill("A photo is enough.");
  await sheet.getByRole("button", { exact: true, name: "Add" }).click();

  await expect(title).toBeVisible();

  await expect
    .poll(() =>
      db.query.products.findFirst({
        where: { name: "Papertrail Receipts", organizationId: organization.id },
      }),
    )
    .toMatchObject({ archivedAt: null, description: "A photo is enough." });

  await page.goto(`${origin}/dashboard/products`);
  await add.click();
  await name.fill("papertrail receipts");

  await expect(sheet.getByText("You already have a product with this name.")).toBeVisible();

  await page.keyboard.press("Escape");
  await receipts.click();
  await page.getByRole("button", { name: "Remove product" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Products" })).toBeVisible();
  await expect(receipts).toBeHidden();

  await page.getByRole("button", { name: "Removed products" }).click();
  await page.getByRole("button", { name: "Put “Papertrail Receipts” back" }).click();

  await expect(receipts).toBeVisible();
});

test("adds a job from another posting's list, a line each, with the place typed as its row is pressed", async ({
  page,
  visitSite,
}) => {
  const { cookie, host } = await ownCompany();
  const origin = await visitSite({ cookie, host });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${origin}/dashboard/jobs/new`);

  await page.getByRole("textbox", { name: "Job title" }).fill("Bookkeeper");
  await page.getByRole("textbox", { name: "Where people apply" }).fill("papertrail.example/jobs");
  await page.getByText("Add a place").click();
  await page.keyboard.type("Porto, Portugal");

  await page
    .locator("section", { has: page.getByRole("heading", { name: "What they’ll do" }) })
    .getByRole("button", { name: "Add a line" })
    .click();

  await page.evaluate(() =>
    navigator.clipboard.writeText("- Close the books each month\n- Match payments to invoices"),
  );

  await page.keyboard.press("ControlOrMeta+V");
  await page.getByRole("button", { name: "Add job" }).click();
  await page.getByRole("link", { name: "Bookkeeper Porto, Portugal" }).click();

  await expect(
    page.getByRole("button", { exact: true, name: "Close the books each month" }),
  ).toBeVisible();

  await expect(
    page.getByRole("button", { exact: true, name: "Match payments to invoices" }),
  ).toBeVisible();
});

test("moves a lesson to the top of the page and hides another, with the keyboard alone, before any plan", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, organization, product } = await ownCompany();
  const organizationId = organization.id;
  await db.delete(tables.subscriptions).where(eq(tables.subscriptions.referenceId, organizationId));

  const titles = ["Ask for a deposit", "Say no kindly", "Close the month"];

  await Promise.all(
    titles.map((title, position) =>
      pageCourseFixture({ kind: "why", organizationId, position, productId: product.id, title }),
    ),
  );

  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/courses/arrange`);

  const rows = page.getByRole("list", { name: "Why it’s worth it" }).getByRole("listitem");

  await expect(rows).toHaveCount(titles.length);

  const grip = page.getByRole("button", { name: "Move “Close the month”" });

  await expect(grip).toHaveAttribute("aria-roledescription", "sortable");

  await grip.focus();
  await page.keyboard.press("Space");

  await expect(page.getByText("Close the month is over position 3")).toBeAttached();

  // A key sent within milliseconds of the pickup is dropped. One more at the top changes nothing.
  await expect(async () => {
    await page.keyboard.press("ArrowUp");

    await expect(page.getByText("Close the month is over position 1")).toBeAttached({
      timeout: 500,
    });
  }).toPass();

  await page.keyboard.press("Space");

  await expect(page.locator("[data-slot=toast-title]").first()).toHaveText("New order saved");
  await expect(rows.first()).toContainText("Close the month");

  await page.getByRole("button", { name: "Change “Say no kindly”" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Hide" }).focus();
  await page.keyboard.press("Enter");

  await expect(rows).toHaveCount(titles.length - 1);

  await expect
    .poll(() =>
      db.query.academyCourses.findMany({
        columns: { hiddenAt: true },
        orderBy: { position: "asc" },
        where: { course: { organizationId }, position: { isNotNull: true } },
        with: { course: { columns: { title: true } } },
      }),
    )
    .toMatchObject([
      { course: { title: "Close the month" }, hiddenAt: null },
      { course: { title: "Ask for a deposit" }, hiddenAt: null },
      { course: { title: "Say no kindly" }, hiddenAt: expect.any(Date) },
    ]);
});

test("never puts a late AI answer over what someone typed meanwhile", async ({
  baseURL,
  page,
  visitSite,
}) => {
  const { answer, cookie, host } = await ownCompany();
  const origin = await visitSite({ cookie, host });

  await page.goto(
    `${origin}/dashboard/courses/${answer.course.id}/${answer.lessons[0]?.lesson.id}`,
  );

  await page.getByRole("button", { name: "Change this line" }).first().click();
  const line = page.locator("[contenteditable]");
  const request = page.getByRole("textbox", { name: "Say what to change" });

  const letGo = await holdActions(page, (route) =>
    answerWith({ baseURL: baseURL ?? "", route, text: "The old suggestion" }),
  );

  await request.fill("Make it shorter");
  await request.press("Enter");
  await line.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("My better version");
  letGo();

  await expect(page.getByRole("button", { name: "Rewrite this line" })).toBeEnabled();
  await expect(line).toHaveText("My better version");
  await expect(request).toHaveValue("Make it shorter");

  await request.press("Enter");

  await expect(line).toHaveText("The old suggestion");
});

test.describe("in São Paulo at 23:00, when it's tomorrow in UTC", () => {
  test.use({ timezoneId: "America/Sao_Paulo" });

  test("dates what happened on the reader's own day, and says when it's undone", async ({
    page,
    visitSite,
  }) => {
    const { answer, cookie, host, organization, owner } = await ownCompany();
    const organizationId = organization.id;
    const lessonId = answer.lessons[0]?.lesson.id ?? "";
    const at = new Date("2026-05-15T02:00:00Z");
    const courseId = answer.course.id;

    await Promise.all([
      db.update(tables.courses).set({ title: "After" }).where(eq(tables.courses.id, courseId)),
      db.insert(tables.contentFixes).values(
        [
          {
            after: "After",
            before: "Before",
            id: courseId,
            model: "Course",
            unit: "course" as const,
          },
          {
            after: "New lesson name",
            before: "Old lesson name",
            id: lessonId,
            model: "Lesson",
            unit: "lesson" as const,
          },
        ].map(({ after, before, id, model, unit }) => ({
          batchId: randomUUID(),
          changes: [
            { fields: [{ after, before, field: "title" }], id, model, op: "set", roots: {} },
          ],
          createdAt: at,
          decidedAt: at,
          effects: [],
          media: [],
          organizationId,
          proposerClientId: "dashboard",
          proposerId: owner.id,
          reason: "",
          status: "applied" as const,
          unit,
          unitId: id,
        })),
      ),
      db
        .insert(tables.brandPeople)
        .values({ consentedAt: at, createdAt: at, organizationId, userId: owner.id }),
    ]);

    const origin = await visitSite({ cookie, host });
    await page.goto(`${origin}/dashboard`);

    await page.goto(`${origin}/dashboard/courses/${courseId}/${lessonId}`);

    await expect(page.getByText("May 14")).toBeVisible();

    await page.goto(`${origin}/dashboard/people/${owner.id}`);

    await expect(page.getByText("May 14, 2026")).toBeVisible();

    await page.goto(`${origin}/dashboard/changes`);

    await expect(page.getByText("May 14")).toHaveCount(2);
    await expect(page.getByText("May 15")).toHaveCount(0);

    const course = page.getByRole("link", { name: /After/u });

    await expect(course).toBeVisible();

    await page
      .locator("[data-slot=list-row-with-action]")
      .filter({ has: course })
      .getByRole("button", { name: "Undo" })
      .click();

    await expect(page.locator("[data-slot=toast-title]")).toHaveText("Undone");
  });
});

test("writes a question into a lesson, keeps it through a refresh and a colleague's edit, and undoes it", async ({
  page,
  visitSite,
}) => {
  const { answer, cookie, host } = await ownCompany();
  const lessonId = answer.lessons[0]?.lesson.id ?? "";
  const origin = await visitSite({ cookie, host });
  const current = { lessonId, retiredAt: { isNull: true } } satisfies Filter<"steps">;
  const before = await db.query.steps.findMany({ orderBy: { position: "asc" }, where: current });

  await page.goto(`${origin}/dashboard/courses/${answer.course.id}/${lessonId}`);

  const cards = page.getByRole("article");
  const publish = page.getByRole("button", { name: "Publish" });
  const add = page.getByRole("button", { exact: true, name: "Add a screen" });

  await add.click();
  await page.getByRole("button", { name: "Ask a question" }).click();
  await page.keyboard.type("Who pays first?");

  // Half a question never goes live.
  await publish.click();

  await expect(page.getByText("Fill this in.")).toBeVisible();

  const card = cards.last();

  for (const [name, text] of [
    ["Answer", "The one with a day"],
    ["Why it’s right", "It’s on a calendar."],
    ["Answer", "The one without"],
    ["Why it’s wrong", "It waits."],
    ["Answer", "The biggest"],
    ["Why it’s wrong", "Size says nothing."],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- Someone fills one line after the other.
    await card.getByRole("button", { exact: true, name }).first().click();
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await page.keyboard.type(text);
  }

  await card.getByRole("radio").nth(1).click();
  await card.getByRole("button", { name: "Change the screen" }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await page.reload();

  await expect(cards).toHaveCount(before.length + 1);
  await expect(page.getByText("Who pays first?").first()).toBeVisible();

  const explanation = before.find((step) => step.kind === "explanation");

  await db
    .update(tables.steps)
    .set({ content: { text: "A colleague’s newer words." } })
    .where(eq(tables.steps.id, explanation?.id ?? ""));

  await publish.click();

  await expect(page.locator("[data-slot=toast-title]")).toHaveText("The lesson is updated");
  await expect(page.getByRole("article", { name: "A colleague’s newer words." })).toBeVisible();

  const after = await db.query.steps.findMany({ orderBy: { position: "asc" }, where: current });

  expect(after).toHaveLength(before.length + 1);

  expect(after.at(-2)?.content).toMatchObject({
    options: [{ isCorrect: false }, { isCorrect: true }, { isCorrect: false }],
    question: "Who pays first?",
  });

  await page.locator("[data-slot=toast]").getByRole("button", { name: "Undo" }).click();

  await expect(cards).toHaveCount(before.length);
});

test("tries the lesson without being a learner, and comes back to the edits left open", async ({
  page,
  visitSite,
}) => {
  const { answer, cookie, host } = await ownCompany();
  const lessonId = answer.lessons[0]?.lesson.id ?? "";
  const origin = await visitSite({ cookie, host });
  const editor = `${origin}/dashboard/courses/${answer.course.id}/${lessonId}`;
  await page.goto(editor);

  await page.getByRole("button", { name: "Change this line" }).first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Words nobody published");
  await page.getByRole("link", { name: "Try it" }).click();

  await expect(page.getByRole("alertdialog", { name: "Your edits aren’t live yet" })).toBeVisible();

  await page.getByRole("link", { name: "Try it anyway" }).click();
  const lesson = page.getByRole("main", { name: "Lesson content" });

  await expect(lesson).toBeVisible();
  await expect(lesson).not.toContainText("Words nobody published");

  const forward = page.getByRole("button", { name: /^(?:See answer|Continue|Next step)/u });
  const wrong = lesson.getByRole("radio", { name: "The electron's size" });

  await lesson.getByRole("radio").first().click();

  await expect(async () => {
    await forward.click();

    await expect(wrong).toBeVisible({ timeout: 500 });
  }).toPass();

  await wrong.click();
  await page.getByRole("button", { name: "Check" }).click();

  await expect(page.getByText("Not quite")).toBeVisible();
  await expect(page.getByText("Saved", { exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Leave" }).click();

  await expect(page).toHaveURL(editor);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByText("Words nobody published").first()).toBeVisible();
});

test("a saved change shows on the page someone goes back to, which was ready before it", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, organization } = await ownCompany();
  const { id: organizationId } = organization;

  await db
    .update(tables.brandSites)
    .set({ languages: ["en", "es"] })
    .where(eq(tables.brandSites.organizationId, organizationId));

  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/settings`);
  const languages = page.locator('a[href="/dashboard/settings/languages"]:visible');

  await expect(languages).toContainText("2");

  await languages.click();
  await page.getByRole("switch", { name: "Spanish" }).click();

  await expect
    .poll(() => db.query.brandSites.findFirst({ where: { organizationId } }))
    .toMatchObject({ languages: ["en"] });

  await page.getByRole("link", { name: "Back to Settings" }).click();

  await expect(languages).toContainText("1");
});
