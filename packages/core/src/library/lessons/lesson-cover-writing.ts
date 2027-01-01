import "server-only";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { db, sql } from "@zoonk/db";
import { settleHold } from "../../brands/billing/charges";
import { holdBoundedCompanyWork } from "../../brands/billing/hold-company-work";
import { claimGuestShare } from "../../entitlements/_utils/guest-spend-budget";
import { findCourseWithoutPicture, giveCoursePicture } from "../../teams/pictures/course-picture";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { findDrawnIcons } from "../icons/drawn-icons";
import { MAX_COVER_ATTEMPTS, OWES_COVER } from "./owed-covers";

/** One chapter's call, measured on real chapters and rounded up. */
const CHAPTER_COVERS_MICROS = 40_000;

/** Null when nothing is owed, the tries ran out, or the guest has to sign up first. */
async function claimAttempt({
  chapterId,
  guestId,
}: {
  chapterId: string;
  guestId: string | null;
}): Promise<number | null> {
  return db.transaction(async (tx) => {
    const { rows: owing } = await tx.execute<{ id: string }>(sql`
      SELECT chapter.id FROM library_chapters chapter
      WHERE chapter.id = ${chapterId}::uuid AND chapter.cover_attempts < ${MAX_COVER_ATTEMPTS}
        AND EXISTS (
          SELECT 1 FROM chapter_lessons placed
          JOIN library_lessons lesson ON lesson.id = placed.lesson_id
          WHERE placed.chapter_id = chapter.id AND ${OWES_COVER}
        )
      FOR NO KEY UPDATE OF chapter
    `);

    const isAdmitted =
      owing.length > 0 &&
      (!guestId ||
        (await claimGuestShare({
          costMicros: CHAPTER_COVERS_MICROS,
          transaction: tx,
          userId: guestId,
        })));

    if (!isAdmitted) {
      return null;
    }

    const { rows } = await tx.execute<{ attempt: number }>(sql`
      UPDATE library_chapters SET cover_attempts = cover_attempts + 1
      WHERE id = ${chapterId}::uuid RETURNING cover_attempts AS attempt
    `);

    return rows[0]?.attempt ?? null;
  });
}

type ChapterLessonRow = {
  description: string;
  id: string;
  owed: boolean;
  picture: string | null;
  setTitle: string | null;
  title: string;
};

async function readChapter(chapterId: string) {
  const [chapter, { rows: lessons }] = await Promise.all([
    db.query.chapters.findFirst({
      columns: {
        language: true,
        organizationId: true,
        targetLanguage: true,
        title: true,
        visibility: true,
      },
      where: { id: chapterId },
      with: {
        homeCourse: { columns: { audience: true, country: true, id: true, title: true } },
        organization: { columns: { kind: true } },
      },
    }),
    db.execute<ChapterLessonRow>(sql`
      SELECT lesson.id, lesson.title, lesson.description, lesson.set_title AS "setTitle",
        icon.name AS picture, (${OWES_COVER}) AS owed
      FROM chapter_lessons placed
      JOIN library_chapters chapter ON chapter.id = placed.chapter_id
      JOIN library_lessons lesson ON lesson.id = placed.lesson_id
      LEFT JOIN lesson_icons icon ON icon.id = lesson.icon_id
      WHERE placed.chapter_id = ${chapterId}::uuid AND lesson.set_aside_at IS NULL
      ORDER BY placed.position, lesson.id
    `),
  ]);

  return chapter && { ...chapter, lessons };
}

export type ChapterCovers = {
  attempt: number;
  chapterId: string;
  /** The picture of the company's course the chapter is from, while it has none. */
  coursePicture: { courseId: string; iconId: string } | null;
  covers: {
    iconId: string | null;
    lessonId: string;
    line: string;
    setTitle: string | null;
    /** The one its cover was written for. */
    title: string;
  }[];
};

/**
 * Internal workflow bridge, the first of a chapter's two covers steps, and the one that pays: a
 * company for its own chapter while its plan is live, Zoonk for the rest and for what a guest is
 * about to see. The caller holds the chapter's run token. Null when there's nothing to write.
 */
