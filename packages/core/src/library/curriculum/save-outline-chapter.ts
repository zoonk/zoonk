import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type CourseLevel, db, foundRow, matching, tables } from "@zoonk/db";
import { COURSE_ORGANIZATION_SELECT, getCourseContentOwner } from "../_utils/content-organization";
import { type LibraryProvenance } from "../_utils/library-rows";
import { attachChapterToCourse } from "../chapters/attach-course-chapter";
import { parseChapterTools } from "../chapters/chapter-tools";
import { createLibraryChapter } from "../chapters/create-library-chapter";
import { claimLibraryGeneration, finishLibraryGeneration } from "../claims/generation-claim";
import { type IdentityCourse } from "../identity/_utils/identity-requests";
import {
  type LibraryIdentityResolution,
  resolveLibraryIdentity,
} from "../identity/resolve-library-identity";
import { placeChapterLessons } from "../lessons/place-chapter-lessons";
import { createKeyedLessons } from "./create-keyed-lessons";
import {
  type CurriculumAnalytics,
  type CurriculumScope,
  type GoalSkillRef,
} from "./curriculum-scope";
import { resolveScopeLessons } from "./resolve-lesson-skills";

export type CourseOutline = Awaited<ReturnType<typeof generateCourseOutline>>["data"];
export type OutlineChapter = CourseOutline["chapters"][number];

/**
 * Identities for a chapter that's new with new skills, such as a release's What's new, so nothing
 * is matched against the library and a retry finds what an earlier try saved. Its lessons are named
 * by those skills and their literal titles.
 */
export type OutlineKeys = { chapter: string; skill: (name: string) => string };

type ChapterContext = {
  analytics?: CurriculumAnalytics;
  courseId: string;
  goalSkills: readonly GoalSkillRef[];
  keys?: OutlineKeys;
  level: CourseLevel;
  provenance: LibraryProvenance;
  scope: CurriculumScope;
  /** For identity calls a learner waits on. */
  serviceTier?: ServiceTier;
  workflowRunId: string;
};

/** `kept`: the chapter was already in the band, so it keeps its place there. */
export type SavedOutlineChapter = { chapterId: string; kept: boolean; lessonIds: string[] };

type OutlineContext = ChapterContext & { course: IdentityCourse };

function chapterIdentity({
  chapter,
  context,
}: {
  chapter: OutlineChapter;
  context: OutlineContext;
}) {
  const { analytics, course, level, scope, serviceTier } = context;

  return {
    analytics,
    request: {
      audience: scope.audience,
      course,
      description: chapter.description,
      goal: scope.generalGoal,
      kind: "chapter" as const,
      language: scope.language,
      level,
      objectives: chapter.objectives,
      ownerId: scope.ownerId,
      targetLanguage: scope.targetLanguage,
      title: chapter.title,
    },
    serviceTier,
  };
}

async function resolveChapter({
  chapter,
  context,
  resolution,
}: {
  chapter: OutlineChapter;
  context: OutlineContext;
  resolution:
    | Pick<Extract<LibraryIdentityResolution, { kind: "generate" }>, "identityKey" | "kind">
    | Extract<LibraryIdentityResolution, { kind: "existing" }>;
}) {
  const { course, level, scope, provenance } = context;

  if (resolution.kind === "existing") {
    return resolution.id;
  }

  const created = await createLibraryChapter({
    description: chapter.description,
    homeCourseId: course.id,
    identityKey: resolution.identityKey,
    language: scope.language,
    level,
    objectives: chapter.objectives,
    ownerId: scope.ownerId,
    provenance,
    targetLanguage: scope.targetLanguage,
    title: chapter.title,
  });

  return created.chapter.id;
}

function chapterLessons({
  chapter,
  chapterId,
  context,
}: {
  chapter: OutlineChapter;
  chapterId: string;
  context: OutlineContext;
}) {
  return {
    ...context,
    homeChapterId: chapterId,
    lessons: chapter.lessons.map((lesson) => ({
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      skills: lesson.skills.map((name) => ({
        description: lesson.canDo || lesson.description,
        name,
      })),
      title: lesson.title,
    })),
  };
}

async function writeChapterLessons({
  lessonIds,
  chapter,
  chapterId,
}: {
  chapter: OutlineChapter;
  chapterId: string;
  lessonIds: (string | null)[];
}): Promise<void> {
  const placed = [...new Set(lessonIds.filter((id) => id !== null))];

  await placeChapterLessons({
    chapterId,
    lessonIds: placed,
    tools: parseChapterTools(chapter.tools),
  });
}

function getChapterGoalSkillIds({
  chapter,
  goalSkills,
}: {
  chapter: OutlineChapter;
  goalSkills: readonly GoalSkillRef[];
}): string[] {
  return goalSkills
    .filter((skill) => chapter.skillKeys.includes(skill.key))
    .map((skill) => skill.id);
}

