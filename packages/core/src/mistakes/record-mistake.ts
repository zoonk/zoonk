import { randomUUIDv7 } from "node:crypto";
import { type MistakeCauseInput } from "@zoonk/ai/tasks/mistakes/mistake-cause";
import { type Mistake, type TransactionClient, and } from "@zoonk/db";
import {
  type Notebook,
  byStatus,
  getReplayTargetId,
  restoreReplays,
  toSnapshotInput,
} from "./_utils/answer-notebook";
import { type MistakeSignals, inferMistakeCause } from "./mistake-cause";
import { type MistakeReplay, readMistakeReplay } from "./mistake-replay";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import {
  type RecordedMistakeSnapshot as MistakeSnapshot,
  readMistakeSnapshot,
} from "./mistake-snapshot";
import { matchesMistakeSource } from "./mistake-source-snapshot";

type MistakeTarget = { itemId: string | null; stepId: string | null };

function getReplayId(replay: MistakeReplay): string {
  return replay.kind === "item" ? replay.item.id : replay.lesson.step.id;
}

async function findMatchingMistake({
  itemId,
  notebook,
  replay,
  snapshot,
  stepId,
  transaction,
}: MistakeTarget & {
  notebook: Notebook;
  replay: MistakeReplay | null;
  snapshot: MistakeSnapshot;
  transaction: TransactionClient;
}): Promise<Mistake | null> {
  const replayTarget = replay ? getReplayId(replay) : null;

  if (!itemId && !stepId && !replayTarget) {
    return null;
  }

  const matches = byStatus(
    notebook.entries.filter(
      (entry) =>
        (itemId && entry.itemId === itemId) ||
        (stepId && entry.stepId === stepId) ||
        (replay && replayTarget && getReplayTargetId(entry.snapshot, replay.kind) === replayTarget),
    ),
  );

  const restored =
    replay?.kind === "item" && replay.item.format === "numeric"
      ? await restoreReplays({ entries: matches, notebook, transaction })
      : new Map<string, MistakeReplay | null>();

  return (
    matches.find((entry) => {
      const saved = readMistakeReplay(entry.snapshot) ?? restored.get(entry.id);

      if (replay) {
        return saved
          ? isSameMistakeQuestion({ answered: replay, saved })
          : matchesMistakeSource({ replay, snapshot: entry.snapshot });
      }

      return readMistakeSnapshot(entry.snapshot).question === snapshot.question;
    }) ?? null
  );
}

function toCauseInput({
  language,
  signals,
  snapshot,
}: {
  language: string;
  signals: MistakeSignals;
  snapshot: MistakeSnapshot;
}): MistakeCauseInput {
  const { correct, total } = signals.recentSkillAnswers;

  return {
    correctAnswer: snapshot.correctAnswer ?? "",
    language,
    learnerAnswer: snapshot.answer ?? "",
    misconception: snapshot.misconception ?? "",
    question: snapshot.question,
    recentAccuracy: `${correct} of ${total} right`,
  };
}

async function getWritingPatternCause({
  existing,
  transaction,
  userId,
  writingLanguage,
}: {
  existing: Mistake;
  transaction: TransactionClient;
  userId: string;
  writingLanguage: string;
}): Promise<Mistake["cause"]> {
  const pattern = await transaction.orm.public.MistakePattern.where({
    language: writingLanguage,
    userId,
  })
    .where((row, { fns }) =>
      and(
        row.kind.neq("typos"),
        fns.raw`${existing.id} = ANY(${row.mistakeIds})`.returns("pg/bool@1"),
      ),
    )
    .select("id")
    .first();

  return pattern ? "gap" : null;
}

/** Waits a day again on the open entry the miss repeats, in the batch's notebook. */
function reuseEntry({
  existing,
  missedAt,
  notebook,
  replay,
  unknownGap,
}: {
  existing: Mistake;
  missedAt: Date;
  notebook: Notebook;
  replay: MistakeReplay | null;
  unknownGap: boolean;
}): void {
  const preserve =
    !readMistakeReplay(existing.snapshot) &&
    replay &&
    matchesMistakeSource({ replay, snapshot: existing.snapshot });

  existing.missedAt = new Date(Math.max(missedAt.getTime(), existing.missedAt.getTime()));

  if (unknownGap) {
    existing.cause = "gap";
    existing.fixedAt = null;
    existing.status = "open";
  }

  if (preserve) {
    existing.snapshot = toSnapshotInput({ ...readMistakeSnapshot(existing.snapshot), replay });
  }

  notebook.reused.add(existing.id);
}

type MissedAnswer = MistakeTarget & {
  attemptId: string;
  language: string;
  missedAt: Date;
  notebook: Notebook;
  practicedMistakeId?: string | null;
  /** The answer's replay when its snapshot has none, rebuilt from its source. */
  replay: MistakeReplay | null;
  signals: MistakeSignals;
  skillId: string | null;
  snapshot: MistakeSnapshot;
  targetLanguage?: string | null;
  transaction: TransactionClient;
  /** Whether later answers in the batch see the entry: a sitting's misses wait for it to finish. */
  visible: boolean;
};

/**
 * Reuses an existing open entry, which waits a day again; an ambiguous cause owes its
 * classification. Changes the batch's notebook; `writeNotebook` saves them.
 */
export async function recordMistake({
  attemptId,
  itemId,
  language,
  missedAt,
  notebook,
  practicedMistakeId,
  replay: loaded,
  signals,
  skillId,
  snapshot,
  stepId,
  targetLanguage,
  transaction,
  visible,
}: MissedAnswer): Promise<{ cause: Mistake["cause"]; mistake: Mistake; replayed: boolean }> {
  const { userId } = notebook;
  /** Writing corrections establish the error, not whether the learner misread, guessed or forgot. */
  const writingLanguage = snapshot.format === "typedAnswer" ? targetLanguage : null;
  const cause = writingLanguage ? null : inferMistakeCause(signals);
  const unknownGap = Boolean(signals.dontKnow) && cause === "gap";

  const target = practicedMistakeId
    ? (notebook.entries.find(
        (entry) => entry.id === practicedMistakeId && entry.status === "open",
      ) ?? null)
    : null;

  const replay = snapshot.replay ?? loaded;

  const existing =
    target ??
    (await findMatchingMistake({ itemId, notebook, replay, snapshot, stepId, transaction }));

  if (existing?.status === "open") {
    const savedCause = existing.cause;
    reuseEntry({ existing, missedAt, notebook, replay, unknownGap });

    const reusedCause = writingLanguage
      ? await getWritingPatternCause({ existing, transaction, userId, writingLanguage })
      : (cause ?? savedCause);

    return { cause: reusedCause, mistake: existing, replayed: true };
  }

  const now = new Date();

  const mistake: Mistake = {
    attemptId,
    cause,
    createdAt: now,
    fixedAt: null,
    id: randomUUIDv7(),
    itemId,
    missedAt,
    skillId,
    snapshot: toSnapshotInput(replay ? { ...snapshot, replay } : snapshot),
    status: "open",
    stepId,
    updatedAt: now,
    userId,
  };

  notebook.created.set(mistake.id, mistake);

  if (visible) {
    notebook.entries.push(mistake);
  }

  if (!cause && !writingLanguage) {
    notebook.followUps.push({
      input: { cause: toCauseInput({ language, signals, snapshot }), mistakeId: mistake.id },
      kind: "classifyMistakeCause",
    });
  }

  return { cause, mistake, replayed: existing !== null };
}
