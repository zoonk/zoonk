import { and, prisma } from "@zoonk/db";
import { io } from "next/cache";
import "server-only";
import {
  getAnswerTargets,
  getCheckpointQuestionCount,
  restoreCheckpointAnswers,
} from "../checkpoints/_utils/checkpoint-answer-evidence";
import { getAskablePassMark, isBlockDuelDecided } from "../checkpoints/_utils/checkpoint-outcome";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readSavedPlan } from "../learner/facts/saved-plan";
import { loadBlockedTestOutChapters } from "../learner/test-out/_utils/offer-eligibility";
import { readNoticeFormats } from "../library/exams/notice-formats";
import { type TrueFalseLabels, getTrueFalseLabels } from "../library/exams/true-false-labels";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
import { type PlayScore } from "../library/instruments/play-score-contract";
import { scorePlay } from "../library/instruments/score-play";
import { isQuotedItem } from "../library/items/item-content";
import { withItemImage, withItemSet } from "../library/items/item-relations";
import { toItemSetView } from "../library/items/item-sets";
import { itemsReadableBy } from "../library/items/question-bank";
import { CITED_SOURCE, toItemCitation } from "../library/sources/source-citation";
import { loadDrillLessons, toDrillView } from "../mistakes/drill-lessons";
import { getLearnerSession } from "../users/get-session";
import { readBlockItems } from "./_utils/block-items";
import { loadExamStructure } from "./_utils/exam-structure";
import { isLeftBlank } from "./_utils/net-score";
import { practiceSetView } from "./_utils/practice-sets";
import { toSessionQuestion } from "./_utils/session-items";
import { type StudyBlockView, toSayItLessonView, toStudyBlockView } from "./_utils/session-view";
import { type OwnedStudyBlock, findOwnedStudyBlock } from "./_utils/study-session-access";
import { withoutReviewedSkills } from "./_utils/without-reviewed-skills";
import { OWN_WORDS_KEY } from "./_utils/word-board";
import { getBlueprintWritingTasks } from "./_utils/writing-block-tasks";
import {
  type BlockPayload,
  type SayItLesson,
  getBlockItemIds,
  getBlockOrder,
  getSavedQuestionIds,
  readBlockPayload,
  readSayItLesson,
} from "./block-payload";
import { type StudyBlockQuestion } from "./study-block-question";

type StudyBlockSayIt = {
  answered: { isCorrect: boolean } | null;
  lesson: SayItLesson;
  replacesItemIds: string[];
};

type StudyBlockDetail = {
  /** Includes verdicts whose question content was removed. */
  answeredQuestions?: { isCorrect: boolean; itemId: string }[];
  block: StudyBlockView;
  /** Checkpoints withhold hints, explanations, and the tutor until completion. */
  hints: boolean;
  /** The set an instrument course's block plays in place of questions. */
  play?: PlayScore;
  questions: StudyBlockQuestion[];
  sayIt: StudyBlockSayIt | null;
  trueFalseLabels: TrueFalseLabels;
};

export type StudyBlockResult =
  | { detail: StudyBlockDetail; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Started checkpoints shrink to remaining askable questions; unopened ones retain their planned size. */
function toAskableBlock({
  block,
  payload,
  questions,
}: {
  block: StudyBlockView;
  payload: BlockPayload;
  questions: number;
}): StudyBlockView {
  if (!block.checkpoint || questions >= block.questions) {
    return block;
  }

  return {
    ...block,
    checkpoint: { ...block.checkpoint, passMark: getAskablePassMark({ payload, questions }) },
    questions,
  };
}

/** Requires ownership; returns questions and prior-answer identities without revealing correct answers. */
export async function getStudyBlock({
  blockId,
  sessionId,
}: {
  blockId: string;
  sessionId: string;
}): Promise<StudyBlockResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { detail } = await loadStudyBlock(owned);
  return { detail, status: "ready" };
}

