import { generateSourceChangeNotice } from "@zoonk/ai/tasks/research/source-change-notice";
import { formatExamName } from "@zoonk/core/exams/exam-name";
import {
  type ReadingCheck,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { setAsideNoticeReading } from "@zoonk/core/library/exams/notice-reading";
import {
  type BlueprintNotice,
  isPastEdition,
  previewExamBlueprintChanges,
  readIncomingExamWords,
  saveExamBlueprint,
} from "@zoonk/core/library/exams/save-exam-blueprint";
import { recordReusePolicy } from "@zoonk/core/library/sources/record-reuse-policy";
import { logError, logInfo } from "@zoonk/utils/logger";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { type BlueprintReading } from "./extract-blueprint-step";

function formatChanges(changes: { after: unknown; before: unknown; field: string }[]): string {
  return JSON.stringify(changes, null, 2);
}

export async function writeNoticeStep({
  analytics,
  identity,
  reading,
}: {
  analytics: ResearchAnalytics;
  identity: ExamIdentity;
  reading: BlueprintReading;
}): Promise<BlueprintNotice | null> {
  "use step";

  if (isPastEdition({ content: reading.content })) {
    return null;
  }

  const changes = await previewExamBlueprintChanges({ content: reading.content, identity });

  if (!changes || changes.length === 0) {
    return null;
  }

  const { data, provenance } = await generateSourceChangeNotice({
    analytics,
    changes: formatChanges(changes),
    language: identity.language,
    source: formatExamName(identity),
  });

  return { message: data.message, provenance };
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
  board,
  check,
  identity,
  notDownloaded,
  notice,
  reading: unchecked,
  reread,
  sourceId,
}: {
  board: string | null;
  check: ReadingCheckInput | null;
  identity: ExamIdentity;
  notDownloaded: string[];
  notice: BlueprintNotice | null;
  reading: BlueprintReading;
  reread?: boolean;
  sourceId: string;
}): Promise<{
  created: boolean;
  examBlueprintId: string;
  movesExamDays: boolean;
  noticeId: string | null;
}> {
  "use step";

  const reading = withCheck({ check, reading: unchecked });

  const saved = await saveExamBlueprint({
    board,
    content: reading.content,
    identity,
    notDownloaded,
    notice,
    provenance: reading.provenance,
    reread,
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
    created: saved.created,
    examBlueprintId: saved.blueprint.id,
    movesExamDays: saved.movesExamDays,
    noticeId: saved.noticeId,
  };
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

  logError("[blueprint] A reading still contradicts itself after a corrected re-read:", {
    exam: formatExamName(identity),
    examBlueprintId,
    problem,
    sourceHash,
  });
}

export async function readIncomingExamWordsStep(
  input: Parameters<typeof readIncomingExamWords>[0],
) {
  "use step";

  return readIncomingExamWords(input);
}
