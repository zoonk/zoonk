import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { isContradiction } from "@zoonk/core/library/exams/reading-check";
import { reconcileExamNotice } from "../freshness/reconcile-exam-notice";
import {
  listNoticeGoalsStep,
  logNoticeRepairFailureStep,
  prepareNoticeGraphRepairStep,
  repairNoticePlanStep,
} from "../goals/steps/notice-steps";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import { keepExamWordsWhole } from "./exam-words";
import { readDomainSharesStep } from "./steps/domain-shares-step";
import { extractBlueprint } from "./steps/extract-blueprint-step";
import { findNoticeReadingStep } from "./steps/is-notice-read-step";
import { refreshFollowerSummariesStep } from "./steps/link-goal-step";
import {
  readIncomingExamWordsStep,
  saveBlueprintStep,
  setAsideReadingStep,
  writeNoticeStep,
} from "./steps/save-blueprint-step";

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

  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last one's goal.
    const page = await listNoticeGoalsStep({ after, examBlueprintId, exceptGoalId });

    for (const goalId of page.goalIds) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- One replan per blueprint at a time.
        await repairNoticePlanStep({
          blueprintId: examBlueprintId,
          droppedSkillIds,
          goalId,
          movesExamDays,
          noticeId,
        });
      } catch (error) {
        // oxlint-disable-next-line no-await-in-loop -- Report a failed goal before continuing.
        await logNoticeRepairFailureStep({
          blueprintId: examBlueprintId,
          error: String(error),
          goalId,
        });
      }
    }

    after = page.next;
  } while (after);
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

async function prepareNoticeWords({
  analytics,
  board,
  identity,
  notDownloaded,
  reading,
  wait,
}: Parameters<typeof writeNoticeStep>[0] & {
  board: string | null;
  notDownloaded: string[];
  wait: "later" | "learner";
}) {
  const [pending, notice] = await Promise.all([
    readIncomingExamWordsStep({ board, content: reading.content, identity, notDownloaded }),
    writeNoticeStep({ analytics, identity, reading }),
  ]);

  if (pending) {
    await keepExamWordsWhole({
      analytics,
      examBlueprintId: pending.examBlueprintId,
      incoming: {
        ...pending.incoming,
        ...(notice && { captions: [{ kind: "changeNotice", text: notice.message }] }),
      },
      wait,
    });
  }

  return notice;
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

  const stored = isNew ? null : await findNoticeReadingStep({ identity, sourceId: noticeId });

  if (stored?.read && !force) {
    return null;
  }

  const shared = identity.ownerId === null;
  const corrections = stored?.problems ?? [];
  const read = { analytics, background, exam: describeExam(identity), shared, sourceIds };
  const reading = await extractBlueprintWithCorrections({ ...read, corrections });

  if (reading.wholeExamSubjects) {
    await setAsideReadingStep({ identity, problem: reading.wholeExamSubjects, reading });
    return null;
  }

  if (isNew && !reading.usable) {
    return null;
  }

  // Shares only refine the plan, so a reading whose share read fails is saved without them.
  const withShares = await readDomainSharesStep({ ...read, reading }).catch(() => reading);

  const notice = await prepareNoticeWords({
    analytics,
    board,
    identity,
    notDownloaded,
    reading: withShares,
    wait: background ? "later" : "learner",
  });

  const saved = await saveBlueprintStep({
    board,
    check: shared && reading.problems ? { problems: reading.problems } : null,
    identity,
    notDownloaded,
    notice,
    reading: withShares,
    reread: force,
    sourceId: noticeId,
  });

  await refreshFollowerSummariesStep(saved.examBlueprintId);

  if (background || !shared) {
    await reconcileReadExamBlueprint({ analytics, exceptGoalId, saved, shared });
  }

  return saved;
}
