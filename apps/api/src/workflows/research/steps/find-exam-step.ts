import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { isCurrentEdition } from "@zoonk/core/library/exams/blueprint-reading";
import {
  type ExamIdentity,
  findSharedReading,
  toReadingIdentity,
} from "@zoonk/core/library/exams/exam-identity";
import { type ExamReading } from "@zoonk/core/library/exams/exam-reading";
import { findExam, findOrCreateExam } from "@zoonk/core/library/exams/find-exam";
import { findExamJob } from "@zoonk/core/library/exams/find-exam-job";
import { joinExamOfNotice } from "@zoonk/core/library/exams/join-exam-of-notice";
import { type Exam } from "@zoonk/db";

export type ExamLookup = {
  /** The stored reading; null while nobody read a notice for this job, phase or paper. */
  blueprintId: string | null;
  identity: ExamIdentity;
  isCurrent: boolean;
};

/** A stored reading, as a check of its notice names it. */
export type KnownReading = { id: string; identity: ExamIdentity };

type ExamPlan = Pick<ExamResearchPlan, "country" | "language" | "name" | "role" | "searchTerms">;

function toLookup({
  exam,
  plan,
  reading,
}: {
  exam: Exam;
  plan: Pick<ExamPlan, "language" | "role">;
  reading: ExamReading | null;
}): ExamLookup {
  if (reading) {
    return {
      blueprintId: reading.id,
      identity: toReadingIdentity(reading),
      isCurrent: isCurrentEdition({ blueprint: reading, now: new Date() }),
    };
  }

  const { country, id: examId, name, ownerId } = exam;
  const { language, role } = plan;

  return {
    blueprintId: null,
    // A learner's plan can name any board, and whoever reads the notice next would search with it.
    identity: { board: null, country, examId, language, name, ownerId, role },
    isCurrent: false,
  };
}

/**
 * The exam first, by its name alone, then the job, phase or paper the plan wants of it. A goal already
 * on one is never compared again: what the learner picked or was shown stays theirs.
 */
export async function findExamStep({
  contentCountry,
  known,
  ownerId,
  plan,
}: {
  contentCountry: string | null;
  /** What the goal is already on. */
  known?: { examBlueprintId: string | null; examId: string | null };
  ownerId: string | null;
  plan: ExamPlan;
}): Promise<ExamLookup> {
  "use step";

  const { country, language, name, role, searchTerms } = plan;
  const shared = ownerId ? null : known;
  const linked = shared?.examBlueprintId ? await findSharedReading(shared.examBlueprintId) : null;

  const exam =
    (shared?.examId && (await findExam(shared.examId))) ||
    (await findOrCreateExam({ contentCountry, country, language, name, ownerId, searchTerms }));

  const reading = linked ?? (await findExamJob({ exam, languages: [language], role }));
  return toLookup({ exam, plan, reading });
}

/** The exam's reading under its notice's own name for what a learner called another way. */
export async function findNamedReadingStep({
  examId,
  language,
  role,
}: Pick<ExamIdentity, "examId" | "language" | "role">): Promise<KnownReading | null> {
  "use step";

  const exam = await findExam(examId);
  const reading = exam && (await findExamJob({ exam, languages: [language], role }));
  return reading && { id: reading.id, identity: toReadingIdentity(reading) };
}

/** The exam this one's name leads to, when another run or staff merged it meanwhile. */
export async function findKeptExamIdStep(examId: string): Promise<string> {
  "use step";

  return (await findExam(examId))?.id ?? examId;
}

/**
 * Two runs can read one notice at the same moment for an exam each named its own way, so a new
 * reading looks for the other's. The reading that stays when the two exams became one and this
 * reading went with it; null when it's still the exam's own.
 */
export async function joinSavedExamStep({
  examBlueprintId,
  identity: { examId, language, role },
  sourceId,
}: {
  examBlueprintId: string;
  identity: ExamIdentity;
  sourceId: string;
}): Promise<string | null> {
  "use step";

  const exam = await joinExamOfNotice({ examId, sourceId });

  return exam && !(await findSharedReading(examBlueprintId))
    ? ((await findExamJob({ exam, languages: [language], role }))?.id ?? null)
    : null;
}

/** The lookup of an exam nothing was read for, once its notice is known. */
export async function findExamOfNoticeStep({
  lookup,
  sourceId,
}: {
  lookup: ExamLookup;
  sourceId: string | undefined;
}): Promise<ExamLookup> {
  "use step";

  const { examId, language, role } = lookup.identity;

  const exam =
    lookup.blueprintId || !sourceId ? null : await joinExamOfNotice({ examId, sourceId });

  return exam
    ? toLookup({
        exam,
        plan: { language, role },
        reading: await findExamJob({ exam, languages: [language], role }),
      })
    : lookup;
}
