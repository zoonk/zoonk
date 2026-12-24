import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { loadSessionAnswers } from "./_utils/session-answers";
import { withBlocksAndGoal } from "./_utils/study-session-access";
import { type AnswerRecord, classifyAnswers, isSameQuestion } from "./answer-material";
import { scoreAnswers } from "./brain-power";

type LessonAnswersScore = { brainPower: number; topHyperdrive: number };

/** Returns no answers without a session owned by userId. */
export async function loadStudySessionAnswers({
  studySessionId,
  userId,
}: {
  studySessionId: string | null;
  userId: string;
}) {
  if (!studySessionId) {
    return [];
  }

  const session = await prisma.orm.public.StudySession.where({ id: studySessionId, userId })
    .with(withBlocksAndGoal)
    .first();

  return session
    ? loadSessionAnswers({ blocks: session.blocks, sessionId: session.id, userId })
    : [];
}

async function loadStreakBefore({
  answers,
  studySessionId,
  userId,
}: {
  answers: readonly AnswerRecord[];
  studySessionId: string | null;
  userId: string;
}): Promise<number> {
  const first = answers[0];

  if (!first) {
    return 0;
  }

  const sessionAnswers = await loadStudySessionAnswers({ studySessionId, userId });

  const earlier = sessionAnswers.filter(
    (answer) =>
      answer.answeredAt < first.answeredAt && !answers.some((own) => own.id === answer.id),
  );

  return scoreAnswers({ answers: earlier }).streak;
}

export type LessonSitting = { startedAt: Date; studySessionId: string | null };

const ONE_SITTING: readonly LessonSitting[] = [{ startedAt: new Date(0), studySessionId: null }];

/** First answers only: repeated questions within a sitting must not earn new-question points. */
function getFirstAnswers(answers: readonly AnswerRecord[]): AnswerRecord[] {
  return answers.filter(
    (answer, index) =>
      !answers.some((other, earlier) => earlier < index && isSameQuestion(answer, other)),
  );
}

function splitBySitting<TAnswer extends AnswerRecord>({
  answers,
  sittings,
}: {
  answers: readonly TAnswer[];
  sittings: readonly LessonSitting[];
}): TAnswer[][] {
  return sittings.map((sitting, index) => {
    const next = sittings[index + 1]?.startedAt;

    return answers.filter(
      (answer) =>
        (index === 0 || answer.answeredAt >= sitting.startedAt) &&
        (!next || answer.answeredAt < next),
    );
  });
}

/** Internal authenticated caller; pass answers and sittings oldest first so streaks cannot carry across days or sessions. */
export async function scoreLessonAnswers({
  answers,
  sittings = ONE_SITTING,
  userId,
}: {
  answers: readonly AnswerRecord[];
  sittings?: readonly LessonSitting[];
  userId: string;
}): Promise<LessonAnswersScore> {
  const firstAnswers = getFirstAnswers(answers);
  const stepIds = firstAnswers.flatMap((answer) => (answer.stepId ? [answer.stepId] : []));
  const itemIds = firstAnswers.flatMap((answer) => (answer.itemId ? [answer.itemId] : []));

  const history = await prisma.orm.public.Attempt.where((row) =>
    and(
      or(row.stepId.in(stepIds), row.itemId.in(itemIds)),
      row.isCorrect.eq(true),
      row.userId.eq(userId),
    ),
  )
    .select("answeredAt", "id", "isCorrect", "itemId", "stepId")
    .all();

  const classified = classifyAnswers({ answers: firstAnswers, dueItemIds: new Set(), history });
  const bySitting = splitBySitting({ answers: classified, sittings });

  const scores = await Promise.all(
    sittings.map(async (sitting, index) => {
      const sittingAnswers = bySitting[index] ?? [];

      const streak = await loadStreakBefore({
        answers: sittingAnswers,
        studySessionId: sitting.studySessionId,
        userId,
      });

      return scoreAnswers({ answers: sittingAnswers, streak });
    }),
  );

  return {
    brainPower: scores.reduce((total, score) => total + score.brainPower, 0),
    topHyperdrive: Math.max(0, ...scores.map((score) => score.topLevel)),
  };
}
