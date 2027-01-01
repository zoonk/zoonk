import { formatExamName } from "@zoonk/core/exams/exam-name";
import {
  type ReadingCheck,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type BlueprintReading } from "@zoonk/core/library/exams/extract-blueprint";
import { listJobOptions } from "@zoonk/core/library/exams/notice-jobs";
import { setAsideNoticeReading } from "@zoonk/core/library/exams/notice-reading";
import {
  type BlueprintNotice,
  saveExamBlueprint,
  updateExamBlueprint,
} from "@zoonk/core/library/exams/save-exam-blueprint";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { recordReusePolicy } from "@zoonk/core/library/sources/record-reuse-policy";
import { writeBlueprintNotice } from "@zoonk/core/library/sources/write-source-notice";
import { logInfo, reportFailure } from "@zoonk/utils/logger";

export async function writeNoticeStep(input: Parameters<typeof writeBlueprintNotice>[0]) {
  "use step";
  return writeBlueprintNotice(input);
}

type ReadingCheckInput = Omit<ReadingCheck, "checkedAt">;

/** What was learned beside the reading: its check, and which options of a whole notice are its jobs. */
function completeReading({
  check,
  identity,
  reading,
  roles,
}: {
  check: ReadingCheckInput | null;
  identity: ExamIdentity;
  reading: BlueprintReading;
  roles: readonly string[];
}): BlueprintReading {
  const { edition, structure } = reading.content;
  const jobs = identity.role === null ? listJobOptions({ roles, structure }) : [];

  return {
    ...reading,
    content: {
      ...reading.content,
      edition: {
        ...edition,
        ...(check && { check: { ...check, checkedAt: new Date().toISOString() } }),
        ...(jobs.length > 0 && { jobs }),
      },
    },
  };
}

export async function saveBlueprintStep({
  deferred,
  board,
  check,
  identity,
  isNew,
  notDownloaded,
  notice,
  reading: unchecked,
  reread,
  roles = [],
  sourceId,
}: {
  deferred?: string[];
  board: string | null;
  check: ReadingCheckInput | null;
  identity: ExamIdentity;
  isNew: boolean;
  notDownloaded: string[];
  notice: BlueprintNotice | null;
  reading: BlueprintReading;
  reread?: boolean;
  /** What the notice says a candidate can take the exam for. */
  roles?: string[];
  sourceId: string;
}) {
  "use step";

  return checkedExamPublication(async () => {
    const reading = completeReading({ check, identity, reading: unchecked, roles });

    const save = isNew ? saveExamBlueprint : updateExamBlueprint;

    const saved = await save({
      board,
      content: reading.content,
      deferred,
      identity,
      notDownloaded,
      notice,
      provenance: reading.provenance,
      sourceId,
    });

    if (!saved) {
      return null;
    }

    if (reading.reusePolicy) {
      await recordReusePolicy(reading.reusePolicy);
    }

    // A re-read of the same notice writes no notice, so this log is the only record of what it replaced.
    if (reread && saved.changes.length > 0) {
      logInfo(
        JSON.stringify({
          changes: saved.changes,
          event: "blueprint.reread",
          examBlueprintId: saved.blueprint.id,
        }),
      );
    }

    return {
      examBlueprintId: saved.blueprint.id,
      movesExamDays: saved.movesExamDays,
      noticeId: saved.noticeId,
    };
  });
}

/** Staff fix a reading that kept contradicting itself; the blueprint keeps its last reading meanwhile. */
export async function setAsideReadingStep({
  identity,
  problem,
  reading,
}: {
  identity: ExamIdentity;
  problem: ReadingProblem;
  reading: BlueprintReading;
}): Promise<void> {
  "use step";

  const problems = reading.problems ?? [problem];
  const { sourceHash } = reading.content.edition;

  const examBlueprintId = sourceHash
    ? await setAsideNoticeReading({ identity, problems, sourceHash })
    : null;

  reportFailure("An exam reading still contradicts itself after a corrected re-read", {
    details: { exam: formatExamName(identity), examBlueprintId, problem, sourceHash },
  });
}

/** A notice without the exam's role is set aside as such a reading is, with no problems to fix. */
export async function setAsideNoticeStep({
  identity,
  sourceHash,
}: {
  identity: ExamIdentity;
  sourceHash: string;
}): Promise<void> {
  "use step";
  await setAsideNoticeReading({ identity, problems: [], sourceHash });
}
