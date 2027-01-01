import { randomUUID } from "node:crypto";
import { type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { db, eq, foundRow, tables } from "../../../packages/db/src/index";
import {
  aiOrganizationFixture,
  organizationFixture,
} from "../../../packages/testing/src/fixtures/orgs";
import { playableLessonFixture } from "../../../packages/testing/src/fixtures/playable-lessons";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

const PHONE = { height: 844, width: 390 };
const OURS = "teams-zoonk";

test.use({ viewport: PHONE });

async function findOurCompany(): Promise<string> {
  const { id } = foundRow(await db.query.organizations.findFirst({ where: { slug: OURS } }));
  return id;
}

/** Sooner than the five seconds our server waits to take from a day before it goes on without. */
const ANSWERS_WITHIN = 4000;

/**
 * Opens an address while nobody can take from what our company may spend today, so one that tries to doesn't
 * answer in time. The tests beside this one spend from the same day, so a count before and after would be
 * theirs too.
 */
async function openSpendingNothing(request: APIRequestContext, path: string): Promise<number> {
  const organizationId = await findOurCompany();

  return db.transaction(async (tx) => {
    await tx
      .insert(tables.brandGuestSpendDays)
      .values({ day: toUTCMidnight(new Date()), organizationId, spentMicros: 0 })
      .onConflictDoUpdate({
        set: { organizationId },
        target: [tables.brandGuestSpendDays.organizationId, tables.brandGuestSpendDays.day],
      });

    const answer = await request.get(path, { timeout: ANSWERS_WITHIN });
    return answer.status();
  });
}

/** Who this browser is to us, never the newest guest: the tests beside this one make guests too. */
async function findVisitor(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const token = cookies.find(({ name }) => name === "zoonk-visitor")?.value ?? "";
  const { userId } = foundRow(await db.query.sessions.findFirst({ where: { token } }));
  return userId;
}

async function typeInBox(page: Page, words: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Our team needs" }).first().fill(words);
  await page.getByRole("button", { name: "See it" }).first().click();
}

/** They work at one company, which is the last they used, and wait for a yes from another. */
async function workElsewhere(page: Page, person: { email: string; name: string }): Promise<void> {
  const [works, waits] = await Promise.all([
    openTwoTeams([{ ...person, role: "learns" }]),
    openTwoTeams([]),
  ]);

  const user = foundRow(await db.query.users.findFirst({ where: { email: person.email } }));

  await db
    .insert(tables.teamsPeople)
    .values({ ...person, organizationId: waits.organizationId, userId: user.id });

  await page.goto(`/c/${works.address}`);

  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
}

async function joinBy({
  baseURL,
  context,
  isElsewhere = false,
  link,
  name,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  isElsewhere?: boolean;
  link: string;
  name: string;
}): Promise<Page> {
  const email = await signInNewPerson({ baseURL, context, name });
  const page = await context.newPage();

  if (isElsewhere) {
    await workElsewhere(page, { email, name });
  }

  await page.goto(new URL(link).pathname);
  await page.getByRole("button", { name: "Ask to join" }).click();

  await expect(page).toHaveURL(/\/waiting/u);

  return page;
}

/** Paula runs a company with two teams. */
async function openTheirs({
  baseURL,
  context,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
}) {
  const email = await signInNewPerson({ baseURL, context, name: "Paula Nunes" });
  return openTwoTeams([{ email, name: "Paula Nunes", role: "owns" }]);
}

async function openTheirCourses({
  page,
  ...paula
}: Parameters<typeof openTheirs>[0] & { page: Page }) {
  const theirs = await openTheirs(paula);
  await page.goto(`/c/${theirs.address}/courses`);
  return theirs;
}

test("a bot that opens every address and presses nothing spends nothing", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  const map = await sitemap.text();

  const listed = [...map.matchAll(/<loc>(?<url>[^<]+)<\/loc>/gu)].map(
    (match) => new URL(match.groups?.url ?? "").pathname,
  );

  const paths = [
    ...listed.filter((path) => !/^\/(?:de|es|fr|it|ja|ko|pl|pt|tr)(?:\/|$)/u.test(path)),
    "/start",
    "/start?need=calm%20angry%20customers",
    "/start?need=fold%20napkins%20well",
    "/start/see?need=fold%20napkins%20well",
    "/start/together/sofa-arrived-torn",
  ];

  expect(paths.length).toBeGreaterThan(20);

  /* oxlint-disable no-await-in-loop -- One at a time, so each answers as fast as it does for one visitor. */
  for (const path of paths) {
    expect(await openSpendingNothing(request, path), path).toBeLessThan(500);
  }
  /* oxlint-enable no-await-in-loop */
});

