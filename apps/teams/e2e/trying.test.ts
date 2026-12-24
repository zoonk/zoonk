import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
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
  await page.getByRole("link", { name: "Give it to my team" }).click();

  await expect(page.getByRole("link", { name: "Continue" })).toBeVisible();

  await signInNewPerson({ baseURL, context, name: "Paula Nunes" });
  await page.reload();

  const company = `Ipe ${uniqueTag()}`;
  await page.getByRole("button", { name: "We don’t have one" }).click();
  const asked = page.getByRole("dialog", { name: "Company name" });
  await asked.getByRole("textbox").fill(company);
  await asked.getByRole("button", { name: "Save" }).click();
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
  await page.getByRole("button", { name: "Let all 2 in" }).click();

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
