import "server-only";
import { type Attempt, type LearnerSkill, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { wasShownATurn } from "../../lesson-player/lesson-run";
import { type Notebook } from "../../mistakes/_utils/answer-notebook";
import { fixMistakesAnsweredRight } from "../../mistakes/fix-mistakes";
import { type MistakeReplay } from "../../mistakes/mistake-replay";
import { recordMistake } from "../../mistakes/record-mistake";
import { type SkillReview } from "../answer-events";
import { type LearnerAnswer } from "../record-learner-answer";
import {
  type RecentSkillAnswers,
  addRecentAnswer,
  countRecentAnswers,
} from "./skill-answer-history";
import { type SkillMemories, reviewSkill } from "./skill-memories";

/** An answer with its learner-local facts settled and its skill resolved to the survivor. */
export type PreparedAnswer = {
  answeredAt: Date;
  input: LearnerAnswer;
  itemId: string | null;
  practiceCredit: boolean;
  skillId: string | null;
  stepId: string | null;
  written: boolean;
};

export type AnswerBatch = {
  memories: SkillMemories;
  notebook: Notebook;
  recent: RecentSkillAnswers;
  /** Replays rebuilt for misses whose snapshot has none, by attempt id. */
  replays: ReadonlyMap<string, MistakeReplay | null>;
  transaction: TransactionClient;
};

type AnswerContext = PreparedAnswer & { attempt: Attempt; before: LearnerSkill | null };

/** Wrong learning answers that save or reuse a notebook entry. */
export function savesNotebookMiss({ input, practiceCredit }: PreparedAnswer): boolean {
  return (
    !input.graded.isCorrect &&
    input.purpose === "learning" &&
    Boolean(input.mistake) &&
    (practiceCredit || !input.practicedMistakeId)
  );
}

/** An answer the app gave, whole or for one turn of a practice, isn't the learner's. */
export function fixesMistakes({ input }: PreparedAnswer): boolean {
  const played = lessonStepAnswerSchema.safeParse(input.answer).data;

  return (
    input.graded.isCorrect && input.answer.dontKnow !== true && !(played && wasShownATurn(played))
  );
}

function hasUnfinishedDueReview({ answeredAt, before, input }: AnswerContext) {
  if (input.purpose !== "diagnostic" || input.studySessionId || !before?.due || before.reps === 0) {
    return false;
  }

  const today = getDateInTimeZone({ date: answeredAt, timeZone: input.timeZone });
  const dueDay = getDateInTimeZone({ date: before.due, timeZone: input.timeZone });
  const lastReview = before.lastReviewedAt;

  return (
    dueDay <= today &&
    (!lastReview || getDateInTimeZone({ date: lastReview, timeZone: input.timeZone }) < today)
  );
}

/** Diagnostics update memory only when correct or already being learned. */
function updateMemory(context: AnswerContext, memories: SkillMemories): SkillReview | null {
  const { answeredAt, before, input, practiceCredit, skillId, written } = context;
  const isUnderway = (before?.reps ?? 0) > 0;
  const updates = input.purpose === "learning" || input.graded.isCorrect || isUnderway;

  if (!practiceCredit || written || !skillId || !updates || hasUnfinishedDueReview(context)) {
    return null;
  }

  return reviewSkill(memories, {
    answer: input.graded,
    learning: input.purpose === "learning",
    reviewedAt: answeredAt,
    skillId,
    timeZone: input.timeZone,
  });
}

function fixAnsweredMistakes(context: AnswerContext, batch: AnswerBatch) {
  const { answeredAt, input, itemId, stepId } = context;

  if (!fixesMistakes(context)) {
    return { fixed: [], replayed: false };
  }

  return fixMistakesAnsweredRight({
    answeredAt,
    itemId,
    notebook: batch.notebook,
    practiceQuestion: input.practiceQuestion,
    practicedMistakeId: input.practicedMistakeId,
    questionText: input.mistake?.snapshot.question,
    replay: input.mistake?.snapshot.replay,
    stepId,
    timeZone: input.timeZone,
    transaction: batch.transaction,
  });
}

function saveNotebookMiss(context: AnswerContext, batch: AnswerBatch) {
  const { answeredAt, attempt, before, input, itemId, practiceCredit, skillId, stepId } = context;
  const entry = input.mistake;

  if (input.graded.isCorrect || input.purpose !== "learning" || !entry) {
    return null;
  }

  if (!practiceCredit && input.practicedMistakeId) {
    batch.notebook.missedAgain.push({ id: input.practicedMistakeId, missedAt: answeredAt });
    return null;
  }

  return recordMistake({
    attemptId: attempt.id,
    itemId,
    language: input.language,
    missedAt: answeredAt,
    notebook: batch.notebook,
    practicedMistakeId: input.practicedMistakeId,
    replay: batch.replays.get(attempt.id) ?? null,
    signals: {
      dontKnow: input.answer.dontKnow === true,
      durationMs: input.graded.durationMs,
      misconception: entry.snapshot.misconception,
      questionText: entry.questionText,
      recentSkillAnswers: countRecentAnswers(batch.recent, skillId),
      skillState: before?.state ?? "new",
      timeLimitMs: entry.timeLimitMs,
    },
    skillId,
    snapshot: entry.snapshot,
    stepId,
    targetLanguage: input.targetLanguage,
    transaction: batch.transaction,
    visible: !attempt.mockExamId,
  });
}

/** Decides one answer against the batch as the answers before it left it. */
export async function decideAnswer(
  answer: PreparedAnswer & { attempt: Attempt },
  batch: AnswerBatch,
) {
  const before = answer.skillId ? (batch.memories.current.get(answer.skillId) ?? null) : null;
  const context: AnswerContext = { ...answer, before };
  const review = updateMemory(context, batch.memories);
  const fix = await fixAnsweredMistakes(context, batch);
  const miss = await saveNotebookMiss(context, batch);
  const { attempt } = answer;

  // The next answer's history counts this one, as the evidence query would read it back.
  if (
    attempt.evidence ||
    !(isJsonObject(attempt.answer) && "practiceMistakeId" in attempt.answer)
  ) {
    addRecentAnswer(batch.recent, { isCorrect: attempt.isCorrect, skillId: answer.skillId });
  }

  return { ...context, fix, miss, review };
}
