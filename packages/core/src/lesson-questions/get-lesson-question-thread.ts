import { and, or, prisma } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getBuddyConversationsCacheTag } from "../cache/tags";
import { type LearnerScope, getLearnerScope } from "../learner/_utils/learner-scope";
import { mistakeQuestionWhere } from "./_utils/mistake-scope";
import {
  markItemTurnsAnswered,
  toLessonQuestionThreadResource,
  withQuestionResource,
} from "./_utils/question-resource";
import { questionsOf } from "./_utils/questions-of";
import { inTutorReaderScript } from "./_utils/tutor-reader";
import { findTutorSubject } from "./_utils/tutor-subject";
import { findTutorThread } from "./_utils/tutor-thread";
import {
  type GetLessonQuestionThreadInput,
  MAX_LESSON_QUESTION_THREAD_TURNS,
  type TutorTarget,
} from "./contract";

type QuestionScope = {
  contextKind: GetLessonQuestionThreadInput["contextKind"];
  stepId: string | undefined;
  mistakeId: string | undefined;
  learner: LearnerScope;
  threadId: string;
};

function questionsInScope({ contextKind, learner, mistakeId, stepId, threadId }: QuestionScope) {
  return prisma.orm.public.LessonQuestion.where({ threadId })
    .where(questionsOf(learner))
    .where(mistakeQuestionWhere(mistakeId))
    .with((questions) => contextKind && questions.where({ contextKind }))
    .with((questions) =>
      stepId && !mistakeId ? questions.where({ libraryStepId: stepId }) : undefined,
    );
}

async function getCursorQuestion({ cursor, ...scope }: QuestionScope & { cursor: string }) {
  return questionsInScope(scope).where({ id: cursor }).select("createdAt", "id").first();
}

async function getQuestionPage({
  cursor,
  ...scope
}: QuestionScope & { cursor: string | undefined }) {
  const cursorQuestion = cursor ? await getCursorQuestion({ cursor, ...scope }) : null;

  if (cursor && !cursorQuestion) {
    return { status: "invalidCursor" as const };
  }

  const questions = await questionsInScope(scope)
    .with(
      (rows) =>
        cursorQuestion &&
        rows.where((question) =>
          or(
            question.createdAt.lt(cursorQuestion.createdAt),
            and(question.createdAt.eq(cursorQuestion.createdAt), question.id.lt(cursorQuestion.id)),
          ),
        ),
    )
    .orderBy([(question) => question.createdAt.desc(), (question) => question.id.desc()])
    .limit(MAX_LESSON_QUESTION_THREAD_TURNS + 1)
    .with(withQuestionResource)
    .all();

  const hasMore = questions.length > MAX_LESSON_QUESTION_THREAD_TURNS;
  const page = questions.slice(0, MAX_LESSON_QUESTION_THREAD_TURNS);

  return {
    hasMore,
    nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    questions: page.toReversed(),
    status: "ready" as const,
  };
}

/** Newest page first; context/step filters apply before pagination. Refresh through the API when opened after a prefetch. */
export async function getLessonQuestionThread({
  contextKind,
  cursor,
  mistakeId,
  stepId,
  target,
}: GetLessonQuestionThreadInput & { target: TutorTarget }) {
  "use cache: private";

  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  const access = await findTutorSubject({ learner, target });

  if (access.status !== "ready") {
    return access;
  }

  if (cursor && !isUuid(cursor)) {
    return { status: "invalidCursor" as const };
  }

  const { userId } = learner;

  if (access.subject.kind === "plan") {
    cacheTag(getBuddyConversationsCacheTag(userId, access.subject.goal.id));
  }

  const found = await findTutorThread({ subject: access.subject, userId });

  if (found.status !== "ready") {
    return found;
  }

  if (!found.thread) {
    return cursor
      ? { status: "invalidCursor" as const }
      : { status: "ready" as const, thread: null };
  }

  const page = await getQuestionPage({
    contextKind,
    cursor,
    learner,
    mistakeId,
    stepId,
    threadId: found.thread.id,
  });

  if (page.status !== "ready") {
    return page;
  }

  const resource = await toLessonQuestionThreadResource({
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
    thread: { ...found.thread, questions: page.questions },
  });

  const thread = {
    ...resource,
    questions: await markItemTurnsAnswered({ questions: resource.questions }),
  };

  return {
    status: "ready" as const,
    thread: await inTutorReaderScript(thread, { subject: access.subject, userId }),
  };
}
