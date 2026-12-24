import "server-only";
import { type Course, prisma } from "@zoonk/db";
import {
  type MaterialPage,
  type MaterialSource,
  formatMaterialOverview,
  selectMaterialPages,
  toMaterialPages,
} from "./material-pages";
import { materialSourceFields, toReadableMaterial } from "./readable-material";

const MAX_MATERIAL_SOURCES = 5;

async function findMaterial(goalIds: readonly string[]): Promise<MaterialSource[]> {
  if (goalIds.length === 0) {
    return [];
  }

  const sources = await prisma.source.findMany({
    orderBy: { createdAt: "asc" },
    select: materialSourceFields,
    take: MAX_MATERIAL_SOURCES,
    where: {
      OR: [{ readState: null }, { readState: { not: "owed" } }],
      goalSources: { some: { goalId: { in: [...goalIds] }, origin: "upload" } },
      hasReadableText: true,
    },
  });

  return toReadableMaterial(sources);
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export function loadGoalMaterial(goalId: string): Promise<MaterialSource[]> {
  return findMaterial([goalId]);
}

const MAX_COURSE_MATERIAL = 12_000;

/** Internal: the course must come from the outline workflow holding its claim. */
export async function findCourseMaterialGoalIds(
  course: Pick<Course, "id" | "userId" | "visibility">,
): Promise<string[]> {
  if (!course.userId || course.visibility !== "private") {
    return [];
  }

  const goals = await prisma.goal.findMany({
    select: { id: true },
    where: { primaryCourseId: course.id, userId: course.userId },
  });

  return goals.map((goal) => goal.id);
}

export async function loadCourseMaterial(
  course: Pick<Course, "id" | "userId" | "visibility">,
): Promise<string | null> {
  const pages = toMaterialPages(await findMaterial(await findCourseMaterialGoalIds(course)));

  return pages.length > 0
    ? formatMaterialOverview({ maxCharacters: MAX_COURSE_MATERIAL, pages })
    : null;
}

function standInGoalsFilter({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  return {
    plan: {
      graph: { array_contains: [{ courseIds: [courseId] }], path: ["skills"] },
      items: {
        some: {
          lessonId: null,
          skill: { lessons: { some: { lessonId } } },
          status: "todo" as const,
        },
      },
    },
  };
}

export function lessonGoalsFilter({
  chapterId,
  courseId,
  lessonId,
}: {
  chapterId: string | null;
  courseId: string | null;
  lessonId: string;
}) {
  return {
    OR: [
      { plan: { items: { some: { lessonId } } } },
      ...(chapterId ? [{ plan: { items: { some: { chapterId } } } }] : []),
      ...(courseId
        ? [{ primaryCourseId: courseId }, standInGoalsFilter({ courseId, lessonId })]
        : []),
    ],
  };
}

/** Internal: the lesson must come from the workflow holding its claim. */
export async function findLessonMaterialGoalIds(lessonId: string): Promise<string[]> {
  const lesson = await prisma.lesson.findUnique({
    select: { homeChapter: { select: { homeCourseId: true } }, homeChapterId: true, ownerId: true },
    where: { id: lessonId },
  });

  if (!lesson?.ownerId) {
    return [];
  }

  const goals = await prisma.goal.findMany({
    select: { id: true },
    where: {
      ...lessonGoalsFilter({
        chapterId: lesson.homeChapterId,
        courseId: lesson.homeChapter?.homeCourseId ?? null,
        lessonId,
      }),
      userId: lesson.ownerId,
    },
  });

  return goals.map((goal) => goal.id);
}

/** The file a school's own lesson was asked from, which only that school's lessons read. */
async function findOwnFile(lessonId: string): Promise<MaterialSource[]> {
  const lesson = await prisma.lesson.findFirst({
    select: { organizationId: true },
    where: { id: lessonId, organizationId: { not: null }, ownerId: null, visibility: "private" },
  });

  const sources = lesson
    ? await prisma.source.findMany({
        select: materialSourceFields,
        where: {
          kind: "upload",
          lessons: { some: { lessonId } },
          organizationId: lesson.organizationId,
          ownerId: null,
          visibility: "private",
        },
      })
    : [];

  return toReadableMaterial(sources);
}

async function loadLessonMaterial(lessonId: string): Promise<MaterialSource[]> {
  const [goals, own] = await Promise.all([
    findLessonMaterialGoalIds(lessonId).then((ids) => findMaterial(ids)),
    findOwnFile(lessonId),
  ]);

  return [...goals, ...own];
}

/** Internal: the lesson must come from the workflow holding its claim. */
export async function hasLessonMaterial(lessonId: string): Promise<boolean> {
  const material = await loadLessonMaterial(lessonId);
  return material.length > 0;
}

export async function loadLessonMaterialPages({
  lessonId,
  query,
}: {
  lessonId: string;
  query: string;
}): Promise<MaterialPage[]> {
  const material = await loadLessonMaterial(lessonId);
  return selectMaterialPages({ pages: toMaterialPages(material), query });
}
