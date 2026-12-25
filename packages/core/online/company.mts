// Made-up things written straight into the test version's database, as the browser tests do.
import { randomUUID } from "node:crypto";
import { PHONE, type Person, type World, hide, note, openPerson } from "./base.mts";
import { database } from "./sign-in.mts";

export const tag = () => `o${randomUUID().slice(0, 7)}`;
export const HEAVY = { question: "A 70-pound sofa has to go to the van, ten steps away. What do you do?", reason: "Weight decides, not distance.", right: "Ask for a second person", title: "What takes two", wrong: "Take it alone, it’s only to the van" };
export const TURNING = { question: "You’re holding a box and have to turn to the shelf. What moves first?", reason: "Your back stays straight the whole way.", right: "Feet first, then your body", title: "Turn with your feet", wrong: "Turn from the waist, it’s quicker" };

/** The company's card went through, for the rows that aren't about paying. */
export async function payFor(organizationId: string) {
  const { db, make } = await database();
  const day = 86_400_000;
  await make("subscriptions", { periodEnd: new Date(Date.now() + 20 * day), periodStart: new Date(Date.now() - 10 * day), plan: "teams", provider: "stripe", referenceId: organizationId, status: "active", stripeSubscriptionId: `sub_${randomUUID()}` });
  // The month its AI is written on, as the plan's first day opens it.
  process.env.BRAND_AI_PRICE ??= "2";
  const { openPeriod } = await import("../src/brands/billing/_utils/period");
  await db.transaction((tx) => openPeriod(tx, { now: new Date(), organizationId, personCents: 500 }));
}

/** What this company's AI cost: us, by the calls' own records, and it, by its ledger. */
export async function readLedger(organizationId: string) {
  const { db } = await database();
  const [calls, charges, holds, period] = await Promise.all([
    db.query.aiCalls.findMany({ orderBy: { createdAt: "asc" }, where: { payerOrganizationId: organizationId } }),
    db.query.brandCharges.findMany({ orderBy: { createdAt: "asc" }, where: { organizationId } }),
    db.query.brandHolds.findMany({ where: { organizationId } }),
    db.query.brandPeriods.findFirst({ orderBy: { startsAt: "desc" }, where: { organizationId } }),
  ]);
  const cost = calls.reduce((sum, call) => sum + (call.costUsd ?? 0), 0);
  const charged = charges.filter(({ kind }) => kind !== "people").reduce((sum, one) => sum + Number(one.amountMicros) / 1e6, 0);
  note("CALLS", calls.map(({ audioSeconds, characters, costUsd, failed, gatewayCostUsd, images, inputTokens, latencyMs, model, outputTokens, serviceTier, task }) => ({ audioSeconds, characters, costUsd, failed, gatewayCostUsd, images, inputTokens, latencyMs, model, outputTokens, serviceTier, task })));
  note("CHARGES", charges.map(({ amountMicros, kind, lessonId, occurredAt, work }) => ({ amountMicros: Number(amountMicros), kind, lessonId, occurredAt, work })));
  note("HOLDS", holds, "PERIOD", period);
  return { calls, charged, charges, cost, holds, period, words: `${calls.length} calls cost $${cost.toFixed(4)}, ${calls.filter(({ costUsd }) => costUsd === null).length} with no cost, ${calls.filter(({ failed }) => failed).length} failed; the company's ledger says $${charged.toFixed(4)} in ${charges.length} lines` };
}

