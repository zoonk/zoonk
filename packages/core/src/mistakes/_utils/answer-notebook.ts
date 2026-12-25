import "server-only";
import {
  type Filter,
  type Mistake,
  type TransactionClient,
  asc,
  jsonAt,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type MistakeReplay, loadMistakeReplays, readMistakeReplay } from "../mistake-replay";
import { visibleMistakeWhere } from "./visible-mistake";

type FixedMistake = Pick<Mistake, "cause" | "id" | "skillId">;

/**
 * The notebook entries a batch of answers can fix or reuse, read once and changed in memory in
 * answer order, so each answer sees what the ones before it did. `writeNotebook` saves the changes.
 */
export type Notebook = {
  created: Map<string, Mistake>;
  /** Visible entries, as a later answer in the batch would read them; open ones first. */
  entries: Mistake[];
  fixed: Map<string, Date>;
  followUps: FollowUp[];
  missedAgain: { id: string; missedAt: Date }[];
  /** Replays rebuilt for entries saved before replays were stored. */
  restored: Map<string, MistakeReplay | null>;
  reused: Set<string>;
  userId: string;
};

export type NotebookTargets = {
  itemIds: readonly string[];
  mistakeIds: readonly string[];
  replayItemIds: readonly string[];
  replayStepIds: readonly string[];
  stepIds: readonly string[];
};

const STATUS_ORDER: Record<Mistake["status"], number> = { fixed: 1, open: 0 };

