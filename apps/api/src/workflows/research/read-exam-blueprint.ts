import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type NoticeReading } from "@zoonk/core/library/exams/notice-reading";
import { isContradiction } from "@zoonk/core/library/exams/reading-check";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { reconcileExamNotice } from "../freshness/reconcile-exam-notice";
import { prepareNoticeGraphRepairStep, repairNoticePlanStep } from "../goals/steps/notice-steps";
import { forEachNoticeGoal } from "./notice-goals";
import { publishWithExamWords } from "./publish-exam-words";
import { readDomainSharesStep } from "./steps/domain-shares-step";
import { ensureExamWords, listExamWordLanguagesStep } from "./steps/exam-words-steps";
import { extractBlueprint } from "./steps/extract-blueprint-step";
import { findNamedReadingStep } from "./steps/find-exam-step";
import { findNoticeReadingStep } from "./steps/is-notice-read-step";
import { refreshFollowerSummariesStep } from "./steps/link-goal-step";
import { readNoticeRolesStep } from "./steps/notice-roles-step";
import { readPartNumbersStep } from "./steps/part-numbers-step";
import {
  saveBlueprintStep,
  setAsideNoticeStep,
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

/** Refusing a notice leaves its learners without their exam, so a second model has to agree. */
async function findRoleInNotice(input: Parameters<typeof readNoticeRolesStep>[0]) {
  const first = await readNoticeRolesStep(input);
  return first.asked.length > 0 ? first : readNoticeRolesStep({ ...input, confirm: true });
}

type NoticeInput = {
  identity: ExamIdentity;
  input: Omit<Parameters<typeof extractBlueprint>[0], "exam">;
  isNew: boolean;
};

/** Nobody said which of the notice's jobs the exam is for, so its reading doesn't wait to hear them. */
async function readWholeNotice({ identity, input, isNew }: NoticeInput) {
  const exam = formatExamName(identity);

  const [reading, found] = await Promise.all([
    extractBlueprintWithCorrections({ ...input, exam }),
    // They only say what the exam's page is for, so a reading is saved without them.
    readNoticeRolesStep({ ...input, exam, role: null }).catch(async (error: unknown) => {
      await reportFromWorkflow("Reading the jobs of an exam's notice failed", { error });
      return null;
    }),
  ]);

  return {
    identity: isNew && found ? { ...identity, role: found.role } : identity,
    reading,
    roles: found?.roles ?? [],
  };
}

/**
 * Null when the notice doesn't have the exam's role: asked for it anyway, the reading takes the
 * closest one's subjects as its own. A new reading goes by the notice's name for the role, never the
 * learner's words, and the exam may have been read for it under that name already.
 */
async function readNoticeForRole({
  identity,
  input,
  isNew,
  notDownloaded,
  role,
}: NoticeInput & { notDownloaded: readonly string[]; role: string }) {
  const found = await findRoleInNotice({ ...input, exam: identity.name, role });

  if (found.asked.length === 0) {
    // A part that couldn't be downloaded may have the role, so the next check looks again.
    if (found.sourceHash && notDownloaded.length === 0) {
      await setAsideNoticeStep({ identity, sourceHash: found.sourceHash });
    }

    return null;
  }

  const named = isNew ? { ...identity, role: found.role } : identity;
  const known = named.role === role ? null : await findNamedReadingStep(named);

  if (known) {
    return { known };
  }

  return {
    identity: named,
    reading: await extractBlueprintWithCorrections({ ...input, exam: formatExamName(named) }),
    roles: found.roles,
  };
}

/** A learner's own upload is read for whatever role they gave: asked for the notice, they'd bring it back. */
async function readNotice(notice: NoticeInput & { notDownloaded: readonly string[] }) {
  const { identity, input } = notice;
  const { ownerId, role } = identity;

  if (ownerId) {
    const exam = formatExamName(identity);

    return {
      identity,
      reading: await extractBlueprintWithCorrections({ ...input, exam }),
      roles: [],
    };
  }

  return role ? readNoticeForRole({ ...notice, role }) : readWholeNotice(notice);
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

  if ("known" in noticed) {
    return { examBlueprintId: noticed.known, saved: null };
  }

  const { identity, reading, roles } = noticed;
  const read = { ...documents, exam: formatExamName(identity) };

  if (reading.wholeExamSubjects) {
    await setAsideReadingStep({ identity, problem: reading.wholeExamSubjects, reading });
    return null;
  }

  if (isNew && !reading.usable) {
    return null;
  }

  // Shares only refine the plan, so a reading whose share read fails is saved without them.
  const withShares = await readDomainSharesStep({ ...read, reading }).catch(
    async (error: unknown) => {
      await reportFromWorkflow("Reading an exam's domain shares failed", { error });
      return reading;
    },
  );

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
        roles,
        sourceId: noticeId,
      }),
    analytics,
    background ? "later" : "learner",
  );

  await refreshFollowerSummariesStep(saved.examBlueprintId);

  if (background || !shared) {
    await reconcileReadExamBlueprint({ analytics, exceptGoalId, saved, shared });
  }

  return { examBlueprintId: saved.examBlueprintId, saved };
}
