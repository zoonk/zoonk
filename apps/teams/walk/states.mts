// states.mts [words] : the states a course goes through when its writing goes on, fails or dies, set in the database and looked at, with
// their presses. With words, only the parts whose name has them, such as "states question".
import { db, eq, type Filter, foundRow, matching, tables } from "../../../packages/db/src/index";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Page, chromium } from "@playwright/test";
import { saveTeamsChange } from "../../../packages/core/src/teams/access/run-teams-capability";
import { give } from "../../../packages/core/src/teams/giving/give";
import { copyCourse } from "../../../packages/core/src/teams/trainings/copy-course";

const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const org = world.facts.finch as string, F = "/c/finch-home";
const out = resolve(import.meta.dirname, "../../../walk-out/states"); await mkdir(out, { recursive: true });
const SIZES = { phone: { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } }, laptop: { viewport: { height: 900, width: 1440 } } } as const;
const browser = await chromium.launch();
const seen: { failed?: string; h1: string; name: string; url: string }[] = [];
let size: keyof typeof SIZES = "phone", page: Page, count = 0;

async function as(who: string) {
  await page?.context().close();
  const context = await browser.newContext(SIZES[size]); await context.addCookies(world.cookies[who]);
  page = await context.newPage(); page.on("pageerror", (error) => console.log(`::warning::BROKEN ${page.url()}: ${String(error).slice(0, 300)}`));
}
async function see(name: string, run?: () => Promise<unknown>) {
  let failed: string | undefined; count += 1;
  try { await run?.(); } catch (error) { failed = String(error).replaceAll(/\u001b\[[\d;]*m/g, "").slice(0, 400); }
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => null); await page.waitForTimeout(500);
  await page.screenshot({ animations: "disabled", path: join(out, `${size}-${String(count).padStart(2, "0")}-${name}.png`) });
  seen.push({ h1: await page.locator("h1").first().innerText({ timeout: 800 }).catch(() => ""), name: `${size} ${name}`, url: page.url().replace(world.base, ""), ...(failed && { failed }) });
  console.log(`${failed ? "::warning::" : ""}${size} ${name} ${seen.at(-1)!.url}${failed ? ` FAILED ${failed.split("\n")[0]}` : ""}`);
}
const open = (path: string) => page.goto(world.base + path, { waitUntil: "load", timeout: 30_000 });
const press = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).first().click({ timeout: 8000 });
const training = (title: string) => db.query.teamsTrainings.findFirst({ with: { editions: { orderBy: { createdAt: "asc" } } }, where: { organizationId: org, title } }).then(foundRow);
const person = (name: string) => db.query.teamsPeople.findFirst({ where: { organizationId: org, name: { like: `${name}%` } } }).then(foundRow);
/** `old`: its run died hours ago. `none`: its run ended. */
async function setGoing(trainingId: string, how: "none" | "old") {
  const { brief } = foundRow(await db.query.teamsTrainings.findFirst({ where: { id: trainingId } }));
  const now = (brief ?? {}) as { going?: object[] };
  const going = how === "none" ? [] : (now.going ?? []).map((ask) => ({ ...ask, since: "2026-01-01T00:00:00.000Z" }));
  foundRow(await db.update(tables.teamsTrainings).set({ brief: { ...now, going } }).where(eq(tables.teamsTrainings.id, trainingId)).returning({ id: tables.teamsTrainings.id }));
}
/** Nobody could look at it since: its lessons were asked for, or a document of it changed. */
async function owe(trainingId: string, what: "check" | "reading" | null) {
  const { brief } = foundRow(await db.query.teamsTrainings.findFirst({ where: { id: trainingId } }));
  const since = "2026-12-01T00:00:00.000Z";
  foundRow(await db.update(tables.teamsTrainings).set({ brief: { ...((brief ?? {}) as object), going: [], owed: { check: what === "check" ? since : null, reading: what === "reading" ? since : null } } }).where(eq(tables.teamsTrainings.id, trainingId)).returning({ id: tables.teamsTrainings.id }));
}
async function act(name: string, capability: any, sent: object) {
  const { userId } = await person(name);
  const outcome = await db.transaction((tx) => saveTeamsChange(tx, { caller: { clientId: "dashboard", organizationId: org, userId: userId! }, capability, sent }), { timeoutMs: 60_000 });
  if (outcome.status !== "ready") throw new Error(`${capability.name}: ${JSON.stringify(outcome)}`);
  return outcome.data as any;
}
/** The language as its run leaves it: every lesson written, from a copy, since no model runs here. */
async function writeLanguage(trainingId: string, language: "de" | "fr", titles: string[]) {
  const [first, other] = [foundRow(await db.query.teamsEditions.findFirst({ orderBy: { createdAt: "asc" }, where: { trainingId } })), foundRow(await db.query.teamsEditions.findFirst({ where: { language, trainingId } }))];
  const copy = await db.transaction((tx) => copyCourse(tx, { courseId: first.courseId, organizationId: org }), { timeoutMs: 60_000 });
  foundRow(await db.update(tables.courses).set({ language }).where(eq(tables.courses.id, copy!.courseId)).returning({ id: tables.courses.id }));
  foundRow(await db.update(tables.teamsEditions).set({ courseId: copy!.courseId }).where(eq(tables.teamsEditions.id, other.id)).returning({ id: tables.teamsEditions.id }));
  const [ours, theirs] = [await taughtIn(first.courseId), await taughtIn(copy!.courseId)];
  for (const [index, { id }] of theirs.entries()) foundRow(await db.update(tables.lessons).set({ language, title: titles[index] ?? titles[0]! }).where(eq(tables.lessons.id, id)).returning({ id: tables.lessons.id }));
  return { editionId: other.id, ours: ours.map(({ id }) => id), theirs: theirs.map(({ id }) => id) };
}
const taughtIn = (courseId: string) => db.query.lessons.findMany({ orderBy: { title: "asc" }, where: { homeChapter: { homeCourseId: courseId }, NOT: { identityKey: { like: "%test%" } } } });
async function setBrief(trainingId: string, change: object) {
  const { brief } = foundRow(await db.query.teamsTrainings.findFirst({ where: { id: trainingId } }));
  foundRow(await db.update(tables.teamsTrainings).set({ brief: { ...((brief ?? {}) as object), ...change } }).where(eq(tables.teamsTrainings.id, trainingId)).returning({ id: tables.teamsTrainings.id }));
}
const lessonsOf = async (courseId: string) => (await db.query.chapterLessons.findMany({ orderBy: { position: "asc" }, where: { chapter: { homeCourseId: courseId } } })).map((l) => l.lessonId);
const setLesson = (id: string, contentStatus: "completed" | "failed" | "pending") => db.update(tables.lessons).set({ contentStatus }).where(eq(tables.lessons.id, id)).returning().then(foundRow);
const only = process.argv.slice(2).join(" ").trim();
const attempt = async (what: string, run: () => Promise<unknown>) => { if (!what.includes(only)) return; try { await run(); } catch (error) { console.log(`::warning::${what}: ${String(error).replaceAll("\n", " ").slice(0, 600)}`); } };

