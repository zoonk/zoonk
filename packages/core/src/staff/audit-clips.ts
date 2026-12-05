import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, prisma, sql } from "@zoonk/db";
import {
  type Check,
  type StoredClip,
  listenToClip,
  needsRevoice,
  nextCheck,
  withVerdict,
} from "./_utils/listen-to-clip";
import { CLIP_AUDIT, modelFromAuditKey } from "./clip-audit-jobs";
import { targetsOf } from "./content-fixes/_utils/prepare-content-fix";
import { contentFixChangesSchema } from "./content-fixes/contract";
import {
  CLIP_COLUMNS,
  UNIT_KIND,
  type VocabularyModel,
  toClipData,
} from "./content-fixes/handlers/vocabulary-row";

export { claimNextStaffJobItem, endStaffJob } from "./_utils/staff-job";

const AUDIT_CLAIM_TTL_MS = 360_000;

export async function readAuditClips(model: VocabularyModel, ids: string[]): Promise<StoredClip[]> {
  if (ids.length === 0) {
    return [];
  }

  const select = { ...CLIP_COLUMNS, id: true, targetLanguage: true } as const;
  const where = { id: { in: ids } };

  if (model === "Word") {
    const rows = await prisma.word.findMany({ select: { ...select, word: true }, where });

    return rows.map(({ id, targetLanguage, word, ...audio }) => ({
      audio,
      id,
      language: targetLanguage,
      model,
      text: word,
    }));
  }

  const rows = await prisma.sentence.findMany({ select: { ...select, sentence: true }, where });

  return rows.map(({ id, sentence, targetLanguage, ...audio }) => ({
    audio,
    id,
    language: targetLanguage,
    model,
    text: sentence,
  }));
}

export async function clipsToSkip(clips: StoredClip[]) {
  const [first] = clips;
  const skip = new Set<string>();

  if (!first) {
    return skip;
  }

  const clipsById = new Map(clips.map((clip) => [clip.id, clip]));

  const fixes = await prisma.contentFix.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { changes: true, status: true },
    where: { unit: UNIT_KIND[first.model], unitId: { in: [...clipsById.keys()] } },
  });

  const reviewedChanges = fixes.flatMap(({ changes, status }) =>
    contentFixChangesSchema.parse(changes).map((change) => ({ change, status })),
  );

  const seenRevoice = new Set<string>();

  for (const { change, status } of reviewedChanges) {
    if (status === "proposed" || status === "approved") {
      for (const { id, model, part } of targetsOf(change)) {
        if (model === first.model && part === "audio") {
          skip.add(id);
        }
      }
    }

    if (change.op === "revoice" && change.model === first.model && !seenRevoice.has(change.id)) {
      seenRevoice.add(change.id);
      const clip = clipsById.get(change.id);

      if (
        status === "rejected" &&
        clip &&
        isDeepStrictEqual(clip.audio, toClipData(change.before))
      ) {
        skip.add(change.id);
      }
    }
  }

  return skip;
}

type Item = { jobId: string; targetId: string };

async function finishAuditItem({
  db = prisma,
  item,
  reason = null,
  status,
}: {
  db?: TransactionClient;
  item: Item;
  reason?: string | null;
  status: "clean" | "failed" | "flagged" | "skipped";
}) {
  await db.staffJobItem.updateMany({
    data: { reason, status },
    where: { ...item, status: "running" },
  });
}

function addItemCost({
  costUsd,
  db,
  item,
}: {
  costUsd: number;
  db: TransactionClient;
  item: Item;
}) {
  return db.$executeRaw(sql`
    UPDATE staff_job_items SET cost_usd = COALESCE(cost_usd, 0) + ${costUsd}
    WHERE job_id = ${item.jobId}::uuid AND target_id = ${item.targetId}::uuid AND status = 'running'
  `);
}

/**
 * Runs one check, named by the caller so a replayed step never starts the other one, and returns
 * true while the clip still needs its next check.
 */
