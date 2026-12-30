import "server-only";
import { db, foundRow, inArray, matching, sql, tables } from "@zoonk/db";
import { createLibraryChapter } from "../../chapters/create-library-chapter";
import { claimLibraryGeneration } from "../../claims/generation-claim";
import { isReadingLesson } from "../../language/reading/reading-lesson-identity";
import { toNameKey } from "../../products/product-keys";
import { createSkill } from "../../skills/create-skill";
import { type OutlineProvenance } from "../band-outline";
import { createKeyedLessons } from "../create-keyed-lessons";
import {
  type OutlineChapter,
  finishOutlineChapter,
  planOutlineChapter,
} from "../save-outline-chapter";
import { type BandRewrite } from "./band-inputs";
import { type NewBandChapter } from "./replace-band";

const KEY_PREFIX = "language-band:";

type Saving = { provenance: OutlineProvenance; rewrite: BandRewrite; workflowRunId: string };

async function saveChapter({
  chapter,
  position,
  provenance,
  rewrite: { courseId, level, scope },
  workflowRunId,
}: Saving & { chapter: OutlineChapter; position: number }): Promise<NewBandChapter> {
  const plan = await planOutlineChapter({
    chapter,
    courseId,
    goalSkills: [],
    level,
    position,
    provenance,
    scope,
    workflowRunId,
  });

  // Keyed by the run, so nothing is matched against the chapters it replaces and a retry finds its own.
  const key = `${KEY_PREFIX}${courseId}:${level}:${workflowRunId}`;

  const { chapter: saved } = await createLibraryChapter({
    description: chapter.description,
    homeCourseId: courseId,
    identityKey: `${key}:${position}`,
    language: scope.language,
    level,
    objectives: chapter.objectives,
    ownerId: null,
    provenance,
    targetLanguage: scope.targetLanguage,
    title: chapter.title,
  });

  const { skill } = await createSkill({
    description: chapter.description,
    example: null,
    identityKey: `${key}:${position}:situation`,
    language: scope.language,
    level,
    name: chapter.title,
    ownerId: null,
    provenance,
    targetLanguage: scope.targetLanguage,
    teamId: null,
  });

  await db
    .insert(tables.chapterSkills)
    .values({ chapterId: saved.id, skillId: skill.id })
    .onConflictDoNothing();

  await claimLibraryGeneration({ id: saved.id, target: "chapterOutline", workflowRunId });

  const { lessonIds } = await finishOutlineChapter({
    chapterId: saved.id,
    kept: false,
    lessonIds: await createKeyedLessons({
      chapter,
      chapterId: saved.id,
      context: plan.context,
      keys: { chapter: `${key}:${position}`, skill: (name) => `${key}:${toNameKey(name)}` },
    }),
    plan,
  });

  const lessons = await db.query.lessons.findMany({
    columns: { id: true, identityKey: true, title: true },
    where: { id: { in: [...lessonIds] } },
  });

  const inOrder = lessonIds.flatMap((id) => lessons.find((lesson) => lesson.id === id) ?? []);
  const reading = inOrder.find((lesson) => isReadingLesson(lesson));

  return {
    chapterId: saved.id,
    lessons: inOrder
      .filter((lesson) => !isReadingLesson(lesson))
      .map(({ id, title }) => ({ id, title })),
    reading: reading ? { id: reading.id, title: reading.title } : null,
    skillId: skill.id,
    title: chapter.title,
  };
}

/**
 * Saves the band's new chapters out of the course: nobody sees one until all of them are placed.
 */
export async function saveBand({
  chapters,
  ...saving
}: Saving & { chapters: readonly OutlineChapter[] }): Promise<NewBandChapter[]> {
  const saved: NewBandChapter[] = [];

  for (const [position, chapter] of chapters.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- Chapters of one course pick their addresses in turn.
    saved.push(await saveChapter({ ...saving, chapter, position }));
  }

  return saved;
}

/**
 * Deletes what runs that stopped before placing a band had saved for this course. The caller holds
 * the course's outline claim, so none of them is still working.
 */
export async function deleteUnplacedBands(courseId: string): Promise<void> {
  const course = foundRow(
    await db.query.courses.findFirst({ columns: { id: true }, where: { id: courseId } }),
  );

  await db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string }>(sql`
      SELECT ch.id FROM library_chapters ch
      WHERE ch.home_course_id = ${course.id}::uuid
        AND starts_with(ch.identity_key, ${`${KEY_PREFIX}${course.id}:`})
        AND NOT EXISTS (SELECT 1 FROM course_chapters cc WHERE cc.chapter_id = ch.id)
        AND NOT EXISTS (SELECT 1 FROM plan_items i WHERE i.chapter_id = ch.id)
    `);

    const chapterIds = rows.map((row) => row.id);

    if (chapterIds.length > 0) {
      // A script's reading lesson is every course's of the language, so one another chapter has stays.
      await tx
        .delete(tables.lessons)
        .where(
          matching.lessons({
            NOT: { chapters: { chapterId: { notIn: chapterIds } } },
            homeChapterId: { in: chapterIds },
          }),
        );

      await tx.delete(tables.chapters).where(inArray(tables.chapters.id, chapterIds));
    }
  });
}
