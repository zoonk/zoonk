import "server-only";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type CourseLevel, db, eq, tables } from "@zoonk/db";
import { getLanguageName } from "@zoonk/utils/languages";
import { type LibraryProvenance } from "../_utils/library-rows";
import { languageCourseId, readAdultLanguages } from "../courses/load-language-path";
import { toContentAnalytics } from "../generation/content-analytics";
import { readKept, saveWriting } from "../official-units/writing-rows";
import { findOrCreateLanguageCourse } from "./find-or-create-goal-course";
import { type CourseOutline, saveOutlineChapter } from "./save-outline-chapter";

export async function readSchoolLanguageLesson(id: string) {
  const lesson = await db.query.lessons.findFirst({
    columns: { language: true, stage: true, targetLanguage: true },
    where: { id, targetLanguage: { isNotNull: true }, visibility: "public" },
  });

  if (!lesson?.targetLanguage || (lesson.stage !== null && lesson.stage !== "youngTeens")) {
    return null;
  }

  const adult =
    lesson.stage === null
      ? await readAdultLanguages({ targetLanguage: lesson.targetLanguage })
      : null;

  return { courseId: languageCourseId(lesson.language, lesson.targetLanguage, adult) };
}

export type LanguageBand = {
  language: string;
  level: CourseLevel;
  otherLevelChapters: string[];
  stage: "youngTeens" | null;
  schoolId?: string;
  targetLanguage: string;
  writingId: string;
};
type Outline = { data: CourseOutline; provenance: LibraryProvenance };

export async function writeSchoolLanguageBand({
  language,
  level,
  otherLevelChapters,
  schoolId,
  stage,
  targetLanguage,
  writingId,
}: LanguageBand): Promise<Outline> {
  const ids = [writingId];
  const name = level;
  const kept = await readKept({ ids, name });

  if (kept) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this step writes the outline on this claim.
    return kept as Outline;
  }

  const { data, provenance } = await generateCourseOutline({
    analytics: toContentAnalytics({
      analytics: { schoolId, writingId },
      scope: { ownerId: null, teamId: null },
      workflowRunId: writingId,
    }),
    country: null,
    courseTitle: getLanguageName({ targetLanguage, userLanguage: language }),
    language,
    level,
    otherLevelChapters,
    readerStage: stage ?? undefined,
    targetLanguage,
  });

  const outline = { data, provenance: { ...provenance, generatedAt: new Date().toISOString() } };
  await saveWriting({ ids, part: { [name]: outline } });
  return outline;
}

export async function storeSchoolLanguageBand({
  input: { language, level, targetLanguage, writingId, stage },
  outline: { data, provenance },
}: {
  input: LanguageBand;
  outline: Outline;
}) {
  const readerStage = stage ?? undefined;

  const { id: courseId } = await findOrCreateLanguageCourse({
    language,
    provenance,
    readerStage,
    targetLanguage,
  });

  const scope = {
    generalGoal: null,
    language,
    ownerId: null,
    readerStage,
    targetLanguage,
    teamId: null,
  } as const;

  if (data.chapters.length === 0) {
    throw new Error("Empty language band");
  }

  for (const [position, chapter] of data.chapters.entries()) {
    const key = `classmates:${courseId}:${level}:${position}`;
    // oxlint-disable-next-line no-await-in-loop -- Each chapter takes its place after the one before it.
    await saveOutlineChapter({
      chapter,
      courseId,
      goalSkills: [],
      keys: { chapter: key, skill: (name) => `${key}:${name}` },
      level,
      position,
      provenance,
      scope,
      workflowRunId: writingId,
    });
  }

  if (level === "advanced") {
    await db
      .update(tables.courses)
      .set({ outlineStatus: "completed" })
      .where(eq(tables.courses.id, courseId));
  }

  return data.chapters.map((chapter) => chapter.title);
}
