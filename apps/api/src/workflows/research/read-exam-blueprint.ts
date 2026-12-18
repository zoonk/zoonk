import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type NoticeReading } from "@zoonk/core/library/exams/notice-reading";
import { isContradiction } from "@zoonk/core/library/exams/reading-check";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { reconcileExamNotice } from "../freshness/reconcile-exam-notice";
import { prepareNoticeGraphRepairStep, repairNoticePlanStep } from "../goals/steps/notice-steps";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import { keepExamWordsWhole } from "./exam-words";
import { forEachNoticeGoal } from "./notice-goals";
import { publishWithExamWords } from "./publish-exam-words";
import { readDomainSharesStep } from "./steps/domain-shares-step";
import { extractBlueprint } from "./steps/extract-blueprint-step";
import { findNoticeReadingStep } from "./steps/is-notice-read-step";
import { refreshFollowerSummariesStep } from "./steps/link-goal-step";
import { readPartNumbersStep } from "./steps/part-numbers-step";
import {
  saveBlueprintStep,
  setAsideReadingStep,
  writeNoticeStep,
} from "./steps/save-blueprint-step";

const NOT_READ: NoticeReading = { problems: [], read: false, subjects: [] };

export type SavedBlueprint = {
  created: boolean;
  examBlueprintId: string;
  movesExamDays: boolean;
  noticeId: string | null;
};

export async function reconcileReadExamBlueprint({
  analytics,
  exceptGoalId,
  saved,
  shared,
}: {
  analytics: ResearchAnalytics;
  exceptGoalId: string | null;
  saved: SavedBlueprint;
  shared: boolean;
}): Promise<void> {
  try {
    if (shared) {
      await reconcileExamNotice({ analytics, examBlueprintId: saved.examBlueprintId });
    }
  } finally {
    await updateExamNoticePlans({
      analytics,
      examBlueprintId: saved.examBlueprintId,
      exceptGoalId,
      movesExamDays: saved.movesExamDays,
      noticeId: saved.noticeId,
    });
  }
}

export function describeExam(identity: ExamIdentity): string {
  return formatExamName(identity);
}

export async function updateExamNoticePlans({
  analytics = { contentScope: "shared" },
  droppedSkillIds,
  examBlueprintId,
  exceptGoalId,
  movesExamDays,
  noticeId,
}: {
  analytics?: ResearchAnalytics;
  droppedSkillIds?: string[];
  examBlueprintId: string;
  exceptGoalId: string | null;
  movesExamDays: boolean;
  noticeId: string | null;
}): Promise<void> {
  // A plan keeps the names it reads here, so the notice's new text is worded first.
  await keepExamWordsWhole({ analytics, examBlueprintId, wait: "later" });

  // Prunes the shared graphs once; each plan's repair then reads its language's as it stands.
  if (!(await prepareNoticeGraphRepairStep(examBlueprintId))) {
    return;
  }

  await forEachNoticeGoal({
    examBlueprintId,
    exceptGoalId,
    update: (goalId) =>
      repairNoticePlanStep({
        blueprintId: examBlueprintId,
        droppedSkillIds,
        goalId,
        movesExamDays,
        noticeId,
      }),
  });
}

async function extractBlueprintWithCorrections(input: Parameters<typeof extractBlueprint>[0]) {
  const first = await extractBlueprint(input);

  const contradiction =
    first.wholeExamSubjects ?? first.problems?.find((problem) => isContradiction(problem));

  const isCorrected = input.corrections?.some((problem) => isContradiction(problem));

  // A reading whose counts contradict the exam's is worth one more reading told what they are,
  // since a planner would teach every version or specialty as compulsory.
  return contradiction && !isCorrected
    ? extractBlueprint({ ...input, corrections: first.problems ?? [contradiction] })
    : first;
}

/**
 * Never reads a notice the blueprint was already read from, whatever instructions would read it;
 * only an admin's `force` does.
 */
export async function readExamBlueprint({
  analytics,
  board = null,
  exceptGoalId = null,
  force = false,
  identity,
  isNew,
  background,
  notDownloaded = [],
  sourceIds,
}: {
  analytics: ResearchAnalytics;
  /** The board the search for these documents named, when one did. */
  board?: string | null;
  exceptGoalId?: string | null;
  force?: boolean;
  identity: ExamIdentity;
  isNew: boolean;
  background: boolean;
  /** Addresses of the notice's required documents the search couldn't download. */
  notDownloaded?: string[];
  sourceIds: string[];
}): Promise<SavedBlueprint | null> {
  const [noticeId] = sourceIds;

  if (!noticeId) {
    return null;
  }

  const stored = isNew ? NOT_READ : await findNoticeReadingStep({ identity, sourceId: noticeId });

  if (stored.read && !force) {
    return null;
  }

  const shared = identity.ownerId === null;
  const read = { analytics, background, exam: describeExam(identity), shared, sourceIds };
  // Plans, exam words and skill graphs know subjects by name, so a re-read keeps the stored names.
  const earlier = { corrections: stored.problems, namedSubjects: stored.subjects };
  // A learner's research has no later check to try again, so a reading that fails after its retries
  // counts as one that found nothing usable, and the learner is asked for the notice.
  const reading = await extractBlueprintWithCorrections({ ...read, ...earlier }).catch(
    async (error: unknown) => {
      if (background) {
        throw error;
      }

      await reportFromWorkflow("Reading an exam's notice failed", { error });
      return null;
    },
  );

  if (!reading) {
    return null;
  }

  if (reading.wholeExamSubjects) {
    await setAsideReadingStep({ identity, problem: reading.wholeExamSubjects, reading });
    return null;
  }

  if (isNew && !reading.usable) {
    return null;
  }

  // Shares only refine the plan, so a reading whose share read fails is saved without them.
  const shares = await readDomainSharesStep({ ...read, reading }).catch(async (error: unknown) => {
    await reportFromWorkflow("Reading an exam's domain shares failed", { error });
    return { reading, unkept: [] };
  });

  if (shares.unkept.length > 0) {
    await reportFromWorkflow("An exam's stated domain shares failed their checks", {
      error: new Error(shares.unkept.join("; ")),
    });
  }

  const withShares = shares.reading;

  // A subject's numbers per part only refine its share, so a reading whose read of them fails after
  // its retries is saved without them, with the failure on record.
  const withPartNumbers = await readPartNumbersStep({ ...read, reading: withShares }).catch(
    async (error: unknown) => {
      await reportFromWorkflow("Reading an exam's numbers per part failed", { error });
      return withShares;
    },
  );

  const notice = await writeNoticeStep({ analytics, identity, reading: withPartNumbers });

  const saved = await publishWithExamWords(
    (deferred) =>
      saveBlueprintStep({
        board,
        check: shared && reading.problems ? { problems: reading.problems } : null,
        deferred,
        identity,
        notDownloaded,
        notice,
        reading: withPartNumbers,
        reread: force,
        sourceId: noticeId,
      }),
    analytics,
    background ? "later" : "learner",
  );

  await refreshFollowerSummariesStep(saved.examBlueprintId);

  if (background || !shared) {
    await reconcileReadExamBlueprint({ analytics, exceptGoalId, saved, shared });
  }

  return saved;
}
