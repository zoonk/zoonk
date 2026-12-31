import "server-only";
import {
  type Attempt,
  type AttemptEvidence,
  type LearnerSkill,
  type Mistake,
  type TransactionClient,
} from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { after } from "next/server";
import { type AnalyticsEvent } from "../analytics/events";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../cache/tags";
import { type WordRecall, recordWordRecall } from "../language/words/record-word-recall";
import { grantGlasses } from "../milestones/grant-glasses";
import { loadNotebook, writeNotebook } from "../mistakes/_utils/answer-notebook";
import { type RecordedMistakeSnapshot as MistakeSnapshot } from "../mistakes/mistake-snapshot";
import { type AnswerBatch, decideAnswer, savesNotebookMiss } from "./_utils/answer-decisions";
import {
  getAttemptAttribution,
  insertLearnerAttempts,
  writeAttemptAttributions,
} from "./_utils/create-learner-attempt";
import { type LessonAnswerRun, getAttemptEvidence } from "./_utils/lesson-answer-evidence";
import {
  getNotebookTargets,
  inOrder,
  loadMissReplays,
  prepareBatch,
} from "./_utils/prepare-answers";
import { loadRecentSkillAnswers } from "./_utils/skill-answer-history";
import { loadSkillMemories, writeSkillMemories } from "./_utils/skill-memories";
import { getAnswerEvents } from "./answer-events";
import { type GradedAnswer } from "./answer-rating";

/** Diagnostics never create notebook mistakes and update memory only when correct or already being learned. */
type LearnerAnswerPurpose = "diagnostic" | "learning";

export type LearnerAnswer = {
  answer: JsonObject;
  answeredAt?: Date;
  /** Reuse the client attempt id across retries to prevent recording the same answer twice. */
  attemptId?: string;
  evidence?: AttemptEvidence | null;
  lessonRun?: LessonAnswerRun;
  focusTestId?: string | null;
  graded: GradedAnswer;
  /** Placement remains diagnostic evidence even when asked inside a session. */
  isPlacement?: boolean;
  itemId?: string | null;
  language: string;
  /** For wrong learning answers: what the notebook keeps and what its cause reads. */
  mistake?: { questionText: string; snapshot: MistakeSnapshot; timeLimitMs?: number | null } | null;
  mockExamId?: string | null;
  /** The notebook entry a practice drill targets; a right answer on a later day fixes it. */
  practicedMistakeId?: string | null;
  practiceQuestion?: { kind: "item" | "lesson"; id: string };
  purpose: LearnerAnswerPurpose;
  /** What it recalled of a language, which moves the learned words it holds. */
  recall?: WordRecall | null;
  skillId?: string | null;
  stepId?: string | null;
  /** When the answer itself starts practice, its goal or the active one for unscoped practice. */
  startsPractice?: { goalId?: string };
  studySessionId?: string | null;
  targetLanguage?: string | null;
  timeZone: string;
  userId: string;
};

export type RecordedLearnerAnswer = {
  attempt: Attempt;
  fixedMistakeIds: string[];
  learnerSkill: LearnerSkill | null;
  mistake: Mistake | null;
};

type PersistedLearnerAnswer = { events: AnalyticsEvent[]; recorded: RecordedLearnerAnswer };

async function grantFixGlasses(
  decided: readonly { fix: { fixed: string[] } }[],
  fixed: ReadonlyMap<string, unknown>,
  { transaction, userId }: { transaction: TransactionClient; userId: string },
) {
  const first = decided.findIndex(({ fix }) => fix.fixed.some((id) => fixed.has(id)));

  return first === -1
    ? { first, glasses: null }
    : { first, glasses: await grantGlasses(transaction, { glasses: "flipUp", userId }) };
}

/**
 * Internal: callers must authorize the learner and grade each answer before supplying
 * `input.userId`, and lock the learner first. Records one learner's answers in order with a few
 * reads and writes for the whole batch: each answer sees the memory and notebook the ones before
 * it left, as if they were recorded one by one.
 */