export async function writeCourse(organizationId: string, title = "Safe lifting"): Promise<string> {
  const { make } = await database();
  const { playableLessonFixture } = await import("../../testing/src/fixtures/playable-lessons");
  const { courseOf } = await import("../src/teams/_test-utils/course-of");
  const lessons = await Promise.all([HEAVY, TURNING].map(({ question, reason, right, title: name, wrong }) => playableLessonFixture({
    lesson: { language: "en", organizationId, title: name, visibility: "private" },
    steps: [
      { content: { text: "Two people lift what one can’t.", title: name }, kind: "explanation" },
      { content: { basis: null, options: [{ id: "right", isCorrect: true, reason, text: right }, { id: "wrong", isCorrect: false, reason: "That’s how most backs go.", text: wrong }], question }, kind: "check" },
      { content: { text: "Nobody is in that much of a hurry.", title: name }, kind: "explanation" },
    ],
  })));
  const { id: courseId } = await courseOf(lessons.map(({ lesson }) => lesson), { organizationId });
  const training = await make("teamsTrainings", { organizationId, state: "ready", title });
  await make("teamsEditions", { courseId, language: "en", organizationId, readyAt: new Date(), trainingId: training.id });
  return training.id;
}

type Made = { address: string; organizationId: string; people: Record<string, { cookies: { httpOnly: boolean; name: string; secure: boolean; value: string }[]; email: string; id: string; userId: string }> };

/** A company with people who are already signed in on the Teams address, for the rows that aren't about getting in. */
export async function makeCompany({ country = "US", name = "Finch", pays = true, people = { owner: ["Paula Nunes", "owns"], worker: ["Noah Reyes", "learns"] } as Record<string, [string, string]>, region = "NY", timeZone = "America/New_York" } = {}): Promise<Made> {
  const { make } = await database();
  const { auth } = await import("../../auth/src/testing");
  const id = tag(), address = `finch-${id}`;
  const { id: organizationId } = await make("organizations", { kind: "teams", name: `${name} ${id}`, slug: address });
  await make("teamsCompanies", { address, country, languages: ["en"], organizationId, region, timeZone });
  const joined = new Date(Date.now() - 30 * 86_400_000); joined.setUTCHours(0, 0, 0, 0);
  const made: Made["people"] = {};
  for (const [key, [who, role]] of Object.entries(people)) {
    const email = `${key}-${id}@zoonk.test`;
    const { headers, response } = await auth.api.signUpEmail({ body: { email, name: who, password: tag() + tag(), username: `t_${key}_${id}`.slice(0, 28) }, returnHeaders: true });
    const cookies = headers.getSetCookie().map((entry: string) => { const [pair = ""] = entry.split(";"); const at = pair.indexOf("="); const value = pair.slice(at + 1); if (value) hide(value); return { httpOnly: entry.includes("HttpOnly"), name: pair.slice(0, at), secure: true, value }; }).filter(({ value }) => value);
    const person = await make("teamsPeople", { approvedAt: joined, email, firstDay: joined, name: who, organizationId, role: role as "owns", userId: response.user.id });
    await make("teamsStays", { fromDay: joined, organizationId, personId: person.id });
    made[key] = { cookies, email, id: person.id, userId: response.user.id };
  }
  if (pays) await payFor(organizationId);
  return { address, organizationId, people: made };
}

export async function openMember(world: World, { people }: Made, key: string, options: object = PHONE): Promise<Person> {
  const person = await openPerson(world, key, options);
  await person.context.addCookies(people[key]!.cookies.map((cookie) => ({ ...cookie, sameSite: "Lax" as const, url: world.teams.base })));
  return person;
}

/** "Who sees what", which everybody reads once before their first page. */
export async function passNotice(page: Person["page"], address: string) {
  page.setDefaultTimeout(25_000);
  await page.goto(`/c/${address}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  const seen = page.getByRole("button", { name: "Got it" });
  if (await seen.count()) { await seen.click(); await page.getByRole("heading", { level: 1, name: "Today" }).waitFor(); }
}

/** What the model would have read off the photo, typed. */
export async function fillCertificate(page: Person["page"], title = "First Aid and CPR") {
  await page.waitForTimeout(6000);
  const words = page.locator("main input:not([type=file]):not([type=date])"), days = page.locator("main input[type=date]");
  await words.nth(0).fill(title);
  if ((await words.count()) > 1) await words.nth(1).fill("Harbor Safety School");
  await days.nth(0).fill("2026-11-12");
  if ((await days.count()) > 1) await days.nth(1).fill("2028-11-12");
}
