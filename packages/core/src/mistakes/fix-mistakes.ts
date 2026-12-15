import { type Mistake, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Notebook, getReplayTargetId, restoreReplays } from "./_utils/answer-notebook";
import { listReadyMistakes } from "./mistake-availability";
import { type MistakeReplay, readMistakeReplay } from "./mistake-replay";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import { readMistakeSnapshot } from "./mistake-snapshot";

type FixTarget = {
  itemId: string | null;
  practiceQuestion?: { kind: "item" | "lesson"; id: string };
  practicedMistakeId?: string | null;
  stepId: string | null;
};

function isCandidate(
  entry: Mistake,
  { itemId, practiceQuestion, practicedMistakeId, stepId }: FixTarget,
): boolean {
  if (practicedMistakeId && entry.id !== practicedMistakeId) {
    return false;
  }

  const practiced =
    practiceQuestion &&
    practicedMistakeId &&
    getReplayTargetId(entry.snapshot, practiceQuestion.kind) === practiceQuestion.id;

  return Boolean(
    (itemId && entry.itemId === itemId) || (stepId && entry.stepId === stepId) || practiced,
  );
}

/**
 * Only recall on a later local day than the last miss fixes mistakes. Marks them fixed in the
 * batch's notebook; `writeNotebook` reports which of them no other writer fixed first.
 */
export async function fixMistakesAnsweredRight({
  answeredAt,
  notebook,
  questionText,
  replay,
  timeZone,
  transaction,
  ...target
}: FixTarget & {
  answeredAt: Date;
  notebook: Notebook;
  questionText?: string;
  replay?: MistakeReplay;
  timeZone: string;
  transaction: TransactionClient;
}): Promise<{ fixed: string[]; replayed: boolean }> {
  const { itemId, practiceQuestion, practicedMistakeId, stepId } = target;

  if (!itemId && !stepId && !(practiceQuestion && practicedMistakeId)) {
    return { fixed: [], replayed: false };
  }

  const candidates = notebook.entries.filter((entry) => isCandidate(entry, target));

  const restored =
    !practicedMistakeId && replay?.kind === "item" && replay.item.format === "numeric"
      ? await restoreReplays({ entries: candidates, notebook, transaction })
      : new Map<string, MistakeReplay | null>();

  const exact = candidates.filter((entry) => {
    const saved = readMistakeReplay(entry.snapshot) ?? restored.get(entry.id);

    const matches =
      practicedMistakeId ||
      (saved
        ? replay && isSameMistakeQuestion({ answered: replay, saved })
        : !questionText || readMistakeSnapshot(entry.snapshot).question === questionText);

    return Boolean(matches);
  });

  const ready = listReadyMistakes({
    localDate: getDateInTimeZone({ date: answeredAt, timeZone }),
    mistakes: exact.filter(({ status }) => status === "open"),
    timeZone,
  });

  for (const entry of ready) {
    entry.status = "fixed";
    entry.fixedAt = answeredAt;
    notebook.fixed.set(entry.id, answeredAt);
  }

  return { fixed: ready.map(({ id }) => id), replayed: exact.length > 0 };
}