const packing = await training("Pack a glass table so it never breaks"), refunds = await training("Refunds after 30 days"), answering = await training("How we answer customers");
const packingPath = `${F}/courses/${packing.id}`;
const document = foundRow(await db.query.brandDocuments.findFirst({ where: { organizationId: org, title: { like: "Packing%" } } }));
const kept = await db.query.teamsPoints.findMany({ where: { trainingId: { in: [packing.id, answering.id] } } });

for (const each of ["phone", "laptop"] as const) {
  size = each; await as("aisha");
  await attempt("adding rules", async () => {
    await see("left-out", () => open(`${packingPath}/left-out`));
    await see("left-out-added", () => press(/^Add/u));
    await setGoing(packing.id, "old"); const [first] = await lessonsOf(packing.editions[0]!.courseId); await setLesson(first!, "pending");
    await see("lesson-not-written", () => open(`${packingPath}/draft`));
    await see("lesson-asked-again", () => press("Try again"));
    await setLesson(first!, "completed"); await owe(packing.id, "check");
    await see("not-checked", () => open(`${packingPath}/draft`));
    await see("check-it", () => press("Check it"));
    await owe(packing.id, null);
    await see("draft-again", () => open(`${packingPath}/draft`));
  });
  await attempt("a course being read", async () => {
    await as("maya");
    await see("make-a-course", async () => { await open(`${F}/courses/documents`); await page.getByRole("link", { name: "Make a course" }).or(page.getByRole("button", { name: "Make a course" })).first().click({ timeout: 8000 }); await page.waitForURL(/courses\/new/u); });
    await see("reading", async () => { await press("Write it"); await page.waitForURL(/\/draft/u, { timeout: 15_000 }); });
    const trainingId = page.url().split("/courses/")[1]!.split("/")[0]!;
    await setGoing(trainingId, "old");
    await see("reading-died", () => open(`${F}/courses/${trainingId}/draft`));
    await see("reading-again", () => press("Try again"));
    await see("courses-list", () => open(`${F}/courses`));
  });
  await attempt("a language", async () => {
    const row = each === "phone" ? /French/u : /German/u;
    await as("maya"); await open(`${F}/courses/${refunds.id}/draft`);
    await see("language-pick", () => press("Another language"));
    await see("language-going", async () => { await press(row); await page.waitForTimeout(1500); });
    await setGoing(refunds.id, "old");
    await see("language-failed", () => open(`${F}/courses/${refunds.id}/draft`));
    await see("language-sheet", () => press(row));
    await see("language-asked-again", () => press("Try again"));
    const language = each === "phone" ? ("fr" as const) : ("de" as const);
    const { editionId, ours, theirs } = await writeLanguage(refunds.id, language, each === "phone" ? ["Ce que tu peux dire", "Le jour décide"] : ["Der Tag entscheidet", "Sag, was du tun kannst"]);
    console.log(`lessons ${ours.length} and ${theirs.length}`);
    const [point] = await db.query.teamsPoints.findMany({ orderBy: { id: "asc" }, limit: 1, where: { state: "taught", trainingId: refunds.id } });
    const lost = point ?? (foundRow(await db.insert(tables.teamsPoints).values({ key: "lost", lessonId: ours[0]!, organizationId: org, state: "taught", textHash: "", trainingId: refunds.id, words: "Above $2,000, a lead has to agree." }).returning()));
    const before = "2026-12-01T00:00:00.000Z", now = new Date();
    foundRow(await db.update(tables.teamsEditions).set({ behindSince: now }).where(eq(tables.teamsEditions.id, editionId)).returning({ id: tables.teamsEditions.id }));
    await setBrief(refunds.id, { asOf: Object.fromEntries(theirs.map((id) => [id, now.toISOString()])), going: [], untold: { [theirs[0]!]: [lost.key] } });
    await see("language-lost-a-rule", () => open(`${F}/courses/${refunds.id}/draft`));
    await see("language-lost-sheet", () => press(row));
    foundRow(await db.update(tables.teamsEditions).set({ readyAt: now }).where(eq(tables.teamsEditions.id, editionId)).returning({ id: tables.teamsEditions.id }));
    await setBrief(refunds.id, { asOf: { ...Object.fromEntries(theirs.map((id) => [id, before])), ...Object.fromEntries(ours.map((id) => [id, now.toISOString()])) }, untold: {} });
    await see("language-out-of-date", () => open(`${F}/courses/${refunds.id}/draft`));
    await see("language-update-sheet", () => press(row));
    foundRow(await db.update(tables.teamsEditions).set({ readLessonIds: theirs }).where(eq(tables.teamsEditions.id, editionId)).returning({ id: tables.teamsEditions.id }));
    await open(`${F}/courses/${refunds.id}/draft`); await see("language-read-again", () => press(row));
  });
  await attempt("what a document changed", async () => {
    await as("aisha");
    await owe(answering.id, "reading");
    await see("changes-not-checked", () => open(`${F}/courses/${answering.id}/changes`));
    await db.update(tables.teamsPoints).set({ state: "taught" }).where(eq(tables.teamsPoints.trainingId, answering.id));
    await see("courses-not-checked", () => open(`${F}/courses`));
    await db.update(tables.teamsPoints).set({ state: "open" }).where(eq(tables.teamsPoints.trainingId, answering.id));
    await owe(answering.id, null);
    await see("changes", () => open(`${F}/courses/${answering.id}/changes`));
    await see("changes-asked", () => press(/^Update/u));
    await setGoing(answering.id, "old");
    await db.update(tables.lessons).set({ contentStatus: "failed" }).where(matching.lessons({ identityKey: { like: "%waiting:%" }, organizationId: org }));
    await see("changes-failed", () => open(`${F}/courses/${answering.id}/changes`));
    await see("changes-asked-again", () => press("Try again"));
    await db.delete(tables.lessons).where(matching.lessons({ identityKey: { like: "%waiting:%" }, organizationId: org })); await setGoing(answering.id, "none");
  });
  await attempt("who keeps it right", async () => {
    await as("maya"); await open(`${F}/courses/${refunds.id}/draft`);
    await see("keeper", async () => { await page.locator('button[aria-label="More"]').first().click({ timeout: 6000 }); await page.getByRole("menuitem", { name: /keeps it right/u }).click({ timeout: 6000 }); await page.waitForTimeout(900); });
    const box = await page.getByRole("searchbox").boundingBox(); console.log(`search field ${Math.round(box?.height ?? 0)}px high`);
    await see("add-a-document", async () => { await open(`${F}/courses/documents`); await press("Add"); });
  });
  await attempt("the bill", async () => {
    await as("victor"); const plan = { plan: "teams", referenceId: org } satisfies Filter<"subscriptions">, end = new Date(Date.now() + 12 * 864e5);
    await db.update(tables.subscriptions).set({ cancelAt: end, cancelAtPeriodEnd: false }).where(matching.subscriptions(plan));
    await see("bill-ended-by-us", () => open(`${F}/settings/billing`));
    await db.update(tables.subscriptions).set({ cancelAt: end, cancelAtPeriodEnd: true }).where(matching.subscriptions(plan));
    await see("bill-ended-by-them", () => open(`${F}/settings/billing`));
    await db.update(tables.subscriptions).set({ cancelAt: null, cancelAtPeriodEnd: false }).where(matching.subscriptions(plan));
  });
  await attempt("a language to learn", async () => {
    const nina = await person("Nina");
    if (each === "phone") await act("Maya", give, { by: null, everyMonths: null, to: { groupIds: [], kind: "some", personIds: [nina.id] }, what: { kind: "language", language: "es" }, whoeverJoins: false });
    await as("nina"); await see("today-language", () => open(F));
    const left = page.waitForRequest((request) => new URL(request.url()).pathname === "/login", { timeout: 9000 }).then((request) => request.url(), () => "never left");
    await page.getByText("Spanish", { exact: true }).first().scrollIntoViewIfNeeded().catch(() => null);
    await page.getByRole("listitem").filter({ hasText: "Spanish" }).or(page.locator("article,section,div").filter({ hasText: /^Spanish/u })).getByRole("button", { name: "Start" }).first().click({ timeout: 6000 }).catch(() => press("Start"));
    console.log(`leaves for ${await left}`);
    await db.update(tables.teamsWorks).set({ startedOn: null }).where(matching.teamsWorks({ kind: "language", personId: nina.id }));
  });
  await attempt("a question about somebody new", async () => {
    const noah = await person("Noah"), { timeZone } = foundRow(await db.query.teamsCompanies.findFirst({ where: { organizationId: org } }));
    const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date()));
    const ready = foundRow(await db.query.teamsWorks.findFirst({ where: { assignment: { words: "Ready for calls?" }, personId: noah.id } }));
    const before = (await db.query.teamsWorks.findMany({ where: { doneOn: { isNull: true }, id: { ne: ready.id }, kind: { in: ["meeting", "situation"] }, personId: noah.id } })).map(({ id }) => id);
    await db.update(tables.teamsWorks).set({ doneOn: today }).where(matching.teamsWorks({ id: { in: [...before] } }));
    foundRow(await db.update(tables.teamsWorks).set({ doneOn: null, dueOn: today }).where(eq(tables.teamsWorks.id, ready.id)).returning({ id: tables.teamsWorks.id }));
    await as("leo");
    await see("question-today", () => open(F));
    await see("question-due", () => open(`${F}/people/${noah.id}/first-month`));
    await see("question-put-off", async () => { await press("Not yet"); await page.waitForTimeout(1500); });
    console.log(`asked again on ${(foundRow(await db.query.teamsWorks.findFirst({ where: { id: ready.id } }))).dueOn?.toISOString()}`);
    await see("question-yes", async () => { await press("Yes"); await page.waitForTimeout(1500); });
    await db.update(tables.teamsWorks).set({ doneOn: null }).where(matching.teamsWorks({ id: { in: [...before, ready.id] } }));
    // A law's course of a first month, due again a year later: its day changes, and it's taken out in the month.
    const course = foundRow(await db.query.teamsWorks.findFirst({ where: { kind: "training", personId: noah.id, trainingId: refunds.id } }));
    foundRow(await db.update(tables.teamsWorks).set({ round: 2 }).where(eq(tables.teamsWorks.id, course.id)).returning({ id: tables.teamsWorks.id }));
    await see("again-menu", async () => { await open(`${F}/people/${noah.id}`); await page.getByRole("button", { name: /^More about Refunds/u }).click({ timeout: 8000 }); await page.waitForTimeout(700); });
    await see("again-day", async () => { await page.getByRole("menuitem", { name: "Change the day" }).click({ timeout: 8000 }); await page.waitForTimeout(1200); });
    foundRow(await db.update(tables.teamsWorks).set({ round: course.round }).where(eq(tables.teamsWorks.id, course.id)).returning({ id: tables.teamsWorks.id }));
  });
  // The other size starts from the same rules.
  for (const { id, lessonId, settledById, state, why } of kept) await db.update(tables.teamsPoints).set({ lessonId, settledById, state, why }).where(eq(tables.teamsPoints.id, id));
}
await writeFile(join(out, "states.json"), JSON.stringify(seen, null, 1));
await browser.close(); process.exit(0);