/** The learner's own block, for a task's page addressed by the block alone. */
export async function getOwnStudyBlock(blockId: string): Promise<StudyBlockResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const block = await prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.id.eq(blockId),
      row.session.some((sessionRow) => sessionRow.userId.eq(session.user.id)),
    ),
  )
    .select("sessionId")
    .first();

  return block ? getStudyBlock({ blockId, sessionId: block.sessionId }) : { status: "notFound" };
}

function loadSayItAnswer({ payload, userId }: { payload: BlockPayload; userId: string }) {
  const id = payload.sayIt?.attemptId;

  return id ? prisma.orm.public.Attempt.where({ id, userId }).select("isCorrect").first() : null;
}

function toSayItView({
  answered,
  payload,
  questions,
}: {
  answered: { isCorrect: boolean } | null;
  payload: BlockPayload;
  questions: readonly StudyBlockQuestion[];
}): StudyBlockSayIt | null {
  const { sayIt } = payload;

  if (
    !sayIt ||
    (!answered &&
      questions.some(
        (question) => question.answered && sayIt.replacesItemIds.includes(question.itemId),
      ))
  ) {
    return null;
  }

  const replacesItemIds = sayIt.replacesItemIds.filter((itemId) =>
    questions.some((question) => question.itemId === itemId),
  );

  if (replacesItemIds.length === 0 && !answered) {
    return null;
  }

  return { answered, lesson: toSayItLessonView(readSayItLesson(sayIt)), replacesItemIds };
}

function coverSayItAnswers({
  answered,
  payload,
  sayItAnswer,
}: {
  answered: Map<string, { blank: boolean; isCorrect: boolean }>;
  payload: BlockPayload;
  sayItAnswer: { isCorrect: boolean } | null;
}) {
  if (sayItAnswer && payload.sayIt) {
    for (const itemId of payload.sayIt.replacesItemIds) {
      answered.set(itemId, { blank: false, isCorrect: sayItAnswer.isCorrect });
    }
  }
}

