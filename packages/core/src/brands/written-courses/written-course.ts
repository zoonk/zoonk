import "server-only";
import {
  type GenerationStatus,
  type LibraryVisibility,
  type TransactionClient,
  db,
  foundRow,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { attachChapterToCourseInTransaction } from "../../library/chapters/attach-course-chapter";
import { type CourseBrief, readBrief } from "./_utils/course-brief";
import { type CourseTarget } from "./course-target";
import { WRITTEN_LEVEL, getWrittenChapterKey } from "./written-chapter";

export type WrittenCourse = { chapterId: string; courseId: string; status: GenerationStatus };

/** A team's has the company's own id in it, so nothing public is ever matched to it. */
function getChapterKey({ brief, target }: { brief: CourseBrief; target: CourseTarget }): string {
  return scopeIdentityKey({ key: getWrittenChapterKey(target), ownerId: brief.teamId });
}

async function findWrittenCourse({
  brief,
  db: client,
  target,
}: {
  brief: CourseBrief;
  db: TransactionClient;
  target: CourseTarget;
}): Promise<WrittenCourse | null> {
  const chapter = await client.query.chapters.findFirst({
    columns: { homeCourseId: true, id: true, outlineStatus: true },
    where: { identityKey: getChapterKey({ brief, target }), language: brief.language },
  });

  return chapter?.homeCourseId
    ? { chapterId: chapter.id, courseId: chapter.homeCourseId, status: chapter.outlineStatus }
    : null;
}

/** The course as it is now, for a read that makes nothing. */
export async function readWrittenCourse(target: CourseTarget): Promise<WrittenCourse | null> {
  const brief = await readBrief(target);
  return brief && findWrittenCourse({ brief, db, target });
}

/** Until its run names its lessons, nothing wrote it. */
const NOT_WRITTEN = { model: "none", promptVersion: "none", runId: "none" };

/** The course and its one chapter, empty until its run names the lessons. */
export async function createWrittenCourse({
  brief,
  target,
  tx,
}: {
  brief: CourseBrief;
  target: CourseTarget;
  tx: TransactionClient;
}): Promise<WrittenCourse> {
  const { language, need, organizationId } = brief;
  const written = { ...NOT_WRITTEN, generatedAt: new Date() };
  const visibility: LibraryVisibility = brief.teamId ? "private" : "public";
  const home = { organizationId };

  const { id: courseId } = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...home,
        ...written,
        id: target.kind === "team" ? target.id : undefined,
        isPublished: false,
        language,
        normalizedTitle: normalizeString(need.title),
        outlineStatus: "pending",
        slug: await getAvailableCourseSlug(tx, { home, language, title: need.title }),
        title: need.title,
        visibility,
      })
      .returning(),
  );

  const chapter = foundRow(
    await tx
      .insert(tables.chapters)
      .values({
        ...written,
        description: need.summary,
        homeCourseId: courseId,
        identityKey: getChapterKey({ brief, target }),
        language,
        level: WRITTEN_LEVEL,
        normalizedTitle: normalizeString(need.title),
        objectives: [],
        organizationId,
        slug: toSlug(need.title) || "chapter",
        title: need.title,
        visibility,
      })
      .returning(),
  );

  await attachChapterToCourseInTransaction(tx, {
    chapterId: chapter.id,
    courseId,
    level: WRITTEN_LEVEL,
    position: 0,
  });

  return { chapterId: chapter.id, courseId, status: chapter.outlineStatus };
}

/**
 * The course written for this, made empty the first time anyone needs it, so a plan can start on it
 * while its lessons are still being named. Null when there's nothing to write it for.
 */
export async function ensureWrittenCourse(target: CourseTarget): Promise<WrittenCourse | null> {
  const brief = await readBrief(target);

  if (!brief) {
    return null;
  }

  // The lock is the whole company's, so only whoever comes first waits for it.
  const made = await findWrittenCourse({ brief, db, target });

  if (made) {
    return made;
  }

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: brief.organizationId, transaction: tx });
    const existing = await findWrittenCourse({ brief, db: tx, target });

    return existing ?? createWrittenCourse({ brief, target, tx });
  });
}