test("words nobody wrote on our side still open the course on a law, with no model to read them", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "BR" });
  await page.goto("/pt");
  await page.locator(`input[name="need"]`).first().fill("higiene na padaria");
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { level: 1, name: "Manipulação de alimentos" }),
  ).toBeVisible();
});

test("a visitor with a sentence nobody can read by its words still sees a course", async ({
  page,
}) => {
  await typeInBox(page, "to fold napkins well");

  await expect(page.getByRole("heading", { level: 1, name: "Fold napkins well" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Give it to my team" })).toBeVisible();
});

test("an owner answers a customer first, then has it in their group chat and sees who's done", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await typeInBox(page, "to calm angry customers");

  await expect(page.getByRole("heading", { level: 1, name: "Calm angry customers" })).toBeVisible();

  await page.getByRole("button", { name: "Answer Diane" }).click();

  await expect(page.getByRole("log")).toContainText("a sofa with a ripped corner");

  await page.goBack();
  const asked = page.waitForRequest((request) => new URL(request.url()).pathname === "/auth/login");
  await page.getByRole("link", { name: "Give it to my team" }).click();
  const login = await asked;
  const callback = new URL(login.url()).searchParams.get("redirectTo") ?? "";
  const back = new URL(callback).searchParams.get("next") ?? "";

  expect(back).toMatch(/^\/new\?need=to\W+calm\W+angry\W+customers$/u);

  await signInNewPerson({ baseURL, context, name: "Paula Nunes" });

  // The login isn't served here, so the browser may still be landing on its own error page.
  await expect(async () => page.goto(back)).toPass();

  const company = `Ipe ${uniqueTag()}`;
  await page.getByRole("textbox", { name: "What’s your company called?" }).fill(company);
  await page.getByRole("button", { name: "Continue" }).click();

  // Who gets it is open already, for somebody who came to give it.
  const give = page.getByRole("dialog", { name: "The sofa arrived torn" });
  await give.getByRole("textbox", { name: "Name" }).fill("Beto Lima");
  await give.getByRole("textbox", { name: "Work email" }).fill("beto@ipe.example");

  await expect(give.getByText("2 people, counting you: $10 a month")).toBeVisible();

  await give.getByRole("button", { name: "Get a link for your group chat" }).click();
  const price = page.getByRole("dialog", { name: "Bring your team in" });

  await expect(price.getByText("$10 a month")).toBeVisible();
  await expect(price.getByRole("switch", { name: "Practice by chat" })).toBeChecked();
  await expect(price.getByRole("button", { name: "Add a card" })).toBeVisible();

  await startPaying(company);
  await page.reload();
  await page.getByRole("button", { name: "Give it" }).click();
  await give.getByRole("button", { name: "Get a link for your group chat" }).click();

  await expect(give.getByText("$5 for each person, each month")).toBeVisible();

  const message = await give.getByText(/\/j\//u).innerText();
  const link = /https?:\/\/\S+/u.exec(message)?.[0] ?? "";

  const phones = await Promise.all([
    browser.newContext({ viewport: PHONE }),
    browser.newContext({ viewport: PHONE }),
  ]);

  const here = new URL(page.url()).pathname.split("/")[2] ?? "";
  await page.goto(`/c/${here}/people?link=1`);

  await expect(page.getByText("Whoever opens your link shows up here")).toBeVisible();

  const beto = await joinBy({
    baseURL,
    context: phones[0],
    isElsewhere: true,
    link,
    name: "Beto Lima",
  });

  await expect(
    beto.getByRole("heading", { name: `Waiting for a yes from ${company}` }),
  ).toBeVisible();

  await joinBy({ baseURL, context: phones[1], link, name: "Lia Torres" });

  // Neither page is loaded again: whoever asks shows up, and whoever is let in gets in.
  await page.getByRole("button", { name: "Let both in" }).click();

  await expect(page.getByText("Beto and Lia are in")).toBeVisible();
  await expect(beto.getByRole("heading", { name: "The sofa arrived torn" })).toBeVisible();

  const address = new URL(page.url()).pathname.split("/")[2] ?? "";

  // Not the one Beto used last, nor another one that still has to say yes.
  await expect(beto).toHaveURL(new RegExp(`/c/${address}$`, "u"));

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  const given = await db.query.teamsWorks.findMany({
    where: { organizationId },
    with: { person: { columns: { name: true } } },
  });

  expect(given.map(({ person }) => person.name).toSorted()).toStrictEqual([
    "Beto Lima",
    "Lia Torres",
  ]);
});

test("a visitor past the day's chats is told so, and has the same one with a colleague's phone", async ({
  context,
  page,
}) => {
  await typeInBox(page, "to calm angry customers");
  await page.getByRole("button", { name: "Answer Diane" }).click();

  await expect(page.getByRole("log")).toBeVisible();

  const id = await findVisitor(context);

  // One nobody answered is opened again and counts once, so it goes before the day's other four.
  await db.delete(tables.practiceRuns).where(eq(tables.practiceRuns.userId, id));

  await db
    .insert(tables.verifications)
    .values(
      Array.from({ length: 4 }, () => ({
        expiresAt: new Date(Date.now() + MS_PER_DAY),
        identifier: `teams-visits:${id}`,
        value: randomUUID(),
      })),
    );

  await page.goto("/start?need=to%20calm%20angry%20customers");
  await page.getByRole("button", { name: "Answer Diane" }).click();

  await expect(page.getByText("No more chats today. More tomorrow.")).toBeVisible();

  await page.getByRole("link", { name: "With a colleague" }).click();
  await page.getByRole("button", { name: "Yourself" }).click();

  await expect(page.getByRole("heading", { name: "Your colleague scans this" })).toBeVisible();
});

async function openTwoTeams(
  people: { email: string; name: string; role: "learns" | "owns" | "writes" }[],
) {
  const address = `finch-${uniqueTag()}`;
  const joined = new Date("2026-03-02");

  const { id: organizationId } = await organizationFixture({
    kind: "teams",
    name: address,
    slug: address,
  });

  await db
    .insert(tables.teamsCompanies)
    .values({ address, country: "US", languages: ["en"], organizationId, timeZone: "UTC" });

  const [users, groups] = await Promise.all([
    db.query.users.findMany({ where: { email: { in: people.map(({ email }) => email) } } }),
    db
      .insert(tables.teamsGroups)
      .values(["Shop", "Warehouse"].map((name) => ({ name, organizationId })))
      .returning(),
    startPaying(address),
  ]);

  const seats = [
    ...people,
    { email: "beto@finch.example", name: "Beto Lima", role: "learns" as const },
    { email: "lia@finch.example", name: "Lia Torres", role: "learns" as const },
  ].map((person) => ({
    ...person,
    id: randomUUID(),
    userId: users.find(({ email }) => email === person.email)?.id,
  }));

  if (seats.length > 0) {
    await db
      .insert(tables.teamsPeople)
      .values(
        seats.map((seat) => ({ ...seat, approvedAt: joined, firstDay: joined, organizationId })),
      );
  }

  if (seats.length > 0) {
    await db
      .insert(tables.teamsStays)
      .values(seats.map(({ id: personId }) => ({ fromDay: joined, organizationId, personId })));
  }

  await db
    .insert(tables.teamsGroupPeople)
    .values(
      seats
        .slice(people.length)
        .map(({ id: personId }, index) => ({
          groupId: groups[index]?.id ?? "",
          joinedOn: joined,
          organizationId,
          personId,
        })),
    );

  return { address, organizationId };
}

test("a company with two teams chooses who gets what was tried, and a writer finds it there", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const writing = await browser.newContext({ viewport: PHONE });

  const [ownerEmail, writerEmail] = await Promise.all([
    signInNewPerson({ baseURL, context, name: "Paula Nunes" }),
    signInNewPerson({ baseURL, context: writing, name: "Aisha Bello" }),
  ]);

  const { address, organizationId } = await openTwoTeams([
    { email: ownerEmail, name: "Paula Nunes", role: "owns" },
    { email: writerEmail, name: "Aisha Bello", role: "writes" },
  ]);

  const tried = "/start?need=calm%20angry%20customers";
  await page.goto(tried);
  await page.getByRole("button", { name: "Take it" }).click();

  await expect(page).toHaveURL(new RegExp(`/c/${address}/practice/situation/`, "u"));
  await expect(page.getByRole("button", { name: "Give it" })).toBeVisible();

  await expect(
    db.$count(tables.teamsAssignments, eq(tables.teamsAssignments.organizationId, organizationId)),
  ).resolves.toBe(0);

  // An address from before leads there too, with who gets it open.
  const situationId = new URL(page.url()).pathname.split("/").at(-1);
  await page.goto(`/c/${address}/send?situation=${situationId}`);

  await expect(page).toHaveURL(new RegExp(`/practice/situation/${situationId}`, "u"));
  await expect(page.getByRole("dialog", { name: "The sofa arrived torn" })).toBeVisible();

  const writer = await writing.newPage();
  await writer.goto(tried);
  await writer.getByRole("button", { name: "Take it" }).click();

  await expect(writer).toHaveURL(new RegExp(`/practice/situation/${situationId}`, "u"));

  await expect(writer.getByRole("heading", { level: 1, name: "Diane" })).toBeVisible();

  await expect(writer.getByRole("button", { name: "Give it" })).toBeHidden();
});

test("a subject nobody wrote is named first, and says what writing it costs", async ({
  baseURL,
  context,
  page,
}) => {
  const { address } = await openTheirCourses({ baseURL, context, page });
  const yours = page.getByRole("link", { name: "Yours" });

  // Before its first course, a company's own page of courses is what Zoonk has.
  await expect(page.getByRole("link", { name: "From Zoonk" })).toBeVisible();
  await expect(yours).toHaveCount(0);

  await page.getByRole("button", { name: "Excel for everyday work" }).click();

  await expect(page).toHaveURL(new RegExp(`/c/${address}/courses/[0-9a-f-]{36}$`, "u"));

  await expect(
    page.getByRole("heading", { level: 1, name: "Excel for everyday work" }),
  ).toBeVisible();

  await expect(page.getByText("Planning the lessons…")).toBeAttached();

  // It waits on the shelf as a draft, and an address from before leads there.
  await page.goto(`/c/${address}/courses/new`);

  await expect(page.getByRole("link", { name: "Excel for everyday work" })).toBeVisible();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(yours).toBeVisible();

  await page.getByRole("link", { name: "Excel for everyday work" }).click();

  await expect(page).toHaveURL(/\/courses\/[0-9a-f-]{36}$/u);

  const draft = page.url();
  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Take it off the list" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take it off the list" }).click();

  await expect(page).toHaveURL(new RegExp(`/c/${address}/courses$`, "u"));

  // Off the list with nobody in it, its own address leads back to the courses.
  await page.goto(draft);

  await expect(page).toHaveURL(new RegExp(`/c/${address}/courses$`, "u"));
  await expect(yours).toHaveCount(0);
});

