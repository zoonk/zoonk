import { type FeedbackContentKind, or, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { stepsPlayableBy } from "../../library/lessons/lesson-versions";

type ContentProvenance = {
  model: string | null;
  promptVersion: string | null;
  runId: string | null;
};

/** `userId` is null for a visitor, who can only see public content. */
type LookupParams = { contentId: string; userId: string | null };

type ProvenanceLookup = (params: LookupParams) => Promise<ContentProvenance | null>;

const NO_PROVENANCE: ContentProvenance = { model: null, promptVersion: null, runId: null };

const PROVENANCE = ["model", "promptVersion", "runId"] as const;

async function findCourseProvenance({ contentId, userId }: LookupParams) {
  const course = await prisma.orm.public.Course.where({ id: contentId })
    .where((row) =>
      userId ? or(row.visibility.eq("public"), row.userId.eq(userId)) : row.visibility.eq("public"),
    )
    .first();

  return course ? { ...NO_PROVENANCE, runId: course.outlineRunId } : null;
}

async function findLessonQuestionProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return prisma.orm.public.LessonQuestion.where({ id: contentId })
    .where((question) => question.thread.some({ userId }))
    .select(...PROVENANCE)
    .first();
}

async function findPlanProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return prisma.orm.public.Plan.where({ id: contentId })
    .where((plan) => plan.goal.some({ userId }))
    .select(...PROVENANCE)
    .first();
}

async function findPlanChangeProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return prisma.orm.public.PlanChange.where({ id: contentId })
    .where((change) => change.plan.some((plan) => plan.goal.some({ userId })))
    .select(...PROVENANCE)
    .first();
}

const provenanceLookups: Record<FeedbackContentKind, ProvenanceLookup> = {
  answerExplanation: ({ contentId }) =>
    prisma.orm.public.AnswerExplanation.where({ id: contentId })
      .select(...PROVENANCE)
      .first(),
  chapter: ({ contentId, userId }) =>
    prisma.orm.public.Chapter.where({ id: contentId })
      .where(libraryRowsVisibleTo(userId))
      .select(...PROVENANCE)
      .first(),
  course: findCourseProvenance,
  item: ({ contentId }) =>
    prisma.orm.public.Item.where({ id: contentId })
      .select(...PROVENANCE)
      .first(),
  lesson: ({ contentId, userId }) =>
    prisma.orm.public.Lesson.where({ id: contentId })
      .where(libraryRowsVisibleTo(userId))
      .select(...PROVENANCE)
      .first(),
  lessonQuestion: findLessonQuestionProvenance,
  mediaAsset: ({ contentId }) =>
    prisma.orm.public.MediaAsset.where({ id: contentId })
      .select(...PROVENANCE)
      .first(),
  plan: findPlanProvenance,
  planChange: findPlanChangeProvenance,
  step: ({ contentId, userId }) =>
    prisma.orm.public.Step.where({ id: contentId })
      .where(stepsPlayableBy(userId))
      .select(...PROVENANCE)
      .first(),
};

/** Null means the content is absent or inaccessible to this viewer. */
export function findContentProvenance({
  contentId,
  contentKind,
  userId,
}: LookupParams & { contentKind: FeedbackContentKind }): Promise<ContentProvenance | null> {
  return provenanceLookups[contentKind]({ contentId, userId });
}
