import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type TransactionClient, foundRow, matching, tables } from "../index";
import { type SeedLanguage } from "./_utils/localize";
import { writeSeedCompany } from "./company/write-company";
import { buildPersonaOn } from "./learners/persona-day";
import { writeLearners } from "./learners/seed-learners";
import { type SeedPersonaName } from "./learners/seed-personas";
import { writeLearner } from "./learners/write-learner";
import { getSeedPlus } from "./learners/write-user";
import { writeEnemBlueprint } from "./library/enem/enem-blueprint";
import { enemCourse } from "./library/enem/enem-course";
import { writeEnemCourseGraph } from "./library/enem/enem-course-graph";
import { writeEnemDataTables } from "./library/enem/enem-data-tables";
import { getEnemEdition, getPlannedEnemEdition } from "./library/enem/enem-edition";
import { writeEnemPage } from "./library/enem/enem-page";
import { englishCourse } from "./library/english/english-course";
import { kanbanCourse } from "./library/kanban-course";
import { libraryIds } from "./library/library-ids";
import { physicsCourse } from "./library/physics/physics-course";
import { ratiosCourse } from "./library/ratios-course";
import { serbianCourse } from "./library/serbian/serbian-course";
import { stockMarketCourse } from "./library/stock-market/stock-market-course";
import { trainingCourses } from "./library/training-courses";
import { SEEDED_COURSES_CREATED_AT, writeLibraryCourse } from "./library/write-course";
import { writeCourseFollowers } from "./library/write-course-followers";
import { writeLessonPictures } from "./library/write-lesson-pictures";

export { writeLessonPictures } from "./library/write-lesson-pictures";
export { writeSeedCompany } from "./company/write-company";
export {
  type SeedTeamsCourse,
  type SeededTeamsCourse,
  writeSeedTeamsCourse,
} from "./company/teams-courses";
export { type PastCheckpoint, type SeededPast } from "./learners/write-past-sessions";
export { type SeededToday } from "./learners/write-session";

const LIBRARY_COURSES = [
  physicsCourse,
  kanbanCourse,
  enemCourse,
  stockMarketCourse,
  englishCourse,
  serbianCourse,
] as const;

export async function writeSeedLibrary(db: TransactionClient): Promise<Date> {
  const now = new Date();

  // Items point at the blueprint of the exam they're written for, so it goes first.
  const { examId } = await writeEnemBlueprint({ db, edition: getEnemEdition(now), now });

  // One statement that waits for another writer of the organization instead of failing on it
  // (an upsert that updates nothing reads first, then inserts).
  await db
    .insert(tables.organizations)
    .values([{ name: "Zoonk AI", slug: AI_ORG_SLUG }])
    .onConflictDoNothing();

  const organization = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  // Courses share pictures, so they all go before the courses, which are written side by side.
  const pictureIds = await writeLessonPictures({ courses: LIBRARY_COURSES, db });

  await Promise.all(
    LIBRARY_COURSES.map((course) =>
      writeLibraryCourse({ course, db, organizationId: organization.id, pictureIds }),
    ),
  );

  await writeEnemPage(db, {
    createdAt: SEEDED_COURSES_CREATED_AT,
    examId,
    organizationId: organization.id,
  });

  await writeCourseFollowers({ courses: LIBRARY_COURSES, db, now });
  await writeEnemCourseGraph(db);
  await writeEnemDataTables({ db, now });

  return now;
}

/** What a school's classes study. It's written for their age, so nothing of the grown-ups' seed shows it. */
export async function writeSeedSchoolLibrary(
  db: TransactionClient,
): Promise<{ courseId: string; itemIds: string[]; lessonId: string; skillName: string }> {
  const { id } = foundRow(await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }));
  const pictureIds = await writeLessonPictures({ courses: [ratiosCourse], db });
  await writeLibraryCourse({ course: ratiosCourse, db, organizationId: id, pictureIds });

  return {
    courseId: libraryIds.course(ratiosCourse.key, "en"),
    itemIds: ratiosCourse.items.map(({ key }) => libraryIds.item(ratiosCourse.key, key, "en")),
    lessonId: libraryIds.lesson(ratiosCourse.key, "matching-paint", "en"),
    skillName: ratiosCourse.skills[0]?.name.in("en") ?? "",
  };
}