export async function auditClaimedClip(item: Item, check: Check): Promise<boolean> {
  const pending = await prisma.staffJobItem.findUnique({
    select: { job: { select: { key: true, kind: true } }, source: true },
    where: { jobId_targetId: item, status: "running" },
  });

  if (pending?.job.kind !== CLIP_AUDIT) {
    return false;
  }

  const model = modelFromAuditKey(pending.job.key);
  const [clip] = await readAuditClips(model, [item.targetId]);
  const audioUrl = clip?.audio.audioUrl;

  if (!clip || !audioUrl || audioUrl !== pending.source) {
    await finishAuditItem({
      item,
      reason: "The recording changed before it was checked.",
      status: "skipped",
    });

    return false;
  }

  const skip = await clipsToSkip([clip]);

  if (skip.has(clip.id)) {
    await finishAuditItem({
      item,
      reason: "A staff fix covers this recording.",
      status: "skipped",
    });

    return false;
  }

  if (!clip.language || !clip.text) {
    await failClipAuditItem(item, "Clip is missing a language or text.");
    return false;
  }

  return checkAndRecordClip({ audioUrl, check, clip, item });
}

async function checkAndRecordClip({
  audioUrl,
  check,
  clip,
  item,
}: {
  audioUrl: string;
  check: Check;
  clip: StoredClip;
  item: Item;
}): Promise<boolean> {
  const recording = { audioUrl, clipId: clip.id, unit: UNIT_KIND[clip.model] };
  const current = await prisma.clipAudit.findUnique({ where: { recording } });
  const next = nextCheck(current);

  if (next === null) {
    await finishAuditItem({ item, status: current && needsRevoice(current) ? "flagged" : "clean" });
    return false;
  }

  if (next !== check) {
    if (check === "added") {
      return true;
    }

    await finishAuditItem({
      item,
      reason: "Its text changed while it was checked.",
      status: "skipped",
    });

    return false;
  }

  const now = new Date();
  const claimExpiresAt = new Date(now.getTime() + AUDIT_CLAIM_TTL_MS);

  const claim = current
    ? await prisma.clipAudit.updateMany({
        data: { claimExpiresAt },
        where: { ...recording, [check]: null, claimExpiresAt: { lte: now } },
      })
    : await prisma.clipAudit.createMany({
        data: { ...recording, claimExpiresAt },
        skipDuplicates: true,
      });

  if (claim.count === 0) {
    throw new Error("Another check still holds this recording.");
  }

  const result = await listenToClip({ audioUrl, check, clip });
  const ownedClaim = { ...recording, [check]: null, claimExpiresAt };

  if (result.status === "unchecked") {
    await prisma.$transaction([
      prisma.clipAudit.updateMany({ data: { claimExpiresAt: new Date() }, where: ownedClaim }),
      prisma.staffJobItem.updateMany({
        data: { reason: result.entry.reason },
        where: { ...item, status: "running" },
      }),
    ]);

    throw new Error(result.entry.reason);
  }

  const verdicts = withVerdict(current, result.verdict);
  const done = nextCheck(verdicts) === null;

  await prisma.$transaction(async (db) => {
    const saved = await db.clipAudit.updateMany({
      data: { ...result.verdict, claimExpiresAt: new Date() },
      where: ownedClaim,
    });

    if (saved.count === 0) {
      throw new Error("The recording claim expired.");
    }

    await addItemCost({ costUsd: result.costUsd, db, item });

    if (done) {
      await finishAuditItem({ db, item, status: needsRevoice(verdicts) ? "flagged" : "clean" });
    }
  });

  return !done;
}

export async function failClipAuditItem(item: Item, reason?: string) {
  const pending = await prisma.staffJobItem.findUnique({
    select: { reason: true },
    where: { jobId_targetId: item, status: "running" },
  });

  if (pending) {
    await finishAuditItem({
      item,
      reason:
        reason ??
        pending.reason ??
        "The clip could not be checked. Rerun the audit to try it again.",
      status: "failed",
    });
  }
}
