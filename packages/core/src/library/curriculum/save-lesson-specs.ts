import "server-only";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import {
  type CourseLevel,
  type Filter,
  type TransactionClient,
  db,
  eq,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { getLessonRoom } from "../../brands/written-courses/written-chapter";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { retitleLessonPlanItems } from "../../plans/_utils/retitle-lesson-plan-items";
import {
  COURSE_ORGANIZATION_SELECT,
  type ContentOwner,
  getContentOwner,
  getCourseContentOwner,
} from "../_utils/content-organization";
import { type LibraryProvenance } from "../_utils/library-rows";
import { getChapterCacheTags, getLessonOutlineCacheTags } from "../chapters/chapter-cache-tags";
import { type IdentityCourse } from "../identity/_utils/identity-requests";
import { dropLessonCover } from "../lessons/owed-covers";
import { lockChapterLessons } from "../lessons/place-chapter-lessons";
import { type CurriculumAnalytics, type CurriculumScope } from "./curriculum-scope";
import { resolveScopeLessons } from "./resolve-lesson-skills";

const POSITION_OFFSET = 1_000_000;

export type SavedLessonSpecs = { status: "notClaimed" } | { lessonIds: string[]; status: "saved" };

class SpecClaimLostError extends Error {
  override name = "SpecClaimLostError";
}

type SplitContext = {
  analytics?: CurriculumAnalytics;
  contentOwner: ContentOwner;
  course: IdentityCourse | null;
  homeChapterId: string | null;
  level: CourseLevel;
  provenance: LibraryProvenance;
  scope: CurriculumScope;
  workflowRunId: string;
};

/** Marks a plan that names numbered provisions only from the official text it was given. */
export const SOURCED_PLAN_KEY = "sourcedProvisions";

/**
 * A plan keeps when it was planned, so a one-time reset after a planner change can plan again only
 * the lessons planned before it.
 */
function toSpecData(spec: LessonSpec) {
  return {
    canDo: spec.canDo,
    estimatedMinutes: spec.estimatedMinutes,
    spec: { ...spec, [SOURCED_PLAN_KEY]: true, plannedAt: new Date().toISOString() },
  };
}

/**
 * The plan names what the lesson teaches: a split moves part of the outline's topic to new lessons,
 * and a follow-up starts with the topic as a placeholder.
 */
function toLessonData(spec: LessonSpec) {
  return {
    ...toSpecData(spec),
    description: spec.description,
    normalizedTitle: normalizeString(spec.title),
    title: spec.title,
  };
}

function planSplitLessons({
  context,
  specs,
}: {
  context: SplitContext;
  specs: readonly LessonSpec[];
}): Parameters<typeof resolveScopeLessons>[0] {
  return {
    ...context,
    goalSkills: [],
    lessons: specs.map((spec) => ({
      ...toSpecData(spec),
      description: spec.description,
      skills: spec.skills.map((skill) => ({ description: skill.description, name: skill.name })),
      specRunId: context.workflowRunId,
      // The lesson's save completes it, only while its run still holds the lesson's claim.
      specStatus: "pending",
      title: spec.title,
    })),
  };
}

async function placeAfter({
  chapterId,
  lessonId,
  splitIds,
  tx,
}: {
  chapterId: string;
  lessonId: string;
  splitIds: readonly string[];
  tx: TransactionClient;
}): Promise<void> {
  const placements = await tx.query.chapterLessons.findMany({
    columns: { lessonId: true },
    orderBy: { position: "asc" },
    where: { chapterId },
  });

  const current = placements
    .map((placement) => placement.lessonId)
    .filter((id) => !splitIds.includes(id));

  const index = current.indexOf(lessonId);
  const order = [...current.slice(0, index + 1), ...splitIds, ...current.slice(index + 1)];

  await tx
    .update(tables.chapterLessons)
    .set({ position: sql`${tables.chapterLessons.position} + ${POSITION_OFFSET}` })
    .where(eq(tables.chapterLessons.chapterId, chapterId));

  await tx.execute(sql`
    INSERT INTO chapter_lessons (chapter_id, lesson_id, position)
    SELECT ${chapterId}::uuid, ordered.lesson_id, (ordered.position - 1)::int
    FROM unnest(${sql.param(order)}::uuid[]) WITH ORDINALITY AS ordered(lesson_id, position)
    ON CONFLICT (chapter_id, lesson_id) DO UPDATE SET position = EXCLUDED.position
  `);
}

/** A lesson split from another reads the laws it was planned from; a reused lesson keeps its own. */
async function copyLessonSources(
  tx: TransactionClient,
  { lessonId, splitIds }: { lessonId: string; splitIds: readonly string[] },
): Promise<void> {
  if (splitIds.length === 0) {
    return;
  }

  const links = await tx.query.lessonSources.findMany({
    columns: { articles: true, searchTerms: true, sourceId: true },
    where: { lessonId },
  });

  const rows = splitIds.flatMap((splitId) => links.map((link) => ({ ...link, lessonId: splitId })));

  if (rows.length > 0) {
    await tx.insert(tables.lessonSources).values(rows).onConflictDoNothing();
  }
}

/** Internal workflow bridge: the caller must hold the lesson's spec claim. */
export async function planLessonSplits({
  analytics,
  homeChapterId,
  lessonId,
  provenance,
  scope,
  specs,
  workflowRunId,
}: Omit<SplitContext, "contentOwner" | "course" | "level"> & {
  lessonId: string;
  specs: readonly LessonSpec[];
}) {
  const [first, ...asked] = specs;

  const lesson = await db.query.lessons.findFirst({
    columns: { level: true, organizationId: true, ownerId: true, visibility: true },
    where: { id: lessonId },
    with: {
      homeChapter: {
        columns: { identityKey: true },
        with: {
          homeCourse: {
            columns: {
              ...COURSE_ORGANIZATION_SELECT.columns,
              id: true,
              title: true,
              visibility: true,
            },
            with: { ...COURSE_ORGANIZATION_SELECT.with },
          },
          lessons: { columns: { lessonId: true } },
        },
      },
    },
  });

  if (!first || !lesson) {
    return null;
  }

  const { homeChapter } = lesson;
  const course = homeChapter?.homeCourse;

  const room =
    homeChapter && getLessonRoom({ chapter: homeChapter, lessonCount: homeChapter.lessons.length });

  const splits = asked.slice(0, room ?? undefined);

  const context = {
    analytics,
    contentOwner: getContentOwner(lesson),
    course: course
      ? { contentOwner: getCourseContentOwner(course), id: course.id, title: course.title }
      : null,
    homeChapterId,
    level: lesson.level,
    provenance,
    scope,
    workflowRunId,
  };

  return {
    first,
    homeChapterId,
    lessonId,
    splits: planSplitLessons({ context, specs: splits }),
    workflowRunId,
  };
}

export async function saveLessonSpecs(
  input: Parameters<typeof planLessonSplits>[0],
): Promise<SavedLessonSpecs> {
  const plan = await planLessonSplits(input);

  if (!plan) {
    return { status: "notClaimed" };
  }

  return storeLessonSpecs({ ...plan, splitIds: await resolveScopeLessons(plan.splits) });
}

export async function storeLessonSpecs({
  first,
  lessonId,
  workflowRunId,
  homeChapterId,
  splitIds,
}: Omit<NonNullable<Awaited<ReturnType<typeof planLessonSplits>>>, "splits"> & {
  splitIds: (string | null)[];
}): Promise<SavedLessonSpecs> {
  const placedIds = [
    ...new Set(splitIds.filter((id): id is string => id !== null && id !== lessonId)),
  ];

  const splitChapterId = homeChapterId && placedIds.length > 0 ? homeChapterId : null;

  const claim = {
    id: lessonId,
    specRunId: workflowRunId,
    specStatus: "running",
  } satisfies Filter<"lessons">;

  const { error } = await safeAsync(() =>
    db.transaction(async (tx) => {
      if ((await tx.$count(tables.lessons, matching.lessons(claim))) === 0) {
        throw new SpecClaimLostError();
      }

      const created = {
        id: { in: [...placedIds] },
        specRunId: workflowRunId,
        specStatus: "pending",
      } satisfies Filter<"lessons">;

      const createdSplits =
        placedIds.length > 0
          ? await tx.query.lessons.findMany({ columns: { id: true }, where: created })
          : [];

      await copyLessonSources(tx, { lessonId, splitIds: createdSplits.map((split) => split.id) });

      await tx
        .update(tables.lessons)
        .set({ specStatus: "completed" })
        .where(matching.lessons(created));

      if (splitChapterId) {
        await lockChapterLessons(tx, splitChapterId);
        await placeAfter({ chapterId: splitChapterId, lessonId, splitIds: placedIds, tx });
      }

      const planned = toLessonData(first);

      // Its cover stays true to the same lesson described in other words. A company's keeps its cover
      // through every edit of theirs, so one planned after it had screens gets a new one.
      const outgrowsCover =
        (await tx.$count(
          tables.lessons,
          matching.lessons({
            ...claim,
            OR: [
              { normalizedTitle: { ne: planned.normalizedTitle } },
              { organizationId: { isNotNull: true }, steps: { staged: false } },
            ],
          }),
        )) > 0;

      const updated = await tx
        .update(tables.lessons)
        .set({ ...planned, specStatus: "completed" })
        .where(matching.lessons(claim));

      if (!updated.rowCount) {
        throw new SpecClaimLostError();
      }

      if (outgrowsCover) {
        await dropLessonCover(tx, lessonId);
      }

      await retitleLessonPlanItems(tx, { lessonId, title: first.title });
    }),
  );

  if (error instanceof SpecClaimLostError) {
    return { status: "notClaimed" };
  }

  if (error) {
    throw error;
  }

  revalidateCourseContent([
    getLibraryLessonCacheTag(lessonId),
    ...(await getLessonOutlineCacheTags(lessonId)),
    ...(splitChapterId ? await getChapterCacheTags(splitChapterId) : []),
  ]);

  return { lessonIds: [lessonId, ...placedIds], status: "saved" };
}