export async function loadStudyBlock(owned: Extract<OwnedStudyBlock, { status: "ready" }>) {
  const blockId = owned.block.id;
  const sessionId = owned.session.id;
  const storedPayload = readBlockPayload(owned.block);
  const storedItemIds = getBlockItemIds(storedPayload);
  const { examBlueprintId: blueprintId, language } = owned.session.goal ?? {};

  await io();
  const now = new Date();

  const blueprintRead =
    storedPayload.writing && blueprintId && language
      ? loadLearnerBlueprint({ examBlueprintId: blueprintId, language })
      : undefined;

  const [
    rows,
    storedAnswers,
    drillLessons,
    structure,
    blueprint,
    blockedTestOutChapters,
    sayItAnswer,
  ] = await Promise.all([
    prisma.orm.public.Item.where(itemsReadableBy(owned.userId))
      .where((item) => item.id.in(storedItemIds))
      .with(withItemImage)
      .with(withItemSet)
      .include("source", (source) => source.select(...CITED_SOURCE))
      .all(),
    prisma.orm.public.Attempt.where({
      fromLesson: false,
      studySessionId: sessionId,
      userId: owned.userId,
    })
      .where(getAnswerTargets(storedPayload, storedItemIds))
      .orderBy([(attempt) => attempt.answeredAt.asc(), (attempt) => attempt.id.asc()])
      .select("answer", "id", "isCorrect", "itemId")
      .all(),
    loadDrillLessons(storedPayload.drills.map((drill) => drill.lessonId)),
    owned.session.goal ? loadExamStructure(owned.session.goal, { blueprint: blueprintRead }) : null,
    blueprintRead,
    owned.session.goalId && storedPayload.chapterId && owned.block.kind === "learn"
      ? loadBlockedTestOutChapters({
          chapterIds: [storedPayload.chapterId],
          goalId: owned.session.goalId,
          known: {
            goal: owned.session.goal,
            source: readSavedPlan(owned.userId, owned.session.goalId),
          },
          now,
          timeZone: getAnswerTimeZone({ goal: owned.session.goal }),
          userId: owned.userId,
        })
      : new Set<string>(),
    loadSayItAnswer({ payload: storedPayload, userId: owned.userId }),
  ]);

  const block = await withoutReviewedSkills({
    answeredItemIds: new Set(storedAnswers.map((answer) => answer.itemId)),
    block: owned.block,
    items: rows,
    now,
    session: owned.session,
    timeZone: getAnswerTimeZone({ goal: owned.session.goal }),
  });

  const payload = readBlockPayload(block);
  const itemIds = getBlockItemIds(payload);

  const answers = restoreCheckpointAnswers({ answers: storedAnswers, payload });

  const answered = new Map(
    answers.flatMap(({ answer, isCorrect, itemId }) =>
      itemId
        ? [[itemId, { blank: isLeftBlank({ answer, itemId, payload }), isCorrect }] as const]
        : [],
    ),
  );

  coverSayItAnswers({ answered, payload, sayItAnswer });

  const items = readBlockItems({ answered, payload, rows });

  const savedIds = getSavedQuestionIds(payload);

  // A decided duel ends even when some questions remain unasked.
  const questionCount = payload.checkpoint
    ? getCheckpointQuestionCount({
        answeredItemIds: answered.keys(),
        askableItemIds: items.map((item) => item.id),
      })
    : items.length;

  const duelOver = isBlockDuelDecided({ answers, payload, questions: questionCount });

  // Showing a recording's transcript before its questions end would reveal answers.
  const isSetAnswered = (setId: string | null) =>
    duelOver || rows.filter((row) => row.setId === setId).every((row) => answered.has(row.id));

  const questions = itemIds.flatMap((itemId): StudyBlockQuestion[] => {
    const item = items.find((candidate) => candidate.id === itemId);
    const row = rows.find((candidate) => candidate.id === itemId);
    const drill = payload.drills.find((candidate) => candidate.itemIds.includes(itemId));
    const capsule = payload.capsules.find((candidate) => candidate.itemIds.includes(itemId));

    return item
      ? [
          {
            ...toSessionQuestion({
              blockId,
              item,
              ...getBlockOrder(payload),
              revealMatchKey:
                savedIds.includes(itemId) || (owned.block.kind === "review" && Boolean(capsule)),
            }),
            answered: answered.get(itemId) ?? null,
            capsuleKey: savedIds.includes(itemId) ? OWN_WORDS_KEY : (capsule?.key ?? null),
            citation: row ? toItemCitation(row) : null,
            drill: drill ? toDrillView({ drill, lessons: drillLessons }) : null,
            mistakeId: drill?.mistakeId ?? null,
            quoted: row ? isQuotedItem(row.content) : false,
            set: practiceSetView({
              itemId,
              members: rows,
              practiceIds: block.kind === "practice" ? payload.itemIds : [],
              set: row ? toItemSetView({ item: row, reveal: isSetAnswered(row.setId) }) : null,
            }),
          },
        ]
      : [];
  });

  const detail: StudyBlockDetail = {
    ...(payload.checkpoint && {
      answeredQuestions: [...answered].map(([itemId, answer]) => ({
        isCorrect: answer.isCorrect,
        itemId,
      })),
    }),
    block: toAskableBlock({
      block: toStudyBlockView({
        answeredAttemptIds: new Set(storedAnswers.map((answer) => answer.id)),
        answeredItemIds: new Set(answered.keys()),
        block,
        blockedTestOutChapters,
        goalKind: owned.session.goal?.kind ?? null,
        writingTasks: getBlueprintWritingTasks(blueprint),
      }),
      payload,
      questions: questionCount,
    }),
    hints: owned.block.kind !== "checkpoint",
    play: (payload.play && scorePlay(payload.play)) ?? undefined,
    questions,
    sayIt: toSayItView({ answered: sayItAnswer, payload, questions }),
    // Before blueprint linking, the notice's first-pass formats remain authoritative.
    trueFalseLabels: getTrueFalseLabels(
      structure ?? readNoticeFormats(owned.session.goal?.details),
    ),
  };

  return { detail, items, storedAnswers };
}
