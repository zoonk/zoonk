import "server-only";
import { type Goal, type LessonQuestionThread, and, not, or, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { HANDED_IN } from "../../exams/mocks/_utils/handed-in-mock";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { opensHere } from "../../library/_utils/opens-here";
import { itemsReadableBy } from "../../library/items/question-bank";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type PathSyllabusView } from "../../view-models/syllabus/syllabus-contract";
import { type TutorTarget } from "../contract";
import { type CallSubject } from "./call-subject";
import { type LibraryQuestionLesson, getLessonQuestionAccess } from "./question-access";

export type TutorSubject =
  | CallSubject
  | { chapterId: string; kind: "chapter"; language: string; targetLanguage: string | null }
  | { conversationId: string; goal: Goal; kind: "plan"; language: string }
  | { item: { id: string; language: string }; kind: "item"; language: string }
  | {
      goal: Goal;
      kind: "subject";
      language: string;
      syllabusSubject: PathSyllabusView["subjects"][number];
    }
  | {
      blockId: string | null;
      goalId: string | null;
      kind: "mock";
      language: string;
      mockExamId: string;
    }
  | { kind: "lesson"; language: string; lesson: LibraryQuestionLesson };

/** Thread lookup uses mock id because its original session block may have been deleted. */
type SubjectLookup = TutorTarget | { kind: "mock"; mockExamId: string };

type SubjectAccess = { status: "notFound" } | { status: "ready"; subject: TutorSubject };

const NOT_FOUND = { status: "notFound" } as const;

function toAccess(subject: TutorSubject | null): SubjectAccess {
  return subject ? { status: "ready", subject } : NOT_FOUND;
}

async function findLessonSubject({
  learner,
  lessonId,
}: {
  learner: LearnerScope;
  lessonId: string;
}) {
  const access = await getLessonQuestionAccess({ lessonId, userId: learner.userId });

  return access.status === "ready" && (await opensHere(learner, { id: lessonId, kind: "lesson" }))
    ? toAccess({ kind: "lesson", language: access.lesson.language, lesson: access.lesson })
    : NOT_FOUND;
}

async function findChapterSubject({
  chapterId,
  learner,
}: {
  chapterId: string;
  learner: LearnerScope;
}) {
  const chapter = await prisma.orm.public.Chapter.where(libraryRowsVisibleTo(learner.userId))
    .where({ id: chapterId })
    .select("id", "language", "targetLanguage")
    .first();

  if (!chapter || !(await opensHere(learner, { id: chapter.id, kind: "chapter" }))) {
    return NOT_FOUND;
  }

  return toAccess({
    chapterId: chapter.id,
    kind: "chapter",
    language: chapter.language,
    targetLanguage: chapter.targetLanguage,
  });
}

async function findPlanSubject({
  conversationId,
  goalId,
  learner,
}: Extract<TutorTarget, { kind: "plan" }> & { learner: LearnerScope }) {
  if (!isUuid(conversationId)) {
    return NOT_FOUND;
  }

  const goal = await prisma.orm.public.Goal.where(goalsOf(learner)).where({ id: goalId }).first();
  return toAccess(goal && { conversationId, goal, kind: "plan", language: goal.language });
}

async function findSyllabusSubject({
  goalId,
  learner,
  subjectKey,
}: {
  goalId: string;
  learner: LearnerScope;
  subjectKey: string;
}) {
  const { getPathSyllabusView } = await import("../../view-models/syllabus/get-syllabus-view");

  const [goal, syllabus] = await Promise.all([
    prisma.orm.public.Goal.where(goalsOf(learner)).where({ id: goalId }).first(),
    getPathSyllabusView({ goalId }),
  ]);

  const syllabusSubject =
    syllabus.status === "ready"
      ? syllabus.syllabus.subjects.find((subject) => subject.key === subjectKey)
      : undefined;

  return toAccess(
    goal && syllabusSubject
      ? { goal, kind: "subject", language: goal.language, syllabusSubject }
      : null,
  );
}

async function isOnRunningCheckpoint({ itemId, userId }: { itemId: string; userId: string }) {
  const blocks = await prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      // A plan's mock handed in keeps its block open until it settles, but nothing is being sat.
      not(row.mockExam.some({ status: "handedIn" })),
      row.kind.eq("checkpoint"),
      row.session.some((session) => session.userId.eq(userId)),
      row.status.eq("active"),
    ),
  )
    .select("payload")
    .all();

  return blocks.some((block) => getBlockItemIds(readBlockPayload(block)).includes(itemId));
}

/** Never offer tutor help on questions in a running mock, or a checkpoint not yet finished. */
async function findItemSubject({ itemId, userId }: { itemId: string; userId: string }) {
  const { findRunningMockId } = await import("../../exams/mocks/_utils/running-mock");

  const [item, runningMockId, onRunningCheckpoint] = await Promise.all([
    prisma.orm.public.Item.where(itemsReadableBy(userId))
      .where((row) => and(row.id.eq(itemId), row.skill.some(libraryRowsVisibleTo(userId))))
      .select("id", "language")
      .first(),
    findRunningMockId({ match: { itemId }, userId }),
    isOnRunningCheckpoint({ itemId, userId }),
  ]);

  return toAccess(
    item && !runningMockId && !onRunningCheckpoint
      ? { item, kind: "item", language: item.language }
      : null,
  );
}

