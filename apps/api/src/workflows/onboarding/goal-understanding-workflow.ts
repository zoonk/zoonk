import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { GOAL_UNDERSTANDING_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import {
  type ExamLookup,
  type FoundExam,
  type GoalReading,
  type StoredExamSearch,
  type UnderstandingRunDraft,
} from "@zoonk/core/view-models/onboarding/goal-understanding-run";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata } from "workflow";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { wordExamReadings } from "../research/word-exam-readings";
import {
  classifyGoalIntentStep,
  completeUnderstandingStep,
  decideStoredExamStep,
  failUnderstandingStep,
  findKeptReadingStep,
  lacksOwnMaterialStep,
  readStoredExamStep,
  recordUnderstandingRunStep,
  saveGoalReadingStep,
  searchExamDatesStep,
  searchStoredExamStep,
  searchStoredJobStep,
  understandGoalStep,
  understandingProgressStep,
} from "./steps/goal-understanding-steps";

async function readGoal(draft: UnderstandingRunDraft): Promise<GoalReading> {
  const kept = await findKeptReadingStep(draft);

  if (kept) {
    return kept;
  }

  if (draft.sourceIds.length > 0) {
    await waitForMaterialReading({ kind: "sources", sourceIds: draft.sourceIds });
  }

  const [words, unsafe, lacksMaterial] = await Promise.all([
    understandGoalStep(draft),
    classifyGoalIntentStep(draft),
    // oxlint-disable-next-line zoonk/no-silent-catch -- Without an answer the goal is planned from its words, as if they named no material.
    lacksOwnMaterialStep(draft).catch(() => false),
  ]);

  return saveGoalReadingStep({ draft, lacksMaterial, unsafe, words });
}

/** Each comparison is a model call of its own; null when none is the learner's exam, or job. */
async function decideStored({ candidates, id, request }: StoredExamSearch): Promise<string | null> {
  if (id) {
    return id;
  }

  const matches = await Promise.all(
    candidates.map((candidate) => decideStoredExamStep({ candidate, request })),
  );

  const [likeliest] = matches
    .filter((match) => match !== null)
    .toSorted((first, second) => second.probability - first.probability);

  return likeliest?.id ?? null;
}

/** The notice read for the learner's job, phase or paper; never picked for them when they named none. */
async function findStoredJob({
  examId,
  lookup,
}: {
  examId: string;
  lookup: ExamLookup;
}): Promise<string | null> {
  return lookup.asksJob ? null : decideStored(await searchStoredJobStep({ examId, lookup }));
}

/**
 * The exam is shown only in the learner's language: its notice for them, or what they pick from when
 * they named none. One whose words can't be written is left out, as if none were stored: research
 * words it again once the goal exists.
 */
async function findStoredExam({
  lookup,
  userId,
}: {
  lookup: ExamLookup;
  userId: string;
}): Promise<Pick<FoundExam, "examId" | "stored">> {
  const examId = await decideStored(await searchStoredExamStep(lookup));

  if (!examId) {
    return { examId, stored: null };
  }

  const { language } = lookup;
  const analytics = { contentScope: "shared", distinctId: userId } as const;
  const blueprintId = await findStoredJob({ examId, lookup });

  if (blueprintId) {
    await ensureExamWords({ analytics, examBlueprintId: blueprintId, language, wait: "learner" });
    return { examId, stored: await readStoredExamStep({ blueprintId, lookup }) };
  }

  if (!lookup.exam.role) {
    await wordExamReadings({ analytics, examId, language, wait: "learner" });
  }

  return { examId, stored: null };
}

/** A lookup step that gives up leaves the date to be confirmed instead of failing the card: full notice research still runs after the goal is created. */
async function findExam({
  lookup,
  userId,
}: {
  lookup: ExamLookup;
  userId: string;
}): Promise<FoundExam> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Full research runs once the goal exists.
  const { examId, stored } = await findStoredExam({ lookup, userId }).catch(() => ({
    examId: null,
    stored: null,
  }));

  // oxlint-disable-next-line zoonk/no-silent-catch -- The date shows as to be confirmed until the goal's notice research finds it.
  const searched = await searchExamDatesStep({ lookup, stored, userId }).catch(() => []);

  return { examId, lookup, searched, stored };
}

async function findExams({
  draft,
  reading,
}: {
  draft: UnderstandingRunDraft;
  reading: GoalReading;
}): Promise<(FoundExam | null)[]> {
  if (reading.exams.every((lookup) => lookup === null)) {
    return [];
  }

  await understandingProgressStep({ entityId: draft.id, status: "started", step: "findExamDates" });

  return Promise.all(
    reading.exams.map(async (lookup) => lookup && findExam({ lookup, userId: draft.userId })),
  );
}

async function understandDraft(
  draft: UnderstandingRunDraft,
  platform?: AnalyticsPlatform | null,
): Promise<void> {
  if (draft.status === "understood") {
    return;
  }

  try {
    const reading = await readGoal(draft);
    const exams = await findExams({ draft, reading });

    await completeUnderstandingStep({
      draft,
      exams,
      platform: platform ?? null,
      understanding: reading.result,
    });
  } catch (error) {
    await Promise.all([
      failUnderstandingStep(draft.id),
      understandingProgressStep(
        {
          entityId: draft.id,
          reason: "aiGenerationFailed",
          status: "error",
          step: WORKFLOW_ERROR_STEP,
        },
        { last: true },
      ),
    ]);

    throw error;
  }
}

export type GoalUnderstandingRunResult = { draftId: string; status: "missing" | "understood" };

export function getGoalUnderstandingToken(draftId: string): string {
  return `goal-understanding:${draftId}`;
}

export async function goalUnderstandingWorkflow({
  draftId,
  platform,
}: {
  draftId: string;
  platform?: AnalyticsPlatform | null;
}): Promise<GoalUnderstandingRunResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const draft = await recordUnderstandingRunStep({ draftId, runId: workflowRunId });

  if (!draft) {
    await understandingProgressStep(
      { entityId: draftId, reason: "notFound", status: "error", step: WORKFLOW_ERROR_STEP },
      { last: true },
    );

    return { draftId, status: "missing" };
  }

  await understandDraft(draft, platform);

  await understandingProgressStep(
    { entityId: draftId, status: "completed", step: GOAL_UNDERSTANDING_READY_STEP },
    { last: true },
  );

  return { draftId, status: "understood" };
}
