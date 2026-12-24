import "server-only";
import { type Course, type Filter, and, jsonAt, or, prisma } from "@zoonk/db";
import {
  type MaterialPage,
  type MaterialSource,
  formatMaterialOverview,
  selectMaterialPages,
  toMaterialPages,
} from "./material-pages";
import { MATERIAL_SOURCE, toReadableMaterial } from "./readable-material";

const MAX_MATERIAL_SOURCES = 5;

async function findMaterial(goalIds: readonly string[]): Promise<MaterialSource[]> {
  if (goalIds.length === 0) {
    return [];
  }

  const sources = await prisma.orm.public.Source.where((source) =>
    and(
      or(source.readState.isNull(), source.readState.neq("owed")),
      source.goalSources.some((link) =>
        and(link.goalId.in([...goalIds]), link.origin.eq("upload")),
      ),
      source.hasReadableText.eq(true),
    ),
  )
    .orderBy((source) => source.createdAt.asc())
    .limit(MAX_MATERIAL_SOURCES)
    .select(...MATERIAL_SOURCE)
    .all();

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

  const goals = await prisma.orm.public.Goal.where({
    primaryCourseId: course.id,
    userId: course.userId,
  })
    .select("id")
    .all();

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

function standInGoalsFilter({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}): Filter<"Goal"> {
  return (goal) =>
    goal.plan.some((plan, tools) =>
      and(
        jsonAt(tools, plan.graph, ["skills"]).contains([{ courseIds: [courseId] }]),
        plan.items.some((item) =>
          and(
            item.lessonId.isNull(),
            item.skill.some((skill) => skill.lessons.some({ lessonId })),
            item.status.eq("todo"),
          ),
        ),
      ),
    );
}

export function lessonGoalsFilter({
  chapterId,
  courseId,
  lessonId,
}: {
  chapterId: string | null;
  courseId: string | null;
  lessonId: string;
}): Filter<"Goal"> {
  return (goal, tools) =>
    or(
      goal.plan.some((plan) => plan.items.some({ lessonId })),
      ...(chapterId ? [goal.plan.some((plan) => plan.items.some({ chapterId }))] : []),
      ...(courseId
        ? [
            goal.primaryCourseId.eq(courseId),
            standInGoalsFilter({ courseId, lessonId })(goal, tools),
          ]
        : []),
    );
}

/** Internal: the lesson must come from the workflow holding its claim. */
export async function findLessonMaterialGoalIds(lessonId: string): Promise<string[]> {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("homeChapterId", "ownerId")
    .include("homeChapter", (homeChapter) => homeChapter.select("homeCourseId"))
    .first();

  if (!lesson?.ownerId) {
    return [];
  }

  const goals = await prisma.orm.public.Goal.where(
    lessonGoalsFilter({
      chapterId: lesson.homeChapterId,
      courseId: lesson.homeChapter?.homeCourseId ?? null,
      lessonId,
    }),
  )
    .where({ userId: lesson.ownerId })
    .select("id")
    .all();

  return goals.map((goal) => goal.id);
}

async function loadLessonMaterial(lessonId: string): Promise<MaterialSource[]> {
  return findMaterial(await findLessonMaterialGoalIds(lessonId));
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
