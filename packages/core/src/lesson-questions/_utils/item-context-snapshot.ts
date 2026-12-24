import "server-only";
import { type ItemScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type Attempt, and, jsonAt, or, prisma, related } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { withItemSet } from "../../library/items/item-relations";
import { toItemSetView } from "../../library/items/item-sets";
import { itemsReadableBy } from "../../library/items/question-bank";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import {
  getAnsweredShowing,
  getMistakeShowing,
  gradeMistakeItem,
  toMistakeQuestion,
} from "../../mistakes/mistake-item";
import { type MistakeReplay, loadMistakeReplay } from "../../mistakes/mistake-replay";
import {
  type SessionItem,
  type SessionQuestion,
  gradeSessionAnswer,
  parseSessionItem,
  readRecordedAnswer,
  readsAnswerInBlockOrder,
  toSessionQuestion,
} from "../../sessions/_utils/session-items";
import { getBlockItemIds, getBlockOrder, readBlockPayload } from "../../sessions/block-payload";
import { type LessonQuestionItemContext } from "../contract";

async function findQuestionBlock({
  blockId,
  itemId,
  learner: { organizationId, userId },
}: {
  blockId: string;
  itemId: string;
  learner: LearnerScope;
}) {
  const block = await prisma.orm.public.StudySessionBlock.where({ id: blockId })
    .where((row) =>
      row.session.some((session) =>
        and(
          session.userId.eq(userId),
          ...(organizationId ? [session.goal.some({ organizationId })] : []),
        ),
      ),
    )
    .first();

  if (!block) {
    return null;
  }

  const payload = readBlockPayload(block);
  return !payload.checkpoint?.mock && getBlockItemIds(payload).includes(itemId) ? block : null;
}

function describeQuestion(question: SessionQuestion): ItemScopeContext["question"] {
  const options = [
    ...(question.options ?? []),
    ...(question.left ?? []),
    ...(question.right ?? []),
  ];

  const text = question.context ? `${question.context}\n\n${question.question}` : question.question;

  return { format: question.format, options, text };
}

function findLatestAnswer({
  itemId,
  mistakeId,
  sessionId,
  userId,
}: {
  itemId: string;
  mistakeId?: string;
  sessionId: string | null;
  userId: string;
}) {
  return prisma.orm.public.Attempt.where({ userId })
    .where((attempt, tools) =>
      mistakeId
        ? jsonAt(tools, attempt.answer, ["practiceMistakeId"]).eq(mistakeId)
        : attempt.itemId.eq(itemId),
    )
    .with((attempts) => sessionId && attempts.where({ studySessionId: sessionId }))
    .orderBy((attempt) => attempt.answeredAt.desc())
    .first();
}

function describeAnswer({
  attempt,
  blockId,
  item,
  order,
  replay,
}: {
  attempt: Attempt | null;
  blockId: string;
  item: SessionItem;
  order?: ReturnType<typeof getBlockOrder>;
  replay?: Extract<MistakeReplay, { kind: "item" }>;
}): ItemScopeContext["answer"] {
  const answer = attempt ? readRecordedAnswer(attempt.answer) : null;

  if (!attempt || !answer) {
    return null;
  }

  const { snapshot } = replay
    ? gradeMistakeItem({ answer, replay, showing: blockId })
    : gradeSessionAnswer({ answer, blockId, item, ...order });

  const unshown = !blockId && !replay && readsAnswerInBlockOrder(item);

  return {
    correctAnswer: snapshot.correctAnswer ?? null,
    explanation: snapshot.explanation ?? null,
    isCorrect: attempt.isCorrect,
    learnerAnswer: unshown ? null : snapshot.answer,
  };
}

async function buildMistakeItemContext({
  context,
  itemId,
  learner,
  mistakeId,
}: {
  context: LessonQuestionItemContext;
  itemId: string;
  learner: LearnerScope;
  mistakeId: string;
}): Promise<ItemScopeContext | null> {
  const { userId } = learner;

  const mistake = await prisma.orm.public.Mistake.where({ id: mistakeId })
    .where(visibleMistakeWhere)
    .where(mistakesOf(learner))
    .include("skill", (skill) => skill.select("name"))
    .first();

  const replay = mistake ? await loadMistakeReplay({ mistake, userId }) : null;

  if (!mistake || replay?.kind !== "item" || replay.item.id !== itemId || context.blockId) {
    return null;
  }

  const { item } = replay;

  const attempt = context.answered
    ? await findLatestAnswer({ itemId, mistakeId: mistake.id, sessionId: null, userId })
    : null;

  const showing = attempt
    ? getAnsweredShowing({ answer: attempt.answer, mistake })
    : getMistakeShowing(mistake, replay);

  const question = toMistakeQuestion({ replay, showing });

  return {
    answer: describeAnswer({ attempt, blockId: showing, item, replay }),
    language: item.language,
    question: describeQuestion(question),
    scope: { kind: "item" },
    set: question.set?.text ?? null,
    skill: mistake.skill?.name ?? "",
    version: 1,
  };
}

/** Before checking, never includes answers or solutions; null for inaccessible content, unrelated blocks, or unsupported formats. */
export async function buildItemContextSnapshot({
  context,
  itemId,
  learner,
}: {
  context: LessonQuestionItemContext;
  itemId: string;
  learner: LearnerScope;
}): Promise<ItemScopeContext | null> {
  const { organizationId, userId } = learner;

  if (context.mistakeId) {
    return buildMistakeItemContext({ context, itemId, learner, mistakeId: context.mistakeId });
  }

  const [row, block] = await Promise.all([
    prisma.orm.public.Item.where({ id: itemId })
      .where(itemsReadableBy(userId))
      .where((question) => question.skill.some(libraryRowsVisibleTo(userId)))
      .with((items) => organizationId && items.where({ organizationId }))
      .with(
        (items) =>
          !context.blockId &&
          items.where((question, tools) =>
            or(
              question.attempts.some({ userId }),
              // A handed-in paper's answers become attempts a moment later, once it settles.
              question.mockUses.some((use) =>
                and(use.userId.eq(userId), use.mockExam.some({ status: "handedIn" })),
              ),
              question.skill.some((skill) =>
                skill.mistakes.some((mistake) =>
                  and(visibleMistakeWhere(mistake, tools), mistake.userId.eq(userId)),
                ),
              ),
            ),
          ),
      )
      .with(withItemSet)
      .include("skill", (skill) => skill.select("name"))
      .first(),
    context.blockId ? findQuestionBlock({ blockId: context.blockId, itemId, learner }) : null,
  ]);

  const item = row ? parseSessionItem(row) : null;

  if (!row || !item || (context.blockId && !block)) {
    return null;
  }

  const blockId = block?.id ?? "";
  const order = block ? getBlockOrder(readBlockPayload(block)) : undefined;

  const attempt = context.answered
    ? await findLatestAnswer({ itemId, sessionId: block?.sessionId ?? null, userId })
    : null;

  return {
    answer: describeAnswer({ attempt, blockId, item, order }),
    language: row.language,
    question: describeQuestion(toSessionQuestion({ blockId, item, ...order })),
    scope: { kind: "item" },
    set: toItemSetView({ item: row })?.text ?? null,
    skill: related(row.skill).name,
    version: 1,
  };
}