/** Only finished mocks may receive tutor help. */
async function findMockSubject({
  learner: { organizationId, userId },
  where,
}: {
  learner: LearnerScope;
  where: { blockId: string } | { id: string };
}) {
  const mock = await prisma.orm.public.MockExam.where({ userId })
    .where(HANDED_IN)
    .where((row) =>
      // Anytime mocks have no block and use their own id at the mock route.
      "blockId" in where
        ? or(row.blockId.eq(where.blockId), and(row.blockId.isNull(), row.id.eq(where.blockId)))
        : row.id.eq(where.id),
    )
    .with((mocks) => organizationId && mocks.where((row) => row.goal.some({ organizationId })))
    .include("examBlueprint", (blueprint) => blueprint.select("language"))
    .include("goal", (goal) => goal.select("language"))
    .first();

  const language = mock?.goal?.language ?? mock?.examBlueprint?.language;

  return toAccess(
    mock && language
      ? { blockId: mock.blockId, goalId: mock.goalId, kind: "mock", language, mockExamId: mock.id }
      : null,
  );
}

function getLookupId(lookup: SubjectLookup): string {
  switch (lookup.kind) {
    case "call":
      return lookup.callId;
    case "chapter":
      return lookup.chapterId;
    case "item":
      return lookup.itemId;
    case "lesson":
      return lookup.lessonId;
    case "mock":
      return "blockId" in lookup ? lookup.blockId : lookup.mockExamId;
    case "plan":
    case "subject":
      return lookup.goalId;
    default:
      return lookup satisfies never;
  }
}

async function findCallAccess({ callId, learner }: { callId: string; learner: LearnerScope }) {
  const { findCallSubject } = await import("./call-subject");

  return toAccess(await findCallSubject({ callId, learner }));
}

function findSubject({ learner, lookup }: { learner: LearnerScope; lookup: SubjectLookup }) {
  const { userId } = learner;

  switch (lookup.kind) {
    case "call":
      return findCallAccess({ callId: lookup.callId, learner });
    case "chapter":
      return findChapterSubject({ chapterId: lookup.chapterId, learner });
    case "item":
      return findItemSubject({ itemId: lookup.itemId, userId });
    case "lesson":
      return findLessonSubject({ learner, lessonId: lookup.lessonId });
    case "mock":
      return findMockSubject({
        learner,
        where: "blockId" in lookup ? { blockId: lookup.blockId } : { id: lookup.mockExamId },
      });
    case "plan":
      return findPlanSubject({ ...lookup, learner });
    case "subject":
      return findSyllabusSubject({ goalId: lookup.goalId, learner, subjectKey: lookup.subjectKey });
    default:
      return lookup satisfies never;
  }
}

/** Recheck access for every question operation; running mocks are never eligible. */
export async function findTutorSubject({
  learner,
  target,
}: {
  learner: LearnerScope;
  target: SubjectLookup;
}): Promise<SubjectAccess> {
  if (!isUuid(getLookupId(target))) {
    return NOT_FOUND;
  }

  return findSubject({ learner, lookup: target });
}

function getThreadLookup(
  thread: Pick<
    LessonQuestionThread,
    | "chapterId"
    | "goalId"
    | "id"
    | "itemId"
    | "kind"
    | "languageConversationId"
    | "libraryLessonId"
    | "mockExamId"
    | "subjectGoalId"
    | "subjectKey"
  >,
): SubjectLookup | null {
  const lookups = {
    call: thread.languageConversationId && {
      callId: thread.languageConversationId,
      kind: "call" as const,
    },
    chapter: thread.chapterId && { chapterId: thread.chapterId, kind: "chapter" as const },
    item: thread.itemId && { itemId: thread.itemId, kind: "item" as const },
    lesson: thread.libraryLessonId && { kind: "lesson" as const, lessonId: thread.libraryLessonId },
    mock: thread.mockExamId && { kind: "mock" as const, mockExamId: thread.mockExamId },
    plan: thread.goalId && {
      conversationId: thread.id,
      goalId: thread.goalId,
      kind: "plan" as const,
    },
    subject: thread.subjectGoalId &&
      thread.subjectKey && {
        goalId: thread.subjectGoalId,
        kind: "subject" as const,
        subjectKey: thread.subjectKey,
      },
  };

  return lookups[thread.kind] || null;
}

/** Rechecks current access; a saved thread is not an authorization grant. */
export function findThreadSubject({
  learner,
  thread,
}: {
  learner: LearnerScope;
  thread: Parameters<typeof getThreadLookup>[0];
}): Promise<SubjectAccess> {
  const lookup = getThreadLookup(thread);
  return lookup ? findTutorSubject({ learner, target: lookup }) : Promise.resolve(NOT_FOUND);
}
