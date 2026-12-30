import "server-only";
import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { type FixUnit } from "../../content-fixes/_utils/resolved-change";
import { type StoredChange } from "../../content-fixes/contract";
import { findBrandSubscription } from "../sites/subscription";
import { findPageKind } from "./_utils/page-kind";

/** What a company makes before any plan, and goes on changing for free. */
const FREE_LESSONS = 1;

const onPageOf = (organizationId: string) =>
  ({
    academyCourse: { originalId: { isNull: true } },
    archivedAt: { isNull: true },
    organizationId,
  }) satisfies Filter<"courses">;

/** Whether a company's page may have this many lessons more, hidden ones included. */
export async function hasLessonRoom(
  db: TransactionClient,
  { adds, organizationId }: { adds: number; organizationId: string },
): Promise<boolean> {
  if (await findBrandSubscription({ db, organizationId })) {
    return true;
  }

  const lessons = await db.$count(
    tables.lessons,
    matching.lessons({ chapters: { chapter: { courses: { course: onPageOf(organizationId) } } } }),
  );

  return lessons + adds <= FREE_LESSONS;
}

function countAdded(change: StoredChange): number {
  if (change.op === "restore") {
    return 1;
  }

  if (change.op !== "create") {
    return 0;
  }

  // The same lesson in another language is no lesson more.
  if (change.model === "Course" && change.row.originalId) {
    return 0;
  }

  return change.model === "Course"
    ? change.row.chapters.flatMap(({ lessons }) => lessons).length
    : Number(change.model === "Lesson");
}

type Fix = { changes: readonly StoredChange[]; unit: FixUnit };

async function isAboutPageLesson(db: TransactionClient, { changes, unit }: Fix): Promise<boolean> {
  const [change] = changes;

  if (change?.op === "create" && change.model === "Course") {
    return change.row.kind !== undefined;
  }

  if (change?.op === "create" && change.model === "Lesson") {
    const { chapterId } = change.row;
    return (await findPageKind(db, { courseChapters: { chapterId } })) !== null;
  }

  const { id } = unit;

  const where = {
    course: { id },
    lesson: { courseChapters: { chapter: { lessons: { lessonId: id } } } },
  } satisfies Partial<Record<FixUnit["kind"], Filter<"courses">>>;

  return unit.kind === "course" || unit.kind === "lesson"
    ? (await findPageKind(db, where[unit.kind])) !== null
    : false;
}

/** Whether changes are only about the lesson a company makes without a plan. */
export async function isFreeLesson(
  db: TransactionClient,
  { fixes, organizationId }: { fixes: readonly Fix[]; organizationId: string },
): Promise<boolean> {
  const about = await Promise.all(fixes.map((fix) => isAboutPageLesson(db, fix)));

  const adds = fixes
    .flatMap(({ changes }) => changes)
    .reduce((sum, change) => sum + countAdded(change), 0);

  return about.every(Boolean) && hasLessonRoom(db, { adds, organizationId });
}
