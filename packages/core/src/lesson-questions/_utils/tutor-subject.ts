import "server-only";
import { type Goal, type LessonQuestionThread, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { HANDED_IN } from "../../exams/mocks/_utils/handed-in-mock";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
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

async function findLessonSubject({ lessonId, userId }: { lessonId: string; userId: string }) {
  const access = await getLessonQuestionAccess({ lessonId, userId });

  return access.status === "ready"
    ? toAccess({ kind: "lesson", language: access.lesson.language, lesson: access.lesson })
    : NOT_FOUND;
}

async function findChapterSubject({ chapterId, userId }: { chapterId: string; userId: string }) {
  const chapter = await prisma.chapter.findFirst({
    select: { id: true, language: true, targetLanguage: true },
    where: { ...libraryRowsVisibleTo(userId), id: chapterId },
  });

  return toAccess(
    chapter && {
      chapterId: chapter.id,
      kind: "chapter",
      language: chapter.language,
      targetLanguage: chapter.targetLanguage,
    },
  );
}

async function findPlanSubject({
  conversationId,
  goalId,
  userId,
}: Extract<TutorTarget, { kind: "plan" }> & { userId: string }) {
  if (!isUuid(conversationId)) {
    return NOT_FOUND;
  }

  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  return toAccess(goal && { conversationId, goal, kind: "plan", language: goal.language });
}

async function findSyllabusSubject({
  goalId,
  subjectKey,
  userId,
}: {
  goalId: string;
  subjectKey: string;
  userId: string;
}) {
  const { getPathSyllabusView } = await import("../../view-models/syllabus/get-syllabus-view");

  const [goal, syllabus] = await Promise.all([
    prisma.goal.findFirst({ where: { id: goalId, userId } }),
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
  const blocks = await prisma.studySessionBlock.findMany({
    select: { payload: true },
    // A plan's mock handed in keeps its block open until it settles, but nothing is being sat.
    where: {
      NOT: { mockExam: { status: "handedIn" } },
      kind: "checkpoint",
      session: { userId },
      status: "active",
    },
  });

  return blocks.some((block) => getBlockItemIds(readBlockPayload(block)).includes(itemId));
}

/** Never offer tutor help on questions in a running mock, or a checkpoint not yet finished. */
async function findItemSubject({ itemId, userId }: { itemId: string; userId: string }) {
  const { findRunningMockId } = await import("../../exams/mocks/_utils/running-mock");

  const [item, runningMockId, onRunningCheckpoint] = await Promise.all([
    prisma.item.findFirst({
      select: { id: true, language: true },
      where: { ...itemsReadableBy(userId), id: itemId, skill: libraryRowsVisibleTo(userId) },
    }),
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
  userId,
  where,
}: {
  userId: string;
  where: { blockId: string } | { id: string };
}) {
  // Anytime mocks have no block and use their own id at the mock route.
  const opened = "blockId" in where ? { OR: [where, { blockId: null, id: where.blockId }] } : where;

  const mock = await prisma.mockExam.findFirst({
    include: {
      examBlueprint: { select: { language: true } },
      goal: { select: { language: true } },
    },
    where: { ...opened, status: HANDED_IN, userId },
  });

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

async function findCallAccess({ callId, userId }: { callId: string; userId: string }) {
  const { findCallSubject } = await import("./call-subject");

  return toAccess(await findCallSubject({ callId, userId }));
}

function findSubject({ lookup, userId }: { lookup: SubjectLookup; userId: string }) {
  switch (lookup.kind) {
    case "call":
      return findCallAccess({ callId: lookup.callId, userId });
    case "chapter":
      return findChapterSubject({ chapterId: lookup.chapterId, userId });
    case "item":
      return findItemSubject({ itemId: lookup.itemId, userId });
    case "lesson":
      return findLessonSubject({ lessonId: lookup.lessonId, userId });
    case "mock":
      return findMockSubject({
        userId,
        where: "blockId" in lookup ? { blockId: lookup.blockId } : { id: lookup.mockExamId },
      });
    case "plan":
      return findPlanSubject({ ...lookup, userId });
    case "subject":
      return findSyllabusSubject({ goalId: lookup.goalId, subjectKey: lookup.subjectKey, userId });
    default:
      return lookup satisfies never;
  }
}

/** Recheck access for every question operation; running mocks are never eligible. */
export async function findTutorSubject({
  target,
  userId,
}: {
  target: SubjectLookup;
  userId: string;
}): Promise<SubjectAccess> {
  if (!isUuid(getLookupId(target))) {
    return NOT_FOUND;
  }

  return findSubject({ lookup: target, userId });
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
  thread,
  userId,
}: {
  thread: Parameters<typeof getThreadLookup>[0];
  userId: string;
}): Promise<SubjectAccess> {
  const lookup = getThreadLookup(thread);
  return lookup ? findTutorSubject({ target: lookup, userId }) : Promise.resolve(NOT_FOUND);
}

export function getSubjectThreadColumn(subject: TutorSubject) {
  switch (subject.kind) {
    case "call":
      return { languageConversationId: subject.call.id };
    case "chapter":
      return { chapterId: subject.chapterId };
    case "item":
      return { itemId: subject.item.id };
    case "lesson":
      return { libraryLessonId: subject.lesson.id };
    case "mock":
      return { mockExamId: subject.mockExamId };
    case "plan":
      return { goalId: subject.goal.id, id: subject.conversationId, kind: subject.kind };
    case "subject":
      return { subjectGoalId: subject.goal.id, subjectKey: subject.syllabusSubject.key };
    default:
      return subject satisfies never;
  }
}

export async function findTutorThread({
  subject,
  userId,
}: {
  subject: TutorSubject;
  userId: string;
}) {
  if (subject.kind === "plan") {
    const thread = await prisma.lessonQuestionThread.findUnique({
      where: { id: subject.conversationId },
    });

    if (
      thread &&
      (thread.userId !== userId || thread.kind !== "plan" || thread.goalId !== subject.goal.id)
    ) {
      return NOT_FOUND;
    }

    if (
      !thread &&
      (await prisma.tutorQuestionActivity.findFirst({
        select: { questionId: true },
        where: { conversationId: subject.conversationId },
      }))
    ) {
      return NOT_FOUND;
    }

    return { status: "ready" as const, thread };
  }

  const thread = await prisma.lessonQuestionThread.findFirst({
    where: { ...getSubjectThreadColumn(subject), userId },
  });

  return { status: "ready" as const, thread };
}