export async function draftChapterCovers({
  analytics,
  chapterId,
  guestId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  chapterId: string;
  /** The guest whose day pays for it. */
  guestId: string | null;
  workflowRunId: string;
}): Promise<ChapterCovers | null> {
  const attempt = await claimAttempt({ chapterId, guestId });

  if (attempt === null) {
    return null;
  }

  const [chapter, drawn] = await Promise.all([
    readChapter(chapterId),
    findDrawnIcons(LIBRARY_PICTURES),
  ]);

  if (!chapter?.lessons.some((lesson) => lesson.owed)) {
    return null;
  }

  const { homeCourse, language, lessons, organizationId, targetLanguage, title, visibility } =
    chapter;

  const teamCourseId =
    organizationId && homeCourse ? await findCourseWithoutPicture(homeCourse.id) : null;

  // Naming a course in Teams is on us, its pictures included.
  const holdId =
    organizationId && !guestId && chapter.organization?.kind !== "teams"
      ? await holdBoundedCompanyWork({
          costMicros: CHAPTER_COVERS_MICROS,
          id: `covers:${workflowRunId}:${attempt}`,
          organizationId,
        })
      : null;

  const { coursePicture, data } = await generateLessonCovers({
    analytics: toContentAnalytics({
      analytics: { ...analytics, ...(holdId && { holdId }) },
      scope: { visibility },
      workflowRunId,
    }),
    chapterTitle: title,
    country: homeCourse?.country ?? null,
    courseTitle: homeCourse?.title ?? title,
    drawn: new Set(drawn.keys()),
    forTeam: teamCourseId !== null,
    language,
    lessons: lessons.map(({ owed, picture, setTitle, ...lesson }) => ({
      ...lesson,
      ...(!owed && { cover: { picture, setTitle } }),
    })),
    practitioner: homeCourse?.audience === "practitioner",
    targetLanguage,
  }).finally(() => holdId && settleHold(holdId));

  const courseIconId = drawn.get(coursePicture ?? "");

  return {
    attempt,
    chapterId,
    coursePicture:
      teamCourseId && courseIconId ? { courseId: teamCourseId, iconId: courseIconId } : null,
    covers: lessons.flatMap((lesson, index) => {
      const cover = data[index];

      return lesson.owed && cover
        ? [
            {
              iconId: drawn.get(cover.picture ?? "") ?? null,
              lessonId: lesson.id,
              line: cover.line,
              setTitle: cover.setTitle,
              title: lesson.title,
            },
          ]
        : [];
    }),
  };
}

/**
 * Internal workflow bridge, the second step. A lesson renamed meanwhile still owes its cover, and so
 * does the whole chapter when staff changed one of its lessons, which starts its tries over. A try
 * that left one out still counts, so renaming a lesson each time never keeps Zoonk paying. Raw, so
 * `updatedAt` stays: it tells clients the lesson itself changed.
 */
export async function saveChapterCovers({
  attempt,
  chapterId,
  coursePicture,
  covers,
}: ChapterCovers): Promise<"changed" | "written"> {
  return db.transaction(async (tx) => {
    const { rowCount: isCurrent } = await tx.execute<never>(sql`
      SELECT 1 FROM library_chapters
      WHERE id = ${chapterId}::uuid AND cover_attempts = ${attempt}
      FOR NO KEY UPDATE
    `);

    if (!isCurrent) {
      return "changed";
    }

    if (coursePicture) {
      await giveCoursePicture(tx, coursePicture);
    }

    const { rowCount: saved } = await tx.execute<never>(sql`
      UPDATE library_lessons lesson
      SET cover_line = cover.line, icon_id = cover."iconId", set_title = cover."setTitle"
      FROM jsonb_to_recordset(${JSON.stringify(covers)}::jsonb)
        AS cover("iconId" uuid, "lessonId" uuid, line text, "setTitle" text, title text)
      WHERE lesson.id = cover."lessonId" AND lesson.title = cover.title
        AND lesson.cover_line IS NULL
    `);

    if (saved === covers.length) {
      await tx.execute<never>(sql`
        UPDATE library_chapters SET cover_attempts = 0 WHERE id = ${chapterId}::uuid
      `);
    }

    return "written";
  });
}
