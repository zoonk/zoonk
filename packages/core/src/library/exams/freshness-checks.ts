import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, type TransactionClient, and, executeSql, or, prisma, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { owesSourceNotice } from "../sources/unnoticed-changes";
import { type FreshnessTarget } from "./check-freshness";
import { type FreshnessCommandAccess, approveFreshnessCommand } from "./freshness-access";

const SWEEP_INTERVAL_MS = MS_PER_DAY;
const MAX_DUE_TARGETS = 200;

/**
 * Internal bridge for the research workflow that found the goal's sources. A transaction that
 * share-locked a source schedules it only after locking it to write: two that each hold the share
 * lock and then update it deadlock.
 */
export async function scheduleFreshnessChecks({
  db = prisma,
  now = new Date(),
  targets,
}: {
  db?: TransactionClient;
  now?: Date;
  targets: FreshnessTarget[];
}): Promise<void> {
  const examIds = targets.flatMap((target) =>
    target.kind === "exam" ? [target.examBlueprintId] : [],
  );

  const sourceIds = targets.flatMap((target) =>
    target.kind === "source" ? [target.sourceId] : [],
  );

  await Promise.all([
    examIds.length > 0
      ? db.orm.public.ExamBlueprint.where((row) =>
          and(row.id.in(examIds), row.nextCheckAt.isNull()),
        ).updateAndCount({ nextCheckAt: now })
      : null,
    sourceIds.length > 0
      ? executeSql(
          sql`
          UPDATE sources SET next_check_at = ${now}, updated_at = CURRENT_TIMESTAMP
          WHERE id IN (
            SELECT id FROM sources
            WHERE id = ANY(${sourceIds}::uuid[]) AND next_check_at IS NULL AND replaced_by_id IS NULL
            ORDER BY id FOR NO KEY UPDATE
          )`,
          db,
        )
      : null,
  ]);
}

export async function stopFreshnessChecks({
  approval,
  target,
}: {
  approval?: PasskeyAssertion;
  target: FreshnessTarget;
}): Promise<FreshnessCommandAccess> {
  const access = await approveFreshnessCommand({ approval, command: "stop", target });

  if (access.status !== "ready") {
    return access;
  }

  await (target.kind === "exam"
    ? prisma.orm.public.ExamBlueprint.where({ id: target.examBlueprintId }).updateAndCount({
        nextCheckAt: null,
      })
    : prisma.orm.public.Source.where({ id: target.sourceId }).updateAndCount({
        nextCheckAt: null,
      }));

  return access;
}

/** Internal bridge for the daily sweep; includes checks due before the next sweep. */
export async function listDueFreshnessTargets({ now = new Date() }: { now?: Date } = {}): Promise<
  FreshnessTarget[]
> {
  const nextSweep = new Date(now.getTime() + SWEEP_INTERVAL_MS);

  const isDue: Filter<"Source"> = (source, tools) =>
    or(
      source.nextCheckAt.lt(nextSweep),
      and(
        owesSourceNotice(source, tools),
        source.nextCheckAt.isNotNull(),
        source.unnoticedChangedAt.lt(nextSweep),
      ),
    );

  const [exams, sources] = await Promise.all([
    prisma.orm.public.ExamBlueprint.where((exam) => exam.nextCheckAt.lt(nextSweep))
      .orderBy((row) => row.nextCheckAt.desc())
      .limit(MAX_DUE_TARGETS)
      .select("id")
      .all(),
    prisma.orm.public.Source.where(isDue)
      .orderBy((row) => row.nextCheckAt.desc())
      .limit(MAX_DUE_TARGETS)
      .select("id")
      .all(),
  ]);

  return [
    ...exams.map((exam) => ({ examBlueprintId: exam.id, kind: "exam" as const })),
    ...sources.map((source) => ({ kind: "source" as const, sourceId: source.id })),
  ];
}
