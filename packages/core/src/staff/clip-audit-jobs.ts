import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { admitStaffJob, endStaffJob, listStaffJobLanes, readStaffJob } from "./_utils/staff-job";
import { MAX_BATCH_FIXES } from "./content-fixes/batches";
import { TABLE, UNIT_KIND } from "./content-fixes/handlers/vocabulary-row";
import { getStaffActor } from "./get-staff-actor";
import { StaffInputError, parseStaffInput } from "./input";
import { staffRead } from "./read";

export const CLIP_AUDIT = "clipAudit";
const CLIP_AUDIT_LANES = 24;
const CHECKS_PER_DAY = 40_000;

const startSchema = z.strictObject({
  cutoff: z.union([z.iso.datetime({ offset: true }), z.iso.date()]),
  kind: z.enum(["words", "sentences"]),
});

export const clipAuditJobSchema = z.strictObject({ jobId: uuidSchema() });

export function auditModel(kind: "words" | "sentences") {
  return kind === "words" ? "Word" : "Sentence";
}

export function modelFromAuditKey(key: string) {
  return key.startsWith("words:") ? "Word" : "Sentence";
}

async function reserveClips({
  before,
  db,
  jobId,
  model,
}: {
  before: Date;
  db: TransactionClient;
  jobId: string;
  model: ReturnType<typeof auditModel>;
}) {
  const since = new Date(Date.now() - MS_PER_DAY);

  const { _sum } = await db.staffJob.aggregate({
    _sum: { reserved: true },
    where: { createdAt: { gte: since }, kind: CLIP_AUDIT },
  });

  const remaining = CHECKS_PER_DAY - (_sum.reserved ?? 0);

  const [result] = await db.$queryRaw<{ reserved: number }[]>(sql`
    WITH candidates AS MATERIALIZED (
      SELECT clip.id, clip.audio_url,
        (audit.added IS NULL)::int
          + (audit.reading IS NULL AND COALESCE(audit.added, 'none') = 'none')::int AS checks
      FROM ${TABLE[model]} AS clip
      JOIN organizations AS org ON org.id = clip.organization_id
      LEFT JOIN clip_ending_audits AS audit
        ON audit.unit = ${UNIT_KIND[model]}::"ContentFixUnit"
        AND audit.clip_id = clip.id AND audit.audio_url = clip.audio_url
      WHERE org.slug = ${AI_ORG_SLUG} AND clip.audio_url IS NOT NULL
        AND (clip.audio_generated_at IS NULL OR clip.audio_generated_at < ${before})
    ), reservation AS (
      SELECT COALESCE(sum(checks), 0)::int AS reserved FROM candidates
    ), inserted AS (
      INSERT INTO staff_job_items (job_id, target_id, position, source)
      SELECT ${jobId}::uuid, id, row_number() OVER (ORDER BY id), audio_url FROM candidates
      WHERE (SELECT reserved FROM reservation) <= ${remaining}
      RETURNING target_id
    )
    SELECT reserved FROM reservation
  `);

  const reserved = result?.reserved ?? 0;

  if (reserved > remaining) {
    return `This audit needs ${reserved} new verdicts, and ${remaining} fit in the rolling 24-hour limit. Try an earlier cutoff or try again later.`;
  }

  await db.staffJob.update({ data: { reserved }, where: { id: jobId } });
  return null;
}

async function readClipAuditJob(jobId: string) {
  const data = await readStaffJob(jobId, CLIP_AUDIT);

  if (!data) {
    return null;
  }

  const { job, groups, costUsd, targets } = data;
  const counts = { clean: 0, failed: 0, flagged: 0, queued: 0, running: 0, skipped: 0 };

  for (const group of groups) {
    if (group.status !== "drafted") {
      counts[group.status] = group._count;
    }
  }

  const { key, ...summary } = job;

  return {
    ...summary,
    clips: targets,
    costUsd,
    counts,
    model: modelFromAuditKey(key),
    proposals: job.endedAt ? Math.ceil((counts.flagged + counts.failed) / MAX_BATCH_FIXES) : 0,
  };
}

export async function startClipAudit(input: unknown) {
  const actor = await getStaffActor(STAFF_PROPOSE_SCOPE);

  if (actor.status !== "ready") {
    return { status: actor.status };
  }

  try {
    const { kind, cutoff } = await parseStaffInput(startSchema, input);
    const before = new Date(cutoff);
    const model = auditModel(kind);

    const admission = await admitStaffJob({
      key: `${kind}:${before.toISOString()}`,
      kind: CLIP_AUDIT,
      proposerId: actor.userId,
      reserve: (db, jobId) => reserveClips({ before, db, jobId, model }),
    });

    if (admission.status === "limited") {
      return admission;
    }

    if (admission.status === "started") {
      await endStaffJob(admission.jobId);
    }

    const job = await readClipAuditJob(admission.jobId);
    return job ? { job, status: admission.status } : { status: "error" as const };
  } catch (error) {
    if (error instanceof StaffInputError) {
      return { message: error.message, status: "invalid" as const };
    }

    throw error;
  }
}

export function readClipAudit(input: unknown) {
  return staffRead({
    call: { verb: "audit-clips" },
    input,
    run: async ({ jobId }) => {
      const job = await readClipAuditJob(jobId);

      return job
        ? { data: { job }, rows: job.clips }
        : { message: "No clip audit with that id.", rows: 0, status: "notFound" };
    },
    schema: clipAuditJobSchema,
  });
}

export function listClipAuditLanes(jobId: string) {
  return listStaffJobLanes({ jobId, kind: CLIP_AUDIT, maxLanes: CLIP_AUDIT_LANES });
}

export async function resumeClipAudit(input: unknown) {
  const actor = await getStaffActor(STAFF_PROPOSE_SCOPE);

  if (actor.status !== "ready") {
    return { status: actor.status };
  }

  try {
    const { jobId } = await parseStaffInput(clipAuditJobSchema, input);
    const job = await readClipAuditJob(jobId);

    return job
      ? { job, status: "resumed" as const }
      : { message: "No clip audit with that id.", status: "notFound" as const };
  } catch (error) {
    if (error instanceof StaffInputError) {
      return { message: error.message, status: "invalid" as const };
    }

    throw error;
  }
}
