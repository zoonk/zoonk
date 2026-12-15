import "server-only";
import { type CourseLevel, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCacheTag } from "../../cache/tags";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { CHALLENGE_KEY_PREFIX } from "../challenges/challenge-lesson-spec";
import { readLessonMap } from "../lessons/lesson-map";

/** Enough of a long changelog to hold one release's notes. */
const NOTES_WINDOW = 60_000;
/** Text before the release's name, where a changelog puts its date and heading. */
const NOTES_LEAD = 500;

/** Where `token` first stands alone: "Product 1" and "2" never match inside "Product 12". */
function findToken({ text, token }: { text: string; token: string | null }): number {
  if (!token) {
    return -1;
  }

  const escaped = token.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
  return text.search(new RegExp(`(?<![\\p{L}\\p{N}.])${escaped}(?![\\p{L}\\p{N}]|\\.\\p{N})`, "u"));
}

/**
 * A changelog lists every release, so a course catching up on an older one reads from where the
 * release's name first appears, or else its version, rather than from the newest release at the top.
 */
function toReleaseNotes({
  name,
  text,
  version,
}: {
  name: string;
  text: string;
  version: string | null;
}): string {
  const byName = findToken({ text, token: name });
  const found = byName === -1 ? findToken({ text, token: version }) : byName;
  const start = Math.max(0, found - NOTES_LEAD);

  return text.slice(start, start + NOTES_WINDOW);
}

async function loadReleaseNotes(releaseId: string) {
  const release = await prisma.productRelease.findUniqueOrThrow({
    select: {
      name: true,
      product: { select: { name: true, releasesSource: true } },
      source: true,
      version: true,
    },
    where: { id: releaseId },
  });

  const page = release.source ?? release.product.releasesSource;

  return {
    name: release.name,
    page: page?.extractedText
      ? {
          contentHash: page.contentHash,
          sourceId: page.id,
          text: toReleaseNotes({ ...release, text: page.extractedText }),
        }
      : null,
    product: release.product.name,
  };
}

/** Only lessons homed in the course: a general lesson it borrows is never rewritten for one product. */
function loadCourseLessons(courseId: string) {
  return prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: { canDo: true, description: true, id: true, summary: true, title: true },
    where: { contentStatus: "completed", homeChapter: { homeCourseId: courseId } },
  });
}

/** The notes as found, with their page's hash, so every retry compares and records that version. */
export type ReleaseComparisonInput = {
  from: string | null;
  language: string;
  lessons: { canDo: string | null; id: string; ideas: string[]; title: string }[];
  page: { contentHash: string; sourceId: string; text: string };
  product: string;
  to: string;
};

/**
 * Internal workflow bridge: what the release comparison reads. `missing` when the release has no
 * notes page, so the course moves without a comparison; `uncomparable` when comparing the course
 * with these notes already failed for good.
 */
export async function loadReleaseComparison({
  courseId,
  fromReleaseId,
  toReleaseId,
}: {
  courseId: string;
  fromReleaseId: string | null;
  toReleaseId: string;
}): Promise<
  { status: "missing" | "uncomparable" } | { input: ReleaseComparisonInput; status: "ready" }
> {
  const [course, to, from, lessons] = await Promise.all([
    prisma.course.findUniqueOrThrow({
      select: { language: true, uncomparableNotesHash: true, uncomparableReleaseId: true },
      where: { id: courseId },
    }),
    loadReleaseNotes(toReleaseId),
    fromReleaseId
      ? prisma.productRelease.findUnique({ select: { name: true }, where: { id: fromReleaseId } })
      : null,
    loadCourseLessons(courseId),
  ]);

  if (!to.page) {
    return { status: "missing" };
  }

  if (
    course.uncomparableReleaseId === toReleaseId &&
    course.uncomparableNotesHash === to.page.contentHash
  ) {
    return { status: "uncomparable" };
  }

  return {
    input: {
      from: from?.name ?? null,
      language: course.language,
      lessons: lessons.map((lesson) => ({
        canDo: lesson.canDo,
        id: lesson.id,
        ideas: readLessonMap(lesson.summary)?.ideas.map((idea) => idea.text) ?? [
          lesson.description,
        ],
        title: lesson.title,
      })),
      page: to.page,
      product: to.product,
      to: to.name,
    },
    status: "ready",
  };
}

/**
 * Internal workflow bridge: comparing the course with the release's notes failed after its retries
 * in a way no retry fixes, so it isn't compared on those notes again.
 */
export async function recordUncomparableRelease({
  contentHash,
  courseId,
  releaseId,
}: {
  contentHash: string;
  courseId: string;
  releaseId: string;
}): Promise<void> {
  await prisma.course.updateMany({
    data: { uncomparableNotesHash: contentHash, uncomparableReleaseId: releaseId },
    where: { id: courseId },
  });
}

