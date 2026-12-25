import { type Page } from "@playwright/test";
import { LAPTOP, type World, fact, look, note, pause, save, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { database } from "./sign-in.mts";

const NEED = "to give a refund at our pet shop. An opened bag of food comes back within 14 days with the receipt. Without a receipt it’s store credit, never cash. Over $80 only the store manager can say yes";
const MOST = 1.6;

export async function askForCourse(page: Page, address: string, row: string, need: string) {
  await page.goto(`/c/${address}/courses/new`);
  const box = page.locator("main form textarea, main form [role=textbox], main form input[type=text]").first();
  await box.click();
  await box.pressSequentially(need, { delay: 5 });
  const from = Date.now();
  await page.locator("main form button[type=submit]").last().click();
  const write = page.locator("[data-slot^=bottom-bar] button").first();
  await write.waitFor({ timeout: 60_000 });
  await look(page, `${row}-sorted`);
  return { sortedIn: Date.now() - from, write };
}

export async function row3(world: World) {
  const { db } = await database();
  const company = await makeCompany({ name: "Pawprint Pets" });
  const { address, organizationId } = company;
  const { page } = await openMember(world, company, "owner", LAPTOP);
  let trainingId = "", from = 0;

  if (!(await step("3", "One sentence with three rules becomes a course to be written, with its price", async () => {
    const { sortedIn, write } = await askForCourse(page, address, "3", NEED);
    from = Date.now();
    await write.click();
    await page.waitForURL(/\/courses\/[\da-f-]{36}\/draft/u, { timeout: 45_000 });
    trainingId = /courses\/([\da-f-]{36})/u.exec(page.url())![1]!;
    await page.waitForTimeout(2000);
    await look(page, "3-being-written");
    return `understood in ${sortedIn} ms`;
  }, page))) return;

  const lessonsOf = async () => {
    const edition = await db.query.teamsEditions.findFirst({ where: { trainingId } });
    return edition?.courseId ? db.query.lessons.findMany({ columns: { contentStatus: true, id: true, title: true }, where: { homeChapter: { homeCourseId: edition.courseId } } }) : [];
  };
  const written = await step("3", "The real writers write it", async () => {
    let last = "";
    while (Date.now() - from < 25 * 60_000) {
      const lessons = await lessonsOf();
      const now = JSON.stringify(lessons.map(({ contentStatus, title }) => [title, contentStatus]));
      if (now !== last) { last = now; note(`${Math.round((Date.now() - from) / 1000)} s`, now); await look(page, "3-on-its-way"); }
      const spent = (await db.query.aiCalls.findMany({ columns: { costUsd: true }, where: { payerOrganizationId: organizationId } })).reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0);
      if (spent > MOST) note("OVER what I set aside", spent);
      if (lessons.length > 0 && lessons.every(({ contentStatus }) => contentStatus === "completed")) return `${lessons.length} lessons in ${Math.round((Date.now() - from) / 1000)} s`;
      if (lessons.some(({ contentStatus }) => contentStatus === "failed")) throw new Error(`A lesson failed: ${now}`);
      await pause(5000);
    }
    throw new Error("Not written after 25 minutes");
  }, page);

  await step("3", "Its price", async () => (await readLedger(organizationId)).words);
  if (!written) return;

  await step("3", "Every lesson, read", async () => {
    // The last check, of what the lessons leave out, comes after the writing.
    await pause(20_000);
    await page.goto(`/c/${address}/courses/${trainingId}/draft`);
    await look(page, "3-written");
    const points = await db.query.teamsPoints.findMany({ columns: { state: true, why: true, words: true }, where: { trainingId } });
    save("3-points.json", JSON.stringify(points, null, 2));
    const steps = await Promise.all((await lessonsOf()).map(async (lesson) => ({ ...lesson, steps: await db.query.steps.findMany({ orderBy: { position: "asc" }, columns: { content: true, kind: true }, where: { lessonId: lesson.id, retiredAt: { isNull: true } } }) })));
    save("3-lessons.json", JSON.stringify(steps, null, 2));
    for (const [at, { id }] of steps.entries()) { await page.goto(`/c/${address}/courses/${trainingId}/draft/${id}`); await look(page, `3-lesson-${at + 1}`); }
    const all = JSON.stringify(steps).toLowerCase();
    const has = { days: /14[ -]days?/u.test(all), manager: /store manager/u.test(all) && /\$80/u.test(all), receipt: /store credit/u.test(all) && /never cash|not cash|no cash/u.test(all) };
    return `${JSON.stringify(has)}; points ${points.map(({ state }) => state).join(",")}`;
  }, page);

  await step("3", "“Write it” for the course's test", async () => {
    await page.goto(`/c/${address}/courses/${trainingId}/draft`);
    await page.getByRole("button", { name: /End with a test/u }).click();
    await page.waitForTimeout(700);
    await look(page, "3-test-sheet", { full: false });
    const asked = Date.now();
    await page.getByRole("button", { name: "Write it" }).click();
    const before = new Set((await lessonsOf()).map(({ id }) => id));
    for (;;) {
      await pause(5000);
      const test = (await lessonsOf()).find(({ id }) => !before.has(id)) ?? null;
      if (test?.contentStatus === "completed") {
        const took = Math.round((Date.now() - asked) / 1000);
        await page.goto(`/c/${address}/courses/${trainingId}/draft`);
        await look(page, "3-with-test");
        await page.goto(`/c/${address}/courses/${trainingId}/draft/${test.id}`);
        await look(page, "3-test");
        save("3-test.json", JSON.stringify(await db.query.steps.findMany({ orderBy: { position: "asc" }, columns: { content: true, kind: true }, where: { lessonId: test.id, retiredAt: { isNull: true } } }), null, 2));
        return `in ${took} s`;
      }
      if (test?.contentStatus === "failed") throw new Error("The test's writing failed");
      if (Date.now() - asked > 10 * 60_000) throw new Error("No test after 10 minutes");
    }
  }, page);
  fact("3", `COST\t${(await readLedger(organizationId)).words}`);
  await page.goto(`/c/${address}/settings/billing`);
  await look(page, "3-bill");
}
