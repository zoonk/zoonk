import "server-only";
import { type SkillTest, type TransactionClient } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getNumber, isJsonObject } from "@zoonk/utils/json";
import { getClosingTime, isHandedIn } from "./sitting-close";

const GRADING_SECONDS = 90;
const LATE_SECONDS = 15;

export function isBeingGraded(answer: unknown) {
  return (
    ((isJsonObject(answer) && getNumber(answer, "gradingAt")) || 0) +
      GRADING_SECONDS * MS_PER_SECOND >
    Date.now()
  );
}

export async function loadState(
  tx: TransactionClient,
  {
    id,
    isFinishing = false,
    isLate = false,
    userId,
  }: {
    id: string;
    /** The learner asks for the result, so a call that ended holds it back no more. */
    isFinishing?: boolean;
    /** For saving an answer, never for reading or finishing: what was on its way as the time ran out still counts. */
    isLate?: boolean;
    userId: string;
  },
) {
  const sitting = await tx.query.skillTests.findFirst({ where: { id, userId } });

  if (!sitting) {
    return null;
  }

  const answers = await tx.query.attempts.findMany({
    columns: { answer: true, id: true, isCorrect: true, itemId: true, score: true },
    where: { focusTestId: id, userId },
  });

  const byItem = new Map(answers.map((answer) => [answer.itemId, answer]));
  const next = sitting.questions.find((question) => !byItem.has(question.id));
  const writing = answers.find((row) => isJsonObject(row.answer) && row.answer.kind === "writing");

  const speaking = answers.find(
    (row) => isJsonObject(row.answer) && row.answer.kind === "speaking",
  );

  const answered = answers.filter((row) => row.itemId !== null).length;

  const calls = sitting.conversationId
    ? await tx.query.liveCallConnections.findMany({
        columns: { createdAt: true, deadlineAt: true, endedAt: true },
        where: { conversationId: sitting.conversationId, userId },
      })
    : [];

  const stage = stageOf({
    isOver:
      getClosingTime(sitting, calls, { isFinishing }) +
        (isLate ? LATE_SECONDS * MS_PER_SECOND : 0) <=
      Date.now(),
    next: Boolean(next),
    sitting,
    speaking: Boolean(speaking),
    writing: isHandedIn(writing?.answer),
  });

  return { answered, byItem, next, sitting, speaking, stage, writing };
}
export type State = NonNullable<Awaited<ReturnType<typeof loadState>>>;

function stageOf({
  isOver,
  sitting,
  next,
  writing,
  speaking,
}: {
  isOver: boolean;
  sitting: SkillTest;
  next: boolean;
  writing: boolean;
  speaking: boolean;
}) {
  if (sitting.finishedAt) {
    return "finished";
  }

  if (isOver) {
    return "finish";
  }

  if (next) {
    return "question";
  }

  if (sitting.kind === "languageLevel") {
    if (!writing) {
      return "writing";
    }

    if (!speaking) {
      return "speaking";
    }
  }

  return "finish";
}

export function answerRow(sitting: SkillTest) {
  const now = new Date();

  return {
    answeredAt: now,
    focusTestId: sitting.id,
    fromLesson: false,
    hour: now.getUTCHours(),
    isPlacement: true,
    localDate: now,
    userId: sitting.userId,
  };
}
