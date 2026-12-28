import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { namesOwnMaterial } from "@zoonk/ai/tasks/goals/own-material";
import { type GoalUnderstanding, understandGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../cache/tags";
import {
  type GoalClarification,
  composeGoalWords,
  readClarifications,
} from "../../goals/goal-clarifications";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { isUnsafePrompt } from "../../library/identity/unsafe-prompt";
import { completeDraft } from "./_utils/complete-draft";
import { loadDraftMaterial } from "./_utils/draft-material";
import { type ExamLookup, type FoundExam, listExamLookups } from "./_utils/exam-facts";
import { parseStoredUnderstanding } from "./_utils/onboarding-draft";
import {
  findCachedUnderstanding,
  readingKey,
  saveUnderstanding,
} from "./_utils/understanding-cache";
import { getLearnerToday } from "./_utils/understanding-view";
import { type MaterialIntent } from "./onboarding-contract";
import { formatReadingMaterial } from "./reading-material";

export {
  type ExamCandidate,
  type ExamLookup,
  type ExamMatch,
  type FoundExam,
  type StoredExam,
  type StoredExamSearch,
  decideStoredExam,
  readMatchedExam,
  searchExamDates,
  searchStoredExam,
} from "./_utils/exam-facts";
export { readWordedExam } from "./_utils/worded-exam";

/** System-workflow input only, after prepareGoalUnderstandingRun authorized the learner; does not read a session. */
export type UnderstandingRunDraft = {
  clarifications: GoalClarification[];
  id: string;
  language: string;
  materialIntent: MaterialIntent | null;
  organizationId: string | null;
  prompt: string;
  /** Ids only: the material's text is read inside the step that sends it to the model. */
  sourceIds: string[];
  status: "failed" | "understanding" | "understood";
  timeZone: string;
  userId: string;
};

type Provenance = { model: string; promptVersion: string; runId: string };

export type UnderstoodWords = { provenance: Provenance; result: GoalUnderstanding };

/** `exams` has one entry per goal, in order: null for a goal that names no exam. */
export type GoalReading = { exams: (ExamLookup | null)[]; result: GoalUnderstanding };

const SERVICE_TIER = chooseServiceTier({ wait: "learner" });

/** The draft a run reads; null when it's gone, with the learner's account. */
export async function loadUnderstandingDraft(
  draftId: string,
): Promise<UnderstandingRunDraft | null> {
  const draft = await db.query.onboardingDrafts.findFirst({
    columns: {
      clarifications: true,
      id: true,
      language: true,
      materialIntent: true,
      organizationId: true,
      prompt: true,
      sourceIds: true,
      status: true,
      timeZone: true,
      userId: true,
    },
    where: { id: draftId },
  });

  return draft ? { ...draft, clarifications: readClarifications(draft.clarifications) } : null;
}

/** Retain the run identity so refreshes follow it without starting another. */
export async function recordUnderstandingRun({
  draftId,
  runId,
}: {
  draftId: string;
  runId: string;
}): Promise<void> {
  const draft = await db.query.onboardingDrafts.findFirst({ where: { id: draftId } });

  if (!draft) {
    return;
  }

  const recorded = await writeLearnerChange({ userId: draft.userId }, async (tx) => {
    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ runId })
          .where(
            matching.onboardingDrafts({
              OR: [{ runId: { isNull: true } }, { runId: { ne: runId } }],
              id: draftId,
              userId: draft.userId,
            }),
          )
      ).rowCount ?? 0;

    return count === 0 ? unchanged(false) : true;
  });

  if (recorded) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(draft.userId)]);
  }
}

function hasMaterial(draft: UnderstandingRunDraft): boolean {
  return draft.sourceIds.length > 0;
}

function toReading({
  draft,
  result,
}: {
  draft: UnderstandingRunDraft;
  result: GoalUnderstanding;
}): GoalReading {
  const exams = listExamLookups({
    language: draft.language,
    today: getLearnerToday(draft.timeZone),
    understanding: result,
    words: composeGoalWords(draft),
  });

  if (!hasMaterial(draft)) {
    return { exams, result };
  }

  // A test on the learner's own material has no public dates, but a public exam they name does.
  const words = normalizeString(composeGoalWords(draft));

  return {
    exams: exams.map((lookup) =>
      lookup && words.includes(normalizeString(lookup.exam.examName)) ? lookup : null,
    ),
    result,
  };
}

/**
 * Today's reading of the same words, reused without a model call and without saving it again; null
 * when none is kept. Words sent with material are never read from or kept for the words alone.
 */
export async function findKeptReading(draft: UnderstandingRunDraft): Promise<GoalReading | null> {
  if (hasMaterial(draft)) {
    return null;
  }

  const cached = await findCachedUnderstanding({
    language: draft.language,
    normalizedPrompt: readingKey(draft),
    now: new Date(),
    userId: draft.userId,
  });

  return cached ? toReading({ draft, result: cached }) : null;
}