function getChapterArea({
  chapter,
  goalSkills,
}: {
  chapter: OutlineChapter;
  goalSkills: readonly GoalSkillRef[];
}): string | null {
  const areas = new Set(
    chapter.skillKeys.map((key) => goalSkills.find((skill) => skill.key === key)?.area ?? null),
  );

  return areas.size === 1 ? [...areas][0] || null : null;
}

type ChapterInput = ChapterContext & { chapter: OutlineChapter; position: number };

export async function planOutlineChapter({ chapter, position, ...chapterContext }: ChapterInput) {
  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { ...COURSE_ORGANIZATION_SELECT.columns, id: true, title: true, visibility: true },
      where: { id: chapterContext.courseId },
      with: { ...COURSE_ORGANIZATION_SELECT.with },
    }),
  );

  const context = {
    ...chapterContext,
    course: { contentOwner: getCourseContentOwner(course), id: course.id, title: course.title },
  };

  return { chapter, context, identity: chapterIdentity({ chapter, context }), position };
}

/**
 * A chapter whose lessons were all set aside teaches nothing, so an outline that names it again
 * writes it new lessons. Whether this run holds it now.
 */
async function reopenEmptiedChapter({
  chapterId,
  workflowRunId,
}: {
  chapterId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const { rowCount } = await db
    .update(tables.chapters)
    .set({ outlineRunId: workflowRunId, outlineStatus: "running" })
    .where(
      matching.chapters({
        NOT: { lessons: { lesson: { setAsideAt: { isNull: true } } } },
        id: chapterId,
        lessons: true,
        outlineStatus: "completed",
      }),
    );

  return Boolean(rowCount);
}

export async function attachOutlineChapter({
  plan: { chapter, context, position },
  resolution,
}: {
  plan: Awaited<ReturnType<typeof planOutlineChapter>>;
  resolution: Parameters<typeof resolveChapter>[0]["resolution"];
}) {
  const chapterId = await resolveChapter({ chapter, context, resolution });

  const { kept } = await attachChapterToCourse({
    area: getChapterArea({ chapter, goalSkills: context.goalSkills }),
    chapterId,
    courseId: context.courseId,
    level: context.level,
    position,
    skillIds: getChapterGoalSkillIds({ chapter, goalSkills: context.goalSkills }),
  });

  const claim = await claimLibraryGeneration({
    id: chapterId,
    target: "chapterOutline",
    workflowRunId: context.workflowRunId,
  });

  const { workflowRunId } = context;

  const isOurs =
    claim === "claimed" ||
    (claim === "completed" && (await reopenEmptiedChapter({ chapterId, workflowRunId })));

  return {
    chapterId,
    kept,
    lessons: isOurs ? chapterLessons({ chapter, chapterId, context }) : null,
  };
}

export async function finishOutlineChapter({
  plan: { chapter, context },
  chapterId,
  kept,
  lessonIds,
}: {
  plan: Awaited<ReturnType<typeof planOutlineChapter>>;
  chapterId: string;
  kept: boolean;
  lessonIds: (string | null)[] | null;
}): Promise<SavedOutlineChapter> {
  if (lessonIds) {
    await writeChapterLessons({ chapter, chapterId, lessonIds });

    await finishLibraryGeneration({
      id: chapterId,
      status: "completed",
      target: "chapterOutline",
      workflowRunId: context.workflowRunId,
    });
  }

  const lessons = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    orderBy: { position: "asc" },
    where: { chapterId },
  });

  return { chapterId, kept, lessonIds: lessons.map((lesson) => lesson.lessonId) };
}

/** A chapter with no lessons leaves the course it was just added to, so its level is written again. */
export async function releaseFailedChapter({
  chapterId,
  courseId,
  kept,
  workflowRunId,
}: {
  chapterId: string;
  courseId: string;
  kept: boolean;
  workflowRunId: string;
}): Promise<void> {
  const released = await finishLibraryGeneration({
    id: chapterId,
    status: "failed",
    target: "chapterOutline",
    workflowRunId,
  });

  if (released && !kept) {
    await db.delete(tables.courseChapters).where(matching.courseChapters({ chapterId, courseId }));
  }
}

export async function saveOutlineChapter(input: ChapterInput): Promise<SavedOutlineChapter> {
  const plan = await planOutlineChapter(input);
  const { keys, workflowRunId } = input;

  const resolution = keys
    ? { identityKey: keys.chapter, kind: "generate" as const }
    : await resolveLibraryIdentity(plan.identity);

  const { chapterId, kept, lessons } = await attachOutlineChapter({ plan, resolution });

  if (!lessons) {
    return finishOutlineChapter({ chapterId, kept, lessonIds: null, plan });
  }

  try {
    const lessonIds = keys
      ? await createKeyedLessons({ chapter: input.chapter, chapterId, context: plan.context, keys })
      : await resolveScopeLessons(lessons);

    return await finishOutlineChapter({ chapterId, kept, lessonIds, plan });
  } catch (error) {
    await releaseFailedChapter({ chapterId, courseId: input.courseId, kept, workflowRunId });

    throw error;
  }
}
