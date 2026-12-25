// states.mts [words] : the states a course goes through when its writing goes on, fails or dies, set in the database and looked at, with
// their presses. With words, only the parts whose name has them, such as "states question".
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Page, chromium } from "@playwright/test";
import { saveTeamsChange } from "../../../packages/core/src/teams/access/run-teams-capability";
import { give } from "../../../packages/core/src/teams/giving/give";
import { copyCourse } from "../../../packages/core/src/teams/trainings/copy-course";
import { prisma } from "../../../packages/db/src/index";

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
const training = (title: string) => prisma.teamsTraining.findFirstOrThrow({ include: { editions: { orderBy: { createdAt: "asc" } } }, where: { organizationId: org, title } });
const person = (name: string) => prisma.teamsPerson.findFirstOrThrow({ where: { organizationId: org, name: { startsWith: name } } });
/** `old`: its run died hours ago. `none`: its run ended. */
async function setGoing(trainingId: string, how: "none" | "old") {
  const { brief } = await prisma.teamsTraining.findUniqueOrThrow({ where: { id: trainingId } });
  const now = (brief ?? {}) as { going?: object[] };
  const going = how === "none" ? [] : (now.going ?? []).map((ask) => ({ ...ask, since: "2026-01-01T00:00:00.000Z" }));
  await prisma.teamsTraining.update({ data: { brief: { ...now, going } }, where: { id: trainingId } });
}
/** Nobody could look at it since: its lessons were asked for, or a document of it changed. */
async function owe(trainingId: string, what: "check" | "reading" | null) {
  const { brief } = await prisma.teamsTraining.findUniqueOrThrow({ where: { id: trainingId } });
  const since = "2026-12-01T00:00:00.000Z";
  await prisma.teamsTraining.update({ data: { brief: { ...((brief ?? {}) as object), going: [], owed: { check: what === "check" ? since : null, reading: what === "reading" ? since : null } } }, where: { id: trainingId } });
}
async function act(name: string, capability: any, sent: object) {
  const { userId } = await person(name);
  const outcome = await prisma.$transaction((tx) => saveTeamsChange(tx, { caller: { clientId: "dashboard", organizationId: org, userId: userId! }, capability, sent }), { timeout: 60_000 });
  if (outcome.status !== "ready") throw new Error(`${capability.name}: ${JSON.stringify(outcome)}`);
  return outcome.data as any;
}
/** The language as its run leaves it: every lesson written, from a copy, since no model runs here. */
async function writeLanguage(trainingId: string, language: "de" | "fr", titles: string[]) {
  const [first, other] = [await prisma.teamsEdition.findFirstOrThrow({ orderBy: { createdAt: "asc" }, where: { trainingId } }), await prisma.teamsEdition.findFirstOrThrow({ where: { language, trainingId } })];
  const copy = await prisma.$transaction((tx) => copyCourse(tx, { courseId: first.courseId, organizationId: org }), { timeout: 60_000 });
  await prisma.course.update({ data: { language }, where: { id: copy!.courseId } });
  await prisma.teamsEdition.update({ data: { courseId: copy!.courseId }, where: { id: other.id } });
  const [ours, theirs] = [await taughtIn(first.courseId), await taughtIn(copy!.courseId)];
  for (const [index, { id }] of theirs.entries()) await prisma.lesson.update({ data: { language, title: titles[index] ?? titles[0]! }, where: { id } });
  return { editionId: other.id, ours: ours.map(({ id }) => id), theirs: theirs.map(({ id }) => id) };
}
const taughtIn = (courseId: string) => prisma.lesson.findMany({ orderBy: { title: "asc" }, where: { homeChapter: { homeCourseId: courseId }, NOT: { identityKey: { contains: "test" } } } });
async function setBrief(trainingId: string, change: object) {
  const { brief } = await prisma.teamsTraining.findUniqueOrThrow({ where: { id: trainingId } });
  await prisma.teamsTraining.update({ data: { brief: { ...((brief ?? {}) as object), ...change } }, where: { id: trainingId } });
}
const lessonsOf = async (courseId: string) => (await prisma.chapterLesson.findMany({ orderBy: { position: "asc" }, where: { chapter: { homeCourseId: courseId } } })).map((l) => l.lessonId);
const setLesson = (id: string, contentStatus: "completed" | "failed" | "pending") => prisma.lesson.update({ data: { contentStatus }, where: { id } });
const only = process.argv.slice(2).join(" ").trim();
const attempt = async (what: string, run: () => Promise<unknown>) => { if (!what.includes(only)) return; try { await run(); } catch (error) { console.log(`::warning::${what}: ${String(error).replaceAll("\n", " ").slice(0, 600)}`); } };

