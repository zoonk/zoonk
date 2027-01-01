import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type NoticeReading } from "@zoonk/core/library/exams/notice-reading";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { reconcileExamNotice } from "../freshness/reconcile-exam-notice";
import { prepareNoticeGraphRepairStep, repairNoticePlanStep } from "../goals/steps/notice-steps";
import { forEachNoticeGoal } from "./notice-goals";
import { publishWithExamWords } from "./publish-exam-words";
import { type NewReading, type NoticeInput, readNotice } from "./read-notice";
import { readDomainSharesStep } from "./steps/domain-shares-step";
import { ensureExamWords, listExamWordLanguagesStep } from "./steps/exam-words-steps";
import { joinSavedExamStep } from "./steps/find-exam-step";
import { findNoticeReadingStep } from "./steps/is-notice-read-step";
import { refreshFollowerSummariesStep } from "./steps/link-goal-step";
import { readPartNumbersStep } from "./steps/part-numbers-step";
import {
  saveBlueprintStep,
  setAsideReadingStep,
  writeNoticeStep,
} from "./steps/save-blueprint-step";

const NOT_READ: NoticeReading = { confirmed: null, problems: [], read: false };

export type SavedBlueprint = {
  examBlueprintId: string;
  movesExamDays: boolean;
  noticeId: string | null;
};

/** `saved` is null when the notice names a job the exam already has, so nothing was read again. */
type NoticeOutcome = { examBlueprintId: string; saved: SavedBlueprint | null };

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
  const languages = await listExamWordLanguagesStep(examBlueprintId);

  // oxlint-disable-next-line zoonk/no-silent-catch -- A language whose wording fails stays owed, and the daily sweep words it again.
  await Promise.allSettled(
    languages.map((language) =>
      ensureExamWords({ analytics, examBlueprintId, language, wait: "later" }),
    ),
  );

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

async function readShares(
  input: Parameters<typeof readDomainSharesStep>[0],
): Promise<Parameters<typeof readDomainSharesStep>[0]["reading"]> {
  // Shares only refine the plan, so a reading whose share read fails is saved without them.
  const withShares = await readDomainSharesStep(input).catch(async (error: unknown) => {
    await reportFromWorkflow("Reading an exam's domain shares failed", { error });
    return input.reading;
  });

  // A subject's numbers per part only refine its share, so a reading whose read of them fails after
  // its retries is saved without them, with the failure on record.
  return readPartNumbersStep({ ...input, reading: withShares }).catch(async (error: unknown) => {
    await reportFromWorkflow("Reading an exam's numbers per part failed", { error });
    return withShares;
  });
}

/** Null when staff merged the job into another while its notice was read. */
async function publishReading({
  board,
  documents,
  exceptGoalId,
  force,
  isNew,
  notDownloaded,
  noticed: { identity, reading, roles },
  noticeId,
}: {
  board: string | null;
  documents: Pick<NoticeInput["input"], "analytics" | "background" | "shared" | "sourceIds">;
  exceptGoalId: string | null;
  force: boolean;
  isNew: boolean;
  notDownloaded: string[];
  noticed: NewReading;
  noticeId: string;
}): Promise<NoticeOutcome | null> {
  const { analytics, background, shared } = documents;
  const complete = await readShares({ ...documents, exam: formatExamName(identity), reading });

  const notice = await writeNoticeStep({ analytics, identity, reading: complete });

  const saved = await publishWithExamWords(
    (deferred) =>
      saveBlueprintStep({
        board,
        check: shared && reading.problems ? { problems: reading.problems } : null,
        deferred,
        identity,
        isNew,
        notDownloaded,
        notice,
        reading: complete,
        reread: force,
        roles,
        sourceId: noticeId,
      }),
    analytics,
    background ? "later" : "learner",
  );

  if (!saved) {
    return null;
  }

  const { examBlueprintId } = saved;

  const joined =
    isNew && shared
      ? await joinSavedExamStep({ examBlueprintId, identity, sourceId: noticeId })
      : null;

  if (joined) {
    return { examBlueprintId: joined, saved: null };
  }

  await refreshFollowerSummariesStep(examBlueprintId);

  if (background || !shared) {
    await reconcileReadExamBlueprint({ analytics, exceptGoalId, saved, shared });
  }

  return { examBlueprintId, saved };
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
  identity: asked,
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
}): Promise<NoticeOutcome | null> {
  const [noticeId] = sourceIds;

  if (!noticeId) {
    return null;
  }

  const stored = isNew
    ? NOT_READ
    : await findNoticeReadingStep({ identity: asked, sourceId: noticeId });

  if (stored.read && !force) {
    return null;
  }

  const shared = asked.ownerId === null;
  const documents = { analytics, background, shared, sourceIds };
  // Plans, exam words and skill graphs know subjects by name, so a re-read keeps the stored names.
  const earlier = {
    confirmed: stored.confirmed,
    corrections: stored.problems,
    namedSubjects: stored.confirmed?.subjects.map((subject) => subject.name),
  };
  // A learner's research has no later check to try again, so a reading that fails after its retries
  // counts as one that found nothing usable, and the learner is asked for the notice.
  const noticed = await readNotice({
    identity: asked,
    input: { ...documents, ...earlier },
    isNew,
    notDownloaded,
  }).catch(async (error: unknown) => {
    if (background) {
      throw error;
    }

    await reportFromWorkflow("Reading an exam's notice failed", { error });
    return null;
  });

  if (!noticed) {
    return null;
  }

  // This can be a newer notice than the one the job was read from.
  if ("known" in noticed) {
    const { id, identity } = noticed.known;

    const reread = await readExamBlueprint({
      analytics,
      background,
      board,
      exceptGoalId,
      identity,
      isNew: false,
      notDownloaded,
      sourceIds,
    });

    return reread ?? { examBlueprintId: id, saved: null };
  }

  const { identity, reading } = noticed;

  if (reading.wholeExamSubjects) {
    await setAsideReadingStep({ identity, problem: reading.wholeExamSubjects, reading });
    return null;
  }

  if (isNew && !reading.usable) {
    return null;
  }

  return publishReading({
    board,
    documents,
    exceptGoalId,
    force,
    isNew,
    notDownloaded,
    noticeId,
    noticed,
  });
}