async function readMaterial(draft: UnderstandingRunDraft) {
  const sources = await loadDraftMaterial(draft);
  const overview = formatReadingMaterial({ sources });
  return { intent: draft.materialIntent, overview };
}

export async function understandGoalWords(draft: UnderstandingRunDraft): Promise<UnderstoodWords> {
  const understood = await understandGoal({
    analytics: { contentScope: "personal", distinctId: draft.userId },
    clarifications:
      composeGoalWords({ clarifications: draft.clarifications, prompt: "" }).trim() || undefined,
    goal: draft.prompt,
    language: draft.language,
    material: hasMaterial(draft) ? await readMaterial(draft) : null,
    serviceTier: SERVICE_TIER,
    today: getLearnerToday(draft.timeZone),
  });

  const { model, promptVersion, runId } = understood.provenance;

  return { provenance: { model, promptVersion, runId }, result: understood.data };
}

export async function isUnsafeGoal(draft: UnderstandingRunDraft): Promise<boolean> {
  return isUnsafePrompt({ prompt: composeGoalWords(draft), userId: draft.userId });
}

export async function lacksOwnMaterial(draft: UnderstandingRunDraft): Promise<boolean> {
  if (hasMaterial(draft)) {
    return false;
  }

  const { ownMaterial } = await namesOwnMaterial({
    analytics: { contentScope: "personal", distinctId: draft.userId },
    goal: composeGoalWords(draft),
  });

  return ownMaterial;
}

/**
 * Offered only where the plan would follow it: a language's course is shared, a public exam is
 * planned from its notice, and nothing says which of several goals the material is for.
 */
function withMaterialOffer(result: GoalUnderstanding): GoalUnderstanding {
  if (result.route === "unclear") {
    return { ...result, offersMaterial: true };
  }

  if (result.route !== "goals" || result.goals.length > 1) {
    return result;
  }

  const [goal] = result.goals;
  const follows = goal?.kind === "learn" || (goal?.kind === "exam" && !goal.examName);
  return follows ? { ...result, offersMaterial: true } : result;
}

function decideReading({
  lacksMaterial,
  unsafe,
  words,
}: {
  lacksMaterial: boolean;
  unsafe: boolean;
  words: UnderstoodWords;
}): GoalUnderstanding {
  if (unsafe) {
    return { route: "unsafe" };
  }

  return lacksMaterial ? withMaterialOffer(words.result) : words.result;
}

/** The draft as it's saved: a guest who makes an account while it's read takes it along, and the guest is gone. */
async function withCurrentLearner(draft: UnderstandingRunDraft): Promise<UnderstandingRunDraft> {
  const { userId } = foundRow(
    await db.query.onboardingDrafts.findFirst({
      columns: { userId: true },
      where: { id: draft.id },
    }),
  );

  return { ...draft, userId };
}

/** A declined unsafe intent overrides the understanding route; a reading of the words alone is kept for the learner's same words today. */
export async function saveGoalReading({
  draft,
  lacksMaterial,
  unsafe,
  words,
}: {
  draft: UnderstandingRunDraft;
  lacksMaterial: boolean;
  unsafe: boolean;
  words: UnderstoodWords;
}): Promise<GoalReading> {
  const result = decideReading({ lacksMaterial, unsafe, words });

  if (!hasMaterial(draft)) {
    const { userId } = await withCurrentLearner(draft);

    await saveUnderstanding({
      language: draft.language,
      normalizedPrompt: readingKey(draft),
      provenance: words.provenance,
      result,
      userId,
    });
  }

  return toReading({ draft, result });
}

export type UnderstoodLanguagePair = { language: string; targetLanguage: string };

/** Saves the draft card with what the run found for each goal's exam; returns language pairs needing level-test preparation. */
export async function completeUnderstandingDraft({
  draft,
  exams,
  understanding: result,
  platform,
}: {
  draft: UnderstandingRunDraft;
  exams: (FoundExam | null)[];
  understanding: GoalUnderstanding;
  platform?: AnalyticsPlatform | null;
}): Promise<UnderstoodLanguagePair[]> {
  const completed = await completeDraft({
    draft: await withCurrentLearner(draft),
    exams,
    platform,
    understanding: result,
  });

  const understanding = parseStoredUnderstanding(completed.understanding);

  if (understanding?.status !== "goals") {
    return [];
  }

  return understanding.goals.flatMap(({ draft: goal }) =>
    goal.kind === "language" && goal.targetLanguage
      ? [{ language: goal.language, targetLanguage: goal.targetLanguage }]
      : [],
  );
}

export async function failUnderstandingDraft(draftId: string): Promise<void> {
  const draft = await db.query.onboardingDrafts.findFirst({ where: { id: draftId } });

  if (!draft) {
    return;
  }

  const failed = await writeLearnerChange({ userId: draft.userId }, async (tx) => {
    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ status: "failed" })
          .where(
            matching.onboardingDrafts({
              id: draftId,
              status: "understanding",
              userId: draft.userId,
            }),
          )
      ).rowCount ?? 0;

    return count === 0 ? unchanged(false) : true;
  });

  if (failed) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(draft.userId)]);
  }
}