/** The courses a school's teachers take, by key and in both languages. */
export async function writeSeedTraining(
  db: TransactionClient,
): Promise<Map<string, { courseId: string; lessonIds: string[] }>> {
  const { id } = foundRow(await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }));

  const pictureIds = await writeLessonPictures({ courses: trainingCourses, db });

  for (const course of trainingCourses) {
    // oxlint-disable-next-line no-await-in-loop -- A database has few connections, and the rest of the seed waits for them.
    await writeLibraryCourse({ course, db, organizationId: id, pictureIds });
  }

  const written = trainingCourses.flatMap((course) =>
    course.languages.map((language) => ({
      courseId: libraryIds.course(course.key, language),
      key: `${course.key}:${language}`,
      lessonIds: course.chapters.flatMap(({ lessons }) =>
        lessons.map((lesson) => libraryIds.lesson(course.key, lesson.key, language)),
      ),
    })),
  );

  await db
    .update(tables.courses)
    .set({ isTraining: true })
    .where(matching.courses({ id: { in: written.map(({ courseId }) => courseId) } }));

  return new Map(written.map(({ key, ...course }) => [key, course]));
}

/**
 * Only core can run the planner that lays out the rest of each plan, so seed through `seed` in
 * `@zoonk/core/seed/seed`. Every row has a stable id or key, so running it again only brings the rows
 * up to date.
 */
export async function writeSeed(db: TransactionClient) {
  const now = await writeSeedLibrary(db);
  await writeSeedCompany(db, { now });
  const learners = await writeLearners({ db, edition: getPlannedEnemEdition(now), now });
  return { learners, now };
}

/**
 * Run `writeSeed` first: the copy points at its Library content. Copy through `seedPersonaCopy`
 * in `@zoonk/core/seed/seed`, which lays out the rest of its plan. Without a `username`, signing in
 * through the web asks for one first. `studiedToday` replaces how far the persona got today: all of
 * it, or none of it yet.
 */
export async function writeSeedPersonaCopy(
  db: TransactionClient,
  {
    awayDays,
    copyKey,
    day,
    email,
    language,
    persona,
    plus,
    studiedToday,
    timeZone,
    username = null,
    wordsLanguage,
  }: {
    awayDays?: number;
    copyKey: string;
    day?: number;
    email: string;
    language?: SeedLanguage;
    persona: SeedPersonaName;
    plus?: boolean;
    studiedToday?: "all" | "none";
    timeZone?: string;
    username?: string | null;
    wordsLanguage?: SeedLanguage;
  },
) {
  const { learner, now } = buildPersonaOn({ awayDays, day, name: persona, now: new Date() });
  const { course } = learner.goal;
  const copyLanguage = language ?? learner.language;

  if (!course.languages.includes(copyLanguage)) {
    throw new Error(
      `${learner.name}'s course is written in ${course.languages.join(" and ")}, not ${copyLanguage}.`,
    );
  }

  const copy = await writeLearner({
    db,
    learner: {
      ...learner,
      email,
      historyKey: learner.historyKey ?? learner.key,
      key: `${learner.key}:copy:${copyKey}`,
      language: copyLanguage,
      plus: plus ?? learner.plus,
      session: studiedToday ? { finished: studiedToday === "all" ? Infinity : 0 } : learner.session,
      timeZone: timeZone ?? learner.timeZone,
      username,
      wordsLanguage,
    },
    now,
  });

  return { ...copy, now };
}

export async function seedPlus(
  db: TransactionClient,
  { now, userId }: { now: Date; userId: string },
) {
  await db.insert(tables.subscriptions).values(getSeedPlus({ now, userId }));
}
