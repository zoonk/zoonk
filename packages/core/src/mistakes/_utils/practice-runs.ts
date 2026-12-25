import "server-only";
import {
  type Attempt,
  type Filter,
  type LearningEvent,
  type StudySessionBlock,
  type TransactionClient,
  asc,
  db,
  jsonAt,
} from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnswerTimeMs } from "../../stats/_utils/settle-answered-activity";

const MISTAKE_PRACTICE_LEDGER_KIND = "mistakePractice";

/** Answers from an abandoned day-old run must not join a new run's finish. */
const MAX_RUN_AGE_MS = 86_400_000;

export function practiceRunCutoff(at: Date): Date {
  return new Date(at.getTime() - MAX_RUN_AGE_MS);
}

/** Cap idle answer time so an abandoned tab cannot inflate the study day. */
const MAX_SECONDS_PER_ANSWER = 180;

const ANSWER_ID_SEPARATOR = ",";

function findAnswers(tx: TransactionClient, where: Filter<"attempts">) {
  return tx.query.attempts.findMany({
    columns: {
      answer: true,
      answeredAt: true,
      durationMs: true,
      evidence: true,
      id: true,
      isCorrect: true,
      itemId: true,
      skillId: true,
    },
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where,
  });
}

export type PracticeAnswer = Awaited<ReturnType<typeof findAnswers>>[number];

/** Returns answers only if every id belongs to the learner's recent standalone mistake practice. */
export async function loadPracticeAnswers({
  answerIds,
  since,
  userId,
}: {
  answerIds: readonly string[];
  since: Date;
  userId: string;
}): Promise<PracticeAnswer[] | null> {
  const ids = [...new Set(answerIds)];

  const answers = await findAnswers(db, {
    RAW: (row) => jsonAt(row.answer, ["practiceMistakeId"]).ne(""),
    answeredAt: { gte: since },
    id: { in: [...ids] },
    studySessionId: { isNull: true },
    userId,
  });

  if (answers.length !== ids.length) {
    return null;
  }

  return answers;
}

/** A block's run counts only the answers given in it. */
export function loadRecordedBlockPractice(
  tx: TransactionClient,
  block: StudySessionBlock,
  userId: string,
) {
  return findAnswers(tx, {
    RAW: (row) => jsonAt(row.answer, ["practiceBlockId"]).eq(block.id),
    studySessionId: { isNull: true },
    userId,
  });
}

function readRunAnswerIds(event: Pick<LearningEvent, "contentIds">): string[] {
  const { contentIds } = event;

  if (typeof contentIds !== "object" || contentIds === null || !("answerIds" in contentIds)) {
    return [];
  }

  const { answerIds } = contentIds;
  return typeof answerIds === "string" ? answerIds.split(ANSWER_ID_SEPARATOR) : [];
}

export function getPracticeGlasses(answers: readonly PracticeAnswer[]): string[] {
  return answers.some(({ answer }) => isJsonObject(answer) && answer.earnedGlasses === "flipUp")
    ? ["flipUp"]
    : [];
}

export function readFixedMistakeIds(answer: Attempt["answer"]): string[] {
  if (!isJsonObject(answer)) {
    return [];
  }

  if (answer.dontKnow === true || !Array.isArray(answer.fixedMistakeIds)) {
    return [];
  }

  return answer.fixedMistakeIds.filter((id): id is string => typeof id === "string");
}

export function toRunContentIds(answers: readonly PracticeAnswer[]): Record<string, string> {
  return { answerIds: answers.map((answer) => answer.id).join(ANSWER_ID_SEPARATOR) };
}

/** Caller must hold the progress lock. */
export function loadCountedRuns(
  tx: TransactionClient,
  { since, userId }: { since: Date; userId: string },
) {
  return tx.query.learningEvents.findMany({
    columns: {
      brainPower: true,
      contentIds: true,
      correctAnswers: true,
      endedAt: true,
      id: true,
      incorrectAnswers: true,
      localDate: true,
      seconds: true,
    },
    orderBy: { id: "asc" },
    where: { endedAt: { gte: since }, lessonKind: MISTAKE_PRACTICE_LEDGER_KIND, userId },
  });
}

type CountedRun = Awaited<ReturnType<typeof loadCountedRuns>>[number];

/** Counted answers are excluded; the newest run sharing an answer is the one to extend. */
export async function matchRun(
  tx: TransactionClient,
  {
    answers,
    runs,
    userId,
  }: { answers: readonly PracticeAnswer[]; runs: readonly CountedRun[]; userId: string },
) {
  const credited = answers.filter((answer) => answer.evidence === "replay");
  const ids = new Set(credited.map((answer) => answer.id));
  const counted = new Set(runs.flatMap((run) => readRunAnswerIds(run)));
  const run = runs.findLast((candidate) => readRunAnswerIds(candidate).some((id) => ids.has(id)));
  const fresh = credited.filter((answer) => !counted.has(answer.id));
  const members = new Set([...(run ? readRunAnswerIds(run) : []), ...fresh.map(({ id }) => id)]);

  const runAnswers = members.isSubsetOf(ids)
    ? credited.filter(({ id }) => members.has(id))
    : await findAnswers(tx, { id: { in: [...members] }, userId });

  return { fresh, run: run ?? null, runAnswers };
}

export const MISTAKE_PRACTICE_EVENT = {
  kind: "questions",
  lessonKind: MISTAKE_PRACTICE_LEDGER_KIND,
} satisfies Filter<"learningEvents">;

/** Time starts when the first question was shown and is capped per answer. */
export function getPracticeTime({
  answers,
  endedAt,
}: {
  answers: readonly PracticeAnswer[];
  endedAt: Date;
}): { seconds: number; startedAt: Date } {
  const startedAt = Math.min(
    ...answers.map((answer) => answer.answeredAt.getTime() - answer.durationMs),
  );

  const elapsedMs = Math.max(0, endedAt.getTime() - startedAt);
  const measuredMs = getAnswerTimeMs(answers, MAX_SECONDS_PER_ANSWER * MS_PER_SECOND);

  return {
    seconds: Math.round(Math.min(elapsedMs, measuredMs) / MS_PER_SECOND),
    startedAt: new Date(startedAt),
  };
}
