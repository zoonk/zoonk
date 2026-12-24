import { randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
import { organizationFixture } from "../../../packages/testing/src/fixtures/orgs";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

const PHONE = { height: 844, width: 390 };
const OURS = "teams-zoonk";

test.use({ viewport: PHONE });

/** Our own company, whose day pays for what a visitor tries. Its courses come from a daily run of the API's. */
async function keepOurCompany(): Promise<string> {
  const { id } = await prisma.organization.upsert({
    create: { kind: "teams", name: "Zoonk", slug: OURS },
    update: {},
    where: { slug: OURS },
  });

  await prisma.teamsCompany.createMany({
    data: [
      { address: OURS, country: "US", languages: ["en"], organizationId: id, timeZone: "UTC" },
    ],
    skipDuplicates: true,
  });

  return id;
}

async function countSpent(organizationId: string) {
  const [calls, days] = await Promise.all([
    prisma.aiCall.count(),
    prisma.brandGuestSpendDay.findMany({ where: { organizationId } }),
  ]);

  return { calls, micros: days.reduce((sum, { spentMicros }) => sum + spentMicros, 0) };
}

async function typeInBox(page: Page, words: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Our team needs" }).first().fill(words);
  await page.getByRole("button", { name: "See it" }).first().click();
}

async function joinBy({
  baseURL,
  context,
  link,
  name,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  link: string;
  name: string;
}): Promise<void> {
  await signInNewPerson({ baseURL, context, name });
  const page = await context.newPage();
  await page.goto(new URL(link).pathname);
  await page.getByRole("button", { name: "Ask to join" }).click();

  await expect(page).toHaveURL(/\/waiting/u);
}

test("a bot that opens every address and presses nothing spends nothing", async ({ request }) => {
  const before = await countSpent(await keepOurCompany());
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

  const answers = await Promise.all(paths.map((path) => request.get(path)));

  expect(paths.length).toBeGreaterThan(20);
  expect(answers.filter((answer) => answer.status() >= 500)).toStrictEqual([]);
  await expect(countSpent(await keepOurCompany())).resolves.toStrictEqual(before);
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
  await keepOurCompany();
  await typeInBox(page, "to calm angry customers");

  await expect(page.getByRole("heading", { level: 1, name: "Calm angry customers" })).toBeVisible();

  await page.getByRole("button", { name: "Answer Diane" }).click();

  await expect(page.getByRole("log")).toContainText("a sofa with a ripped corner");

  await page.goBack();
  // Signing in happens at our other app, with nothing to press on the way there, and brings them back.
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
  await page.getByRole("button", { name: "We don’t have one" }).click();
  const dialog = page.getByRole("dialog", { name: "Company name" });
  await dialog.getByRole("textbox").fill(company);
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // What they tried is there, and the price comes before anything is sent.
  await expect(
    page.getByRole("heading", { level: 1, name: "The sofa arrived torn" }),
  ).toBeVisible();

  await page.getByRole("textbox", { name: "How many are you, with you?" }).fill("3");

  await expect(page.getByText("3 people, with you: $15 a month")).toBeVisible();

  await page.getByRole("button", { name: "Bring your team in" }).click();
  const price = page.getByRole("dialog", { name: "Bring your team in" });

  await expect(price.getByText("$15 a month")).toBeVisible();
  await expect(price.getByRole("switch", { name: "Practice chats" })).toBeChecked();
  await expect(price.getByRole("button", { name: "Add a card" })).toBeVisible();

  await startPaying(company);
  await page.reload();
  await page.getByRole("button", { name: "Make the link" }).click();
  const message = await page.getByText(/\/j\//u).innerText();
  const link = /https?:\/\/\S+/u.exec(message)?.[0] ?? "";

  const phones = await Promise.all([
    browser.newContext({ viewport: PHONE }),
    browser.newContext({ viewport: PHONE }),
  ]);

  await joinBy({ baseURL, context: phones[0], link, name: "Beto Lima" });
  await joinBy({ baseURL, context: phones[1], link, name: "Lia Torres" });

  const address = new URL(page.url()).pathname.split("/")[2] ?? "";
  await page.goto(`/c/${address}/people/waiting`);
  await page.getByRole("button", { name: "Let both in" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  const { organizationId } = await prisma.teamsCompany.findUniqueOrThrow({ where: { address } });

  const given = await prisma.teamsWork.findMany({
    include: { person: { select: { name: true } } },
    where: { organizationId },
  });

  // Whoever sent it counts the others, never themselves.
  expect(given.map(({ person }) => person.name).toSorted()).toStrictEqual([
    "Beto Lima",
    "Lia Torres",
  ]);
});

/** Two teams, whoever runs it and one person in each, where two accounts already work. */
async function openTwoTeams(people: { email: string; name: string; role: "owns" | "writes" }[]) {
  const address = `finch-${uniqueTag()}`;
  const joined = new Date("2026-03-02");

  const { id: organizationId } = await organizationFixture({
    kind: "teams",
    name: address,
    slug: address,
  });

  await prisma.teamsCompany.create({
    data: { address, country: "US", languages: ["en"], organizationId, timeZone: "UTC" },
  });

  const [users, groups] = await Promise.all([
    prisma.user.findMany({ where: { email: { in: people.map(({ email }) => email) } } }),
    prisma.teamsGroup.createManyAndReturn({
      data: ["Shop", "Warehouse"].map((name) => ({ name, organizationId })),
    }),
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

  await prisma.teamsPerson.createMany({
    data: seats.map((seat) => ({ ...seat, approvedAt: joined, firstDay: joined, organizationId })),
  });

  await prisma.teamsStay.createMany({
    data: seats.map(({ id: personId }) => ({ fromDay: joined, organizationId, personId })),
  });

  await prisma.teamsGroupPerson.createMany({
    data: seats
      .slice(people.length)
      .map(({ id: personId }, index) => ({
        groupId: groups[index]?.id ?? "",
        joinedOn: joined,
        organizationId,
        personId,
      })),
  });

  return { address, organizationId };
}

test("a company with two teams chooses who gets what was tried, and a writer finds it there", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await keepOurCompany();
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

  // Taking it gives nobody anything.
  await expect(prisma.teamsAssignment.count({ where: { organizationId } })).resolves.toBe(0);

  // The page for a group chat leads there too, from an old tab or an address somebody kept.
  const situationId = new URL(page.url()).pathname.split("/").at(-1);
  await page.goto(`/c/${address}/send?situation=${situationId}`);

  await expect(page).toHaveURL(new RegExp(`/practice/situation/${situationId}`, "u"));

  const writer = await writing.newPage();
  await writer.goto(tried);
  await writer.getByRole("button", { name: "Take it" }).click();

  await expect(writer).toHaveURL(new RegExp(`/practice/situation/${situationId}`, "u"));

  await expect(
    writer.getByRole("heading", { level: 1, name: "The sofa arrived torn" }),
  ).toBeVisible();

  await expect(writer.getByRole("button", { name: "Give it" })).toBeHidden();
});