const packing = await training("Pack a glass table so it never breaks"), refunds = await training("Refunds after 30 days"), answering = await training("How we answer customers");
const packingPath = `${F}/courses/${packing.id}`;
const document = await prisma.brandDocument.findFirstOrThrow({ where: { organizationId: org, title: { startsWith: "Packing" } } });
const kept = await prisma.teamsPoint.findMany({ where: { trainingId: { in: [packing.id, answering.id] } } });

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
    const [point] = await prisma.teamsPoint.findMany({ take: 1, where: { state: "taught", trainingId: refunds.id } });
    const lost = point ?? (await prisma.teamsPoint.create({ data: { key: "lost", lessonId: ours[0]!, organizationId: org, state: "taught", textHash: "", trainingId: refunds.id, words: "Above $2,000, a lead has to agree." } }));
    const before = "2026-12-01T00:00:00.000Z", now = new Date();
    await prisma.teamsEdition.update({ data: { behindSince: now }, where: { id: editionId } });
    await setBrief(refunds.id, { asOf: Object.fromEntries(theirs.map((id) => [id, now.toISOString()])), going: [], untold: { [theirs[0]!]: [lost.key] } });
    await see("language-lost-a-rule", () => open(`${F}/courses/${refunds.id}/draft`));
    await see("language-lost-sheet", () => press(row));
    await prisma.teamsEdition.update({ data: { readyAt: now }, where: { id: editionId } });
    await setBrief(refunds.id, { asOf: { ...Object.fromEntries(theirs.map((id) => [id, before])), ...Object.fromEntries(ours.map((id) => [id, now.toISOString()])) }, untold: {} });
    await see("language-out-of-date", () => open(`${F}/courses/${refunds.id}/draft`));
    await see("language-update-sheet", () => press(row));
    await prisma.teamsEdition.update({ data: { readLessonIds: theirs }, where: { id: editionId } });
    await open(`${F}/courses/${refunds.id}/draft`); await see("language-read-again", () => press(row));
  });
  await attempt("what a document changed", async () => {
    await as("aisha");
    await owe(answering.id, "reading");
    await see("changes-not-checked", () => open(`${F}/courses/${answering.id}/changes`));
    await prisma.teamsPoint.updateMany({ data: { state: "taught" }, where: { trainingId: answering.id } });
    await see("courses-not-checked", () => open(`${F}/courses`));
    await prisma.teamsPoint.updateMany({ data: { state: "open" }, where: { trainingId: answering.id } });
    await owe(answering.id, null);
    await see("changes", () => open(`${F}/courses/${answering.id}/changes`));
    await see("changes-asked", () => press(/^Update/u));
    await setGoing(answering.id, "old");
    await prisma.lesson.updateMany({ data: { contentStatus: "failed" }, where: { identityKey: { contains: "waiting:" }, organizationId: org } });
    await see("changes-failed", () => open(`${F}/courses/${answering.id}/changes`));
    await see("changes-asked-again", () => press("Try again"));
    await prisma.lesson.deleteMany({ where: { identityKey: { contains: "waiting:" }, organizationId: org } }); await setGoing(answering.id, "none");
  });
  await attempt("who keeps it right", async () => {
    await as("maya"); await open(`${F}/courses/${refunds.id}/draft`);
    await see("keeper", async () => { await page.locator('button[aria-label="More"]').first().click({ timeout: 6000 }); await page.getByRole("menuitem", { name: /keeps it right/u }).click({ timeout: 6000 }); await page.waitForTimeout(900); });
    const box = await page.getByRole("searchbox").boundingBox(); console.log(`search field ${Math.round(box?.height ?? 0)}px high`);
    await see("add-a-document", async () => { await open(`${F}/courses/documents`); await press("Add"); });
  });
  await attempt("the bill", async () => {
    await as("victor"); const plan = { plan: "teams", referenceId: org }, end = new Date(Date.now() + 12 * 864e5);
    await prisma.subscription.updateMany({ data: { cancelAt: end, cancelAtPeriodEnd: false }, where: plan });
    await see("bill-ended-by-us", () => open(`${F}/settings/billing`));
    await prisma.subscription.updateMany({ data: { cancelAt: end, cancelAtPeriodEnd: true }, where: plan });
    await see("bill-ended-by-them", () => open(`${F}/settings/billing`));
    await prisma.subscription.updateMany({ data: { cancelAt: null, cancelAtPeriodEnd: false }, where: plan });
  });
  await attempt("a language to learn", async () => {
    const nina = await person("Nina");
    if (each === "phone") await act("Maya", give, { by: null, everyMonths: null, to: { groupIds: [], kind: "some", personIds: [nina.id] }, what: { kind: "language", language: "es" }, whoeverJoins: false });
    await as("nina"); await see("today-language", () => open(F));
    const left = page.waitForRequest((request) => new URL(request.url()).pathname === "/login", { timeout: 9000 }).then((request) => request.url(), () => "never left");
    await page.getByText("Spanish", { exact: true }).first().scrollIntoViewIfNeeded().catch(() => null);
    await page.getByRole("listitem").filter({ hasText: "Spanish" }).or(page.locator("article,section,div").filter({ hasText: /^Spanish/u })).getByRole("button", { name: "Start" }).first().click({ timeout: 6000 }).catch(() => press("Start"));
    console.log(`leaves for ${await left}`);
    await prisma.teamsWork.updateMany({ data: { startedOn: null }, where: { kind: "language", personId: nina.id } });
  });
  await attempt("a question about somebody new", async () => {
    const noah = await person("Noah"), { timeZone } = await prisma.teamsCompany.findFirstOrThrow({ where: { organizationId: org } });
    const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date()));
    const ready = await prisma.teamsWork.findFirstOrThrow({ where: { assignment: { words: "Ready for calls?" }, personId: noah.id } });
    const before = (await prisma.teamsWork.findMany({ where: { doneOn: null, id: { not: ready.id }, kind: { in: ["meeting", "situation"] }, personId: noah.id } })).map(({ id }) => id);
    await prisma.teamsWork.updateMany({ data: { doneOn: today }, where: { id: { in: before } } });
    await prisma.teamsWork.update({ data: { doneOn: null, dueOn: today }, where: { id: ready.id } });
    await as("leo");
    await see("question-today", () => open(F));
    await see("question-due", () => open(`${F}/people/${noah.id}/first-month`));
    await see("question-put-off", async () => { await press("Not yet"); await page.waitForTimeout(1500); });
    console.log(`asked again on ${(await prisma.teamsWork.findUniqueOrThrow({ where: { id: ready.id } })).dueOn?.toISOString()}`);
    await see("question-yes", async () => { await press("Yes"); await page.waitForTimeout(1500); });
    await prisma.teamsWork.updateMany({ data: { doneOn: null }, where: { id: { in: [...before, ready.id] } } });
    // A law's course of a first month, due again a year later: its day changes, and it's taken out in the month.
    const course = await prisma.teamsWork.findFirstOrThrow({ where: { kind: "training", personId: noah.id, trainingId: refunds.id } });
    await prisma.teamsWork.update({ data: { round: 2 }, where: { id: course.id } });
    await see("again-menu", async () => { await open(`${F}/people/${noah.id}`); await page.getByRole("button", { name: /^More about Refunds/u }).click({ timeout: 8000 }); await page.waitForTimeout(700); });
    await see("again-day", async () => { await page.getByRole("menuitem", { name: "Change the day" }).click({ timeout: 8000 }); await page.waitForTimeout(1200); });
    await prisma.teamsWork.update({ data: { round: course.round }, where: { id: course.id } });
  });
  // The other size starts from the same rules.
  for (const { id, lessonId, settledById, state, why } of kept) await prisma.teamsPoint.updateMany({ data: { lessonId, settledById, state, why }, where: { id } });
}
await writeFile(join(out, "states.json"), JSON.stringify(seen, null, 1));
await browser.close(); process.exit(0);
