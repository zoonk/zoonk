import { type FeedbackContentKind, type Filter, db } from "@zoonk/db";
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

const provenanceSelect = { columns: { model: true, promptVersion: true, runId: true } } as const;

async function findCourseProvenance({ contentId, userId }: LookupParams) {
  const visibleCourse: Filter<"courses"> = userId
    ? { OR: [{ visibility: "public" }, { userId }] }
    : { visibility: "public" };

  const course = await db.query.courses.findFirst({ where: { ...visibleCourse, id: contentId } });

  return course ? { ...NO_PROVENANCE, runId: course.outlineRunId } : null;
}

async function findLessonQuestionProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return db.query.lessonQuestions
    .findFirst({ ...provenanceSelect, where: { id: contentId, thread: { userId } } })
    .then((row) => row ?? null);
}

async function findPlanProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return db.query.plans
    .findFirst({ ...provenanceSelect, where: { goal: { userId }, id: contentId } })
    .then((row) => row ?? null);
}

async function findPlanChangeProvenance({ contentId, userId }: LookupParams) {
  if (!userId) {
    return null;
  }

  return db.query.planChanges
    .findFirst({ ...provenanceSelect, where: { id: contentId, plan: { goal: { userId } } } })
    .then((row) => row ?? null);
}

const provenanceLookups: Record<FeedbackContentKind, ProvenanceLookup> = {
  answerExplanation: ({ contentId }) =>
    db.query.answerExplanations
      .findFirst({ ...provenanceSelect, where: { id: contentId } })
      .then((row) => row ?? null),
  chapter: ({ contentId, userId }) =>
    db.query.chapters
      .findFirst({ ...provenanceSelect, where: { id: contentId, ...libraryRowsVisibleTo(userId) } })
      .then((row) => row ?? null),
  course: findCourseProvenance,
  item: ({ contentId }) =>
    db.query.items
      .findFirst({ ...provenanceSelect, where: { id: contentId } })
      .then((row) => row ?? null),
  lesson: ({ contentId, userId }) =>
    db.query.lessons
      .findFirst({ ...provenanceSelect, where: { id: contentId, ...libraryRowsVisibleTo(userId) } })
      .then((row) => row ?? null),
  lessonQuestion: findLessonQuestionProvenance,
  mediaAsset: ({ contentId }) =>
    db.query.mediaAssets
      .findFirst({ ...provenanceSelect, where: { id: contentId } })
      .then((row) => row ?? null),
  plan: findPlanProvenance,
  planChange: findPlanChangeProvenance,
  step: ({ contentId, userId }) =>
    db.query.steps
      .findFirst({ ...provenanceSelect, where: { id: contentId, ...stepsPlayableBy(userId) } })
      .then((row) => row ?? null),
};

/** Null means the content is absent or inaccessible to this viewer. */
export function findContentProvenance({
  contentId,
  contentKind,
  userId,
}: LookupParams & { contentKind: FeedbackContentKind }): Promise<ContentProvenance | null> {
  return provenanceLookups[contentKind]({ contentId, userId });
}
