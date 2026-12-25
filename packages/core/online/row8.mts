import { LAPTOP, PHONE, type World, fact, look, note, pause, save, step } from "./base.mts";
import { makeCompany, openMember, passNotice, readLedger } from "./company.mts";
import { database } from "./sign-in.mts";

/** Five lessons at about $0.47 each. A sixth is never asked for here: nobody finishes one. */
const MOST_FIRST = 5;

/** A course of zoonk.com's nobody has a lesson of yet, given whole to one person: how long until they get it, and what's charged. */
export async function row8(world: World) {
  const { db, foundRow, make, matching, tables } = await database();
  const { listGivableChapterIds } = await import("../src/teams/trainings/find-library-chapters");
  const { findTeachableCourse, listFirstLessons } = await import("../src/teams/trainings/find-teachable-course");
  const company = await makeCompany({ name: "Pawprint Pets" });
  const { address, organizationId } = company, worker = company.people.worker!;
  const group = await make("teamsGroups", { name: "Front desk", organizationId });
  await make("teamsGroupPeople", { groupId: group.id, joinedOn: new Date("2026-12-01"), organizationId, personId: worker.id });

  // Public, in English, with no lesson of any chapter written.
  const some = await db.query.courses.findMany({ columns: { id: true, title: true }, limit: 400, orderBy: { createdAt: "desc" }, where: { courseChapters: { chapter: { lessons: true, outlineStatus: "completed", visibility: "public" } }, language: "en", NOT: { courseChapters: { chapter: { lessons: { lesson: { contentStatus: { ne: "pending" } } } } } }, visibility: "public" } });
  note("CANDIDATES", some.length);
  let found: { chapterId: string; first: { id: string }[]; id: string; lessons: number; title: string } | null = null;
  for (const { id, title } of some) {
    const chapterIds = await listGivableChapterIds(db, id);
    if (chapterIds.length < 2) continue;
    const course = await findTeachableCourse(db, { chapterIds, courseId: id, organizationId });
    if (!course?.isCatalog || course.lessons.length <= MOST_FIRST || course.lessons.some(({ isWritten }) => isWritten)) continue;
    const first = listFirstLessons(course);
    if (first.length > MOST_FIRST) continue;
    found = { chapterId: chapterIds[0]!, first, id, lessons: course.lessons.length, title }; break;
  }
  if (!found) throw new Error(`None of ${some.length} public courses is unwritten and starts with ${MOST_FIRST} lessons`);
  const { chapterId, first, lessons, title } = found;
  note("COURSE", found);
  fact("8", `COURSE\t“${title}”, ${lessons} lessons, none written; its first ${first.length} are written before anybody gets it`);

  const { page } = await openMember(world, company, "owner", LAPTOP);
  const phone = (await openMember(world, company, "worker", PHONE)).page;
  await passNotice(phone, address);
  let from = 0;
  if (!(await step("8", "The owner gives the whole course to a team of one", async () => {
    await page.goto(`/c/${address}/courses/library/${chapterId}`);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await page.waitForTimeout(1500);
    await look(page, "8-course");
    const words = (await page.locator("[data-slot^=bottom-bar]").first().innerText()).replaceAll(/\s+/gu, " ");
    from = Date.now();
    await page.locator("[data-slot^=bottom-bar] button").last().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByText("Front desk").click();
    await page.waitForTimeout(1200);
    await look(page, "8-give", { full: false });
    await sheet.getByRole("button", { name: /^Give/u }).last().click();
    await page.waitForTimeout(3000);
    await look(page, "8-given", { full: false });
    const given = await db.$count(tables.teamsAssignments, matching.teamsAssignments({ organizationId }));
    if (!given) throw new Error("Nothing was given");
    return `the page said before: ${words}`;
  }, page))) { fact("8", `COST\t${(await readLedger(organizationId)).words}`); return; }

  await phone.goto(`/c/${address}`); await phone.waitForTimeout(1500); await look(phone, "8-phone-before");
  await step("8", "How long until that person has it", async () => {
    let last = "";
    while (Date.now() - from < 20 * 60_000) {
      const states = await db.query.lessons.findMany({ columns: { contentStatus: true, id: true }, where: { id: { in: first.map(({ id }) => id) } } });
      const now = states.map(({ contentStatus }) => contentStatus).toSorted().join(",");
      if (now !== last) { last = now; note(`${Math.round((Date.now() - from) / 1000)} s`, now); }
      if (await db.$count(tables.teamsWorks, matching.teamsWorks({ organizationId, personId: worker.id }))) {
        const took = Math.round((Date.now() - from) / 1000);
        await phone.goto(`/c/${address}`); await phone.waitForTimeout(2000); await look(phone, "8-phone-today");
        if (!(await phone.getByText(title).count())) throw new Error(`It was given after ${took} s, and their page doesn't show it`);
        const work = foundRow(await db.query.teamsWorks.findFirst({ where: { organizationId, personId: worker.id } }));
        await phone.goto(`/c/${address}/learn/${work.id}`); await phone.waitForTimeout(2000); await look(phone, "8-phone-course");
        return `${took} s after the press`;
      }
      if (states.some(({ contentStatus }) => contentStatus === "failed")) note("a lesson failed", states);
      await pause(4000);
    }
    throw new Error(`Not after 20 minutes: ${last}`);
  }, phone);
  await pause(15_000);
  const ledger = await readLedger(organizationId);
  fact("8", `COST\t${ledger.words}; holds still open ${ledger.holds.filter(({ settledAt }) => !settledAt).length}`);
  await page.goto(`/c/${address}/settings/billing`); await page.waitForTimeout(1500); await look(page, "8-bill");
  save("8-lessons.json", JSON.stringify(await db.query.steps.findMany({ orderBy: (row, { asc }) => [asc(row.lessonId), asc(row.position)], columns: { content: true, kind: true, lessonId: true }, where: { lessonId: { in: first.map(({ id }) => id) }, retiredAt: { isNull: true } } }), null, 2));
}
