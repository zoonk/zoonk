import { formatExamName } from "@zoonk/core/exams/exam-name";
import {
  type ReadingCheck,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type BlueprintReading } from "@zoonk/core/library/exams/extract-blueprint";
import { setAsideNoticeReading } from "@zoonk/core/library/exams/notice-reading";
import {
  type BlueprintNotice,
  saveExamBlueprint,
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

function withCheck({
  check,
  reading,
}: {
  check: ReadingCheckInput | null;
  reading: BlueprintReading;
}): BlueprintReading {
  if (!check) {
    return reading;
  }

  const edition = {
    ...reading.content.edition,
    check: { ...check, checkedAt: new Date().toISOString() },
  };

  return { ...reading, content: { ...reading.content, edition } };
}

export async function saveBlueprintStep({
  deferred,
  board,
  check,
  identity,
  notDownloaded,
  notice,
  reading: unchecked,
  reread,
  sourceId,
}: {
  deferred?: string[];
  board: string | null;
  check: ReadingCheckInput | null;
  identity: ExamIdentity;
  notDownloaded: string[];
  notice: BlueprintNotice | null;
  reading: BlueprintReading;
  reread?: boolean;
  sourceId: string;
}) {
  "use step";

  return checkedExamPublication(async () => {
    const reading = withCheck({ check, reading: unchecked });

    const saved = await saveExamBlueprint({
      board,
      content: reading.content,
      deferred,
      identity,
      notDownloaded,
      notice,
      provenance: reading.provenance,
      sourceId,
    });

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