export type WhatsNew = {
  level: Exclude<CourseLevel, "overview">;
  offer: string;
  skills: { description: string; name: string }[];
  title: string;
};

export type ReleaseComparisonResult = {
  /** The lessons the comparison read and found the release leaves as they are. */
  keptLessonIds: string[];
  /** The page the release notes came from, as compared. */
  page: { contentHash: string; sourceId: string };
  provenance: LibraryProvenance;
  /** The release's name, for the notice's message when there's no offer. */
  release: string;
  whatsNew: WhatsNew | null;
};

/** A chapter challenge's plan is written by code and names no release. A main course is shared. */
const CHALLENGE = { identityKey: { startsWith: CHALLENGE_KEY_PREFIX } };

/**
 * A course's lessons are planned for the release it teaches, so moving it keeps only the plans of
 * `keptLessonIds`, or of its written lessons when there's no comparison. Every other lesson homed
 * in it plans again, a writer loses its claim so it can't publish what it planned for the old
 * release, and the written ones are returned to be rewritten, also one written while the
 * comparison ran.
 */
async function dropOldPlans({
  courseId,
  keptLessonIds,
  tx,
}: {
  courseId: string;
  keptLessonIds: string[] | null;
  tx: TransactionClient;
}): Promise<string[]> {
  const kept = keptLessonIds
    ? { id: { in: keptLessonIds } }
    : { contentStatus: "completed" as const };

  const old = { NOT: kept, homeChapter: { homeCourseId: courseId } };

  // A writer then claims a lesson before the move, and loses its claim here, or after it, and plans again.
  await tx.$queryRaw`
    SELECT lesson.id FROM library_lessons AS lesson
    JOIN library_chapters AS chapter ON chapter.id = lesson.home_chapter_id
    WHERE chapter.home_course_id = ${courseId}::uuid
    ORDER BY lesson.id FOR NO KEY UPDATE OF lesson
  `;

  await tx.lesson.updateMany({
    data: { contentStatus: "pending" },
    where: { ...old, contentStatus: "running" },
  });

  await tx.lesson.updateMany({
    data: { specStatus: "pending" },
    where: { ...old, NOT: [kept, CHALLENGE] },
  });

  const written = await tx.lesson.findMany({
    select: { id: true },
    where: { ...old, contentStatus: "completed" },
  });

  return written.map((lesson) => lesson.id);
}

async function replayAdvance(comparison: ReleaseComparisonResult): Promise<string[] | null> {
  const notice = await prisma.sourceChangeNotice.findFirst({
    include: { reviewFlags: { select: { id: true } } },
    where: { runId: comparison.provenance.runId, sourceId: comparison.page.sourceId },
  });

  return notice ? notice.reviewFlags.map((flag) => flag.id) : null;
}

/**
 * Internal workflow bridge, the update's last write. Moves a main course to `toReleaseId`, only if
 * it still teaches `fromReleaseId`, in the transaction that flags the lessons to rewrite for it
 * (`dropOldPlans`), so a rewrite reads the new release. The notice is the release's own, not
 * `createSourceChangeNotice`, which would flag every lesson citing the page, pinned courses'
 * included. Returns the flags; a retry after the commit finds them by the comparison's run. Null
 * when the course moved meanwhile.
 */
export async function advanceCourseRelease({
  comparison,
  courseId,
  fromReleaseId,
  toReleaseId,
}: {
  comparison: ReleaseComparisonResult | null;
  courseId: string;
  fromReleaseId: string | null;
  toReleaseId: string;
}): Promise<string[] | null> {
  const { language } = await prisma.course.findUniqueOrThrow({
    select: { language: true },
    where: { id: courseId },
  });

  const replay = comparison ? await replayAdvance(comparison) : null;

  const result =
    replay ??
    (await prisma.$transaction(async (tx) => {
      const { count } = await tx.course.updateMany({
        data: { productReleaseId: toReleaseId },
        where: { id: courseId, isPinned: false, productReleaseId: fromReleaseId },
      });

      if (count === 0) {
        return null;
      }

      const rewrites = await dropOldPlans({
        courseId,
        keptLessonIds: comparison?.keptLessonIds ?? null,
        tx,
      });

      if (!comparison) {
        return [];
      }

      const notice = await tx.sourceChangeNotice.create({
        data: {
          ...toProvenanceData(comparison.provenance),
          contentHash: comparison.page.contentHash,
          fields: ["release"],
          language,
          message: comparison.whatsNew?.offer ?? comparison.release,
          previousHash: comparison.page.contentHash,
          sourceId: comparison.page.sourceId,
        },
      });

      const flags = await tx.contentReviewFlag.createManyAndReturn({
        data: rewrites.map((lessonId) => ({ lessonId, noticeId: notice.id })),
        select: { id: true },
      });

      return flags.map((flag) => flag.id);
    }));

  revalidateCourseContent([getCourseCacheTag(courseId)]);
  return result;
}