test("somebody with their own words writes a course by hand, and gives it", async ({
  baseURL,
  context,
  page,
}) => {
  await openTheirCourses({ baseURL, context, page });
  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Write one yourself" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Close the shop");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { exact: true, name: "Add" }).click();
  await page.getByRole("button", { name: "A lesson" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Lock up");
  await page.getByRole("dialog").getByRole("button", { exact: true, name: "Add" }).click();
  await page.getByRole("button", { name: "Explain something" }).click();
  await page.getByRole("button", { name: "Say it in a few short sentences" }).click();
  await page.keyboard.type("Lock the back door first. Then the front one.");
  await page.getByRole("button", { name: "Add a screen" }).click();
  await page.getByRole("button", { name: "Ask a question" }).click();
  const question = page.getByRole("article").nth(1);

  const write = async (button: string, words: string) => {
    await question.getByRole("button", { exact: true, name: button }).first().click();
    await page.keyboard.type(words);
  };

  await question.getByRole("textbox", { name: "Question" }).fill("Which door do you lock first?");
  await write("Answer", "The back one");
  await write("Why it’s right", "Nobody sees it from the street.");
  await write("Answer", "The front one");
  await write("Why it’s wrong", "Then nobody looks at the back one.");
  await write("Answer", "Neither");
  await write("Why it’s wrong", "A shop is never left open.");
  await page.getByRole("button", { name: "Publish" }).click();

  await expect(page.getByText("The lesson is updated")).toBeVisible();

  await page.getByRole("link", { name: "Back to Close the shop" }).click();

  // Somebody who reads it as people get it and sees a mistake changes it there, on the screen it's on.
  await page.getByRole("link", { name: "Lock up" }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("radio", { name: "The back one" })).toBeVisible();

  await page.getByRole("link", { name: "Edit" }).click();

  await expect(page).toHaveURL(/\/draft\/[0-9a-f-]{36}\?screen=[0-9a-f-]{36}$/u);

  // At the top, with the screen before it scrolled away.
  await expect
    .poll(() => question.evaluate((screen) => screen.getBoundingClientRect().top))
    .toBeLessThan(PHONE.height / 4);

  await page.getByRole("link", { name: "Back to Close the shop" }).click();
  await page.getByRole("button", { name: "It’s ready" }).click();

  const give = page.getByRole("dialog", { name: "Close the shop" });
  await give.getByRole("searchbox", { name: "Or somebody by name" }).fill("Beto");
  await give.getByRole("button", { name: "Beto Lima" }).click();

  await expect(give.getByRole("button", { name: "Give to 1 person" })).toBeVisible();
});

test("a visitor's lesson goes on where they were, and closing it comes back to its course", async ({
  page,
}) => {
  const { id: organizationId } = await aiOrganizationFixture();
  const title = `What takes two ${uniqueTag()}`;

  const { lesson } = await playableLessonFixture({
    lesson: { language: "en", organizationId, title, visibility: "public" },
    steps: [
      {
        content: { text: "Two people lift what one can’t.", title: "Before" },
        kind: "explanation",
      },
      { content: { text: "Bend your knees first.", title: "The lift" }, kind: "explanation" },
      { content: { text: "Put it down the same way.", title: "After" }, kind: "explanation" },
    ],
  });

  await page.goto(`/start/lesson/${lesson.id}?need=calm%20angry%20customers`);

  await expect(page.getByText("Two people lift what one can’t.")).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Bend your knees first.")).toBeVisible();

  await page.reload();

  await expect(page.getByText("Bend your knees first.")).toBeVisible();

  await page.getByRole("link", { name: "Leave" }).click();

  await expect(page).toHaveURL(/\/start\?need=calm%20angry%20customers$/u);
  await expect(page.getByRole("button", { name: /^Answer /u })).toBeVisible();
});