export function byStatus(entries: readonly Mistake[]): Mistake[] {
  return entries.toSorted((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

function getTargets({
  itemIds,
  mistakeIds,
  replayItemIds,
  replayStepIds,
  stepIds,
}: NotebookTargets) {
  return [
    itemIds.length > 0 ? { itemId: { in: unique(itemIds) } } : null,
    stepIds.length > 0 ? { stepId: { in: unique(stepIds) } } : null,
    mistakeIds.length > 0 ? { id: { in: unique(mistakeIds) } } : null,
    ...unique(replayItemIds).map((id): Filter<"mistakes"> => ({
      RAW: (row) => jsonAt(row.snapshot, ["replay", "item", "id"]).eq(id),
    })),
    ...unique(replayStepIds).map((id): Filter<"mistakes"> => ({
      RAW: (row) => jsonAt(row.snapshot, ["replay", "lesson", "step", "id"]).eq(id),
    })),
  ].filter((target) => target !== null);
}

export async function loadNotebook({
  targets,
  transaction,
  userId,
}: {
  targets: NotebookTargets;
  transaction: TransactionClient;
  userId: string;
}): Promise<Notebook> {
  const or = getTargets(targets);

  const entries =
    or.length > 0
      ? await transaction.query.mistakes.findMany({
          orderBy: (row) => [asc(row.status), asc(row.id)],
          where: { AND: [visibleMistakeWhere, { OR: or }], userId },
        })
      : [];

  return {
    created: new Map(),
    entries,
    fixed: new Map(),
    followUps: [],
    missedAgain: [],
    restored: new Map(),
    reused: new Set(),
    userId,
  };
}

/** The id an entry's stored replay points at, as the notebook's JSON path filters read it. */
export function getReplayTargetId(snapshot: unknown, kind: MistakeReplay["kind"]): unknown {
  const replay = isJsonObject(snapshot) ? snapshot.replay : null;

  if (!isJsonObject(replay)) {
    return null;
  }

  if (kind === "item") {
    return isJsonObject(replay.item) ? replay.item.id : null;
  }

  const lesson = isJsonObject(replay.lesson) ? replay.lesson : null;
  return lesson && isJsonObject(lesson.step) ? lesson.step.id : null;
}

/** Rebuilds the replay of entries saved without one; only numeric questions compare them. */
export async function restoreReplays({
  entries,
  notebook,
  transaction,
}: {
  entries: readonly Mistake[];
  notebook: Notebook;
  transaction: TransactionClient;
}): Promise<Map<string, MistakeReplay | null>> {
  const legacy = entries.filter((entry) => !readMistakeReplay(entry.snapshot));
  const missing = legacy.filter((entry) => !notebook.restored.has(entry.id));

  if (missing.length > 0) {
    const loaded = await loadMistakeReplays({
      mistakes: missing,
      tx: transaction,
      userId: notebook.userId,
    });

    for (const [id, replay] of loaded) {
      notebook.restored.set(id, replay);
    }
  }

  return new Map(legacy.map((entry) => [entry.id, notebook.restored.get(entry.id) ?? null]));
}

export function toSnapshotInput(value: unknown) {
  const serialized = JSON.stringify(value);
  const preserved: unknown = JSON.parse(serialized);
  return z.record(z.string(), z.json()).parse(preserved);
}

async function fixEntries(notebook: Notebook, transaction: TransactionClient) {
  const byTime = Map.groupBy(notebook.fixed, ([, fixedAt]) => fixedAt.getTime());

  const groups = await Promise.all(
    [...byTime.values()].map(async (group) => {
      const [first] = group;

      if (!first) {
        return [];
      }

      return transaction
        .update(tables.mistakes)
        .set({ fixedAt: first[1], status: "fixed" })
        .where(
          matching.mistakes({
            id: { in: group.map(([id]) => id) },
            status: "open",
            userId: notebook.userId,
          }),
        )
        .returning({
          cause: tables.mistakes.cause,
          id: tables.mistakes.id,
          skillId: tables.mistakes.skillId,
        });
    }),
  );

  return new Map(groups.flat().map((entry): [string, FixedMistake] => [entry.id, entry]));
}

/** Entries a later miss waited a day again, written in one statement however many there are. */
async function saveReused(notebook: Notebook, transaction: TransactionClient) {
  const entries = notebook.entries.filter(
    (entry) => notebook.reused.has(entry.id) && !notebook.created.has(entry.id),
  );

  if (entries.length > 0) {
    await transaction.execute(sql`
      UPDATE mistakes AS entry
      SET cause = change.cause,
        fixed_at = change.fixed_at,
        missed_at = change.missed_at,
        snapshot = change.snapshot,
        status = change.status,
        updated_at = now()
      FROM unnest(
        ${sql.param(entries.map((reused) => reused.id))}::uuid[],
        ${sql.param(entries.map((reused) => reused.cause))}::"MistakeCause"[],
        ${sql.param(entries.map((reused) => reused.fixedAt?.toISOString() ?? null))}::timestamp[],
        ${sql.param(entries.map((reused) => reused.missedAt.toISOString()))}::timestamp[],
        ${sql.param(entries.map((reused) => JSON.stringify(reused.snapshot)))}::jsonb[],
        ${sql.param(entries.map((reused) => reused.status))}::"MistakeStatus"[]
      ) AS change(id, cause, fixed_at, missed_at, snapshot, status)
      WHERE entry.id = change.id
    `);
  }

  return entries;
}

async function insertEntries(entries: readonly Mistake[], transaction: TransactionClient) {
  if (entries.length === 0) {
    return;
  }

  // One statement with an array per column: a row of parameters per entry costs more than the write.
  await transaction.execute(sql`
    INSERT INTO mistakes (id, user_id, skill_id, item_id, step_id, attempt_id, cause, status,
      fixed_at, missed_at, snapshot, created_at, updated_at)
    SELECT * FROM unnest(
      ${sql.param(entries.map((entry) => entry.id))}::uuid[],
      ${sql.param(entries.map((entry) => entry.userId))}::uuid[],
      ${sql.param(entries.map((entry) => entry.skillId))}::uuid[],
      ${sql.param(entries.map((entry) => entry.itemId))}::uuid[],
      ${sql.param(entries.map((entry) => entry.stepId))}::uuid[],
      ${sql.param(entries.map((entry) => entry.attemptId))}::uuid[],
      ${sql.param(entries.map((entry) => entry.cause))}::"MistakeCause"[],
      ${sql.param(entries.map((entry) => entry.status))}::"MistakeStatus"[],
      ${sql.param(entries.map((entry) => entry.fixedAt?.toISOString() ?? null))}::timestamp[],
      ${sql.param(entries.map((entry) => entry.missedAt.toISOString()))}::timestamp[],
      ${sql.param(entries.map((entry) => JSON.stringify(entry.snapshot)))}::jsonb[],
      ${sql.param(entries.map((entry) => entry.createdAt.toISOString()))}::timestamp[],
      ${sql.param(entries.map((entry) => entry.updatedAt.toISOString()))}::timestamp[]
    )
  `);
}

/**
 * Saves new entries before fixes, since a fix needs its entry to exist. Returns the entries this
 * batch actually fixed (another writer may have fixed one first) and every saved row by id.
 */
export async function writeNotebook(
  notebook: Notebook,
  transaction: TransactionClient,
): Promise<{ fixed: Map<string, FixedMistake>; rows: Map<string, Mistake> }> {
  const created = [...notebook.created.values()];
  await insertEntries(created, transaction);

  const reused = await saveReused(notebook, transaction);

  await Promise.all(
    notebook.missedAgain.map(({ id, missedAt }) =>
      transaction
        .update(tables.mistakes)
        .set({ missedAt })
        .where(
          matching.mistakes({
            id,
            missedAt: { lt: missedAt },
            status: "open",
            userId: notebook.userId,
          }),
        ),
    ),
  );

  const fixed = await fixEntries(notebook, transaction);

  await oweFollowUps({
    db: transaction,
    followUps: notebook.followUps,
    keepExisting: true,
    userId: notebook.userId,
  });

  return { fixed, rows: new Map([...created, ...reused].map((row) => [row.id, row])) };
}