export async function persistLearnerAnswers({
  inputs,
  transaction,
}: {
  inputs: readonly LearnerAnswer[];
  transaction: TransactionClient;
}): Promise<PersistedLearnerAnswer[]> {
  const userId = inputs[0]?.userId;

  if (!userId) {
    return [];
  }

  const answers = await prepareBatch(inputs, transaction);

  const memories = await loadSkillMemories({
    skillIds: answers.flatMap((answer) => answer.skillId ?? []),
    transaction,
    userId,
  });

  const recent = await loadRecentSkillAnswers({
    skillIds: answers
      .filter((answer) => savesNotebookMiss(answer))
      .flatMap((answer) => answer.skillId ?? []),
    transaction,
    userId,
  });

  const evidence = await inOrder(answers, (answer) =>
    answer.practiceCredit
      ? getAttemptEvidence({
          ...answer,
          before: answer.skillId ? (memories.current.get(answer.skillId) ?? null) : null,
          transaction,
        })
      : null,
  );

  const attempts = await insertLearnerAttempts(
    answers.map(({ answeredAt, input, itemId, skillId, stepId }, index) => ({
      answeredAt,
      input: { ...input, evidence: evidence[index] ?? null, itemId, skillId, stepId },
    })),
    transaction,
  );

  const withAttempts = answers.flatMap((answer, index) => {
    const attempt = attempts[index];
    return attempt ? [{ ...answer, attempt }] : [];
  });

  await inOrder(withAttempts, ({ attempt, input: { recall } }) =>
    recall ? recordWordRecall(transaction, { recall, today: attempt.localDate, userId }) : null,
  );

  const replays = await loadMissReplays({ answers: withAttempts, transaction, userId });

  const notebook = await loadNotebook({
    targets: getNotebookTargets(answers, replays, attempts),
    transaction,
    userId,
  });

  const batch: AnswerBatch = { memories, notebook, recent, replays, transaction };
  const decided = await inOrder(withAttempts, (answer) => decideAnswer(answer, batch));

  const saved = await writeNotebook(notebook, transaction);
  await writeSkillMemories(memories, transaction);
  const earned = await grantFixGlasses(decided, saved.fixed, { transaction, userId });

  const persisted = decided.map((answer, index) => {
    const fixedMistakes = answer.fix.fixed.flatMap((id) => saved.fixed.get(id) ?? []);

    const mistake = answer.miss
      ? (saved.rows.get(answer.miss.mistake.id) ?? answer.miss.mistake)
      : null;

    const attributed = getAttemptAttribution({
      attempt: answer.attempt,
      cause: answer.miss?.cause ?? null,
      fixedMistakeIds: fixedMistakes.map(({ id }) => id),
      glasses: index === earned.first ? earned.glasses : null,
      notebookMistake: answer.miss?.mistake,
      replayed: answer.fix.replayed || answer.miss?.replayed === true,
    });

    return {
      attributed,
      events: getAnswerEvents({
        answeredAt: answer.answeredAt,
        fixedMistakes,
        isCorrect: answer.input.graded.isCorrect,
        review: answer.review,
        timeZone: answer.input.timeZone,
      }),
      recorded: {
        attempt: attributed ?? answer.attempt,
        fixedMistakeIds: fixedMistakes.map(({ id }) => id),
        learnerSkill: answer.review?.after ?? answer.before,
        mistake,
      },
    };
  });

  await writeAttemptAttributions(
    persisted.flatMap(({ attributed }) => attributed ?? []),
    transaction,
  );

  return persisted.map(({ events, recorded }) => ({ events, recorded }));
}

/** Internal: callers must authorize the learner and grade the answer before supplying input.userId. */
export async function persistLearnerAnswer({
  input,
  transaction,
}: {
  input: LearnerAnswer;
  transaction: TransactionClient;
}): Promise<PersistedLearnerAnswer> {
  const [persisted] = await persistLearnerAnswers({ inputs: [input], transaction });

  if (!persisted) {
    throw new Error("Expected the recorded answer.");
  }

  return persisted;
}

/**
 * Publish only after the enclosing transaction commits, so a rollback has no external effects.
 * `platform` is null for an answer a sweep counts, which no app sent in this request.
 */
export function publishLearnerAnswer({
  events,
  platform,
  userId,
}: {
  events: ReturnType<typeof getAnswerEvents>;
  platform?: AnalyticsPlatform | null;
  userId: string;
}): void {
  revalidateCacheTags([getLearnerModelCacheTag(userId)]);

  if (events.length > 0) {
    after(() => trackLearnerEvents({ events, platform, userId }));
  }
}
