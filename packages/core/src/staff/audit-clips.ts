import "server-only";
import { isDeepStrictEqual } from "node:util";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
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

const DOWNLOAD_TIMEOUT_MS = 8000;
const LISTEN_TIMEOUT_MS = 20_000;
const AUDIT_CLAIM_TTL_MS = 360_000;
const AUDIT_MODEL = "google/gemini-3.8-flash";
const AUDIO_MEDIA_TYPE = "audio/mpeg";

type StoredClip = {
  audio: ReturnType<typeof toClipData>;
  id: string;
  language: string;
  model: VocabularyModel;
  text: string;
};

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

function uncheckedClip({
  clip: { id, model },
  error,
  reason,
}: {
  clip: StoredClip;
  error?: Error;
  reason: string;
}) {
  const entry = { id, model, reason };
  const statusCode = error && "statusCode" in error ? error.statusCode : undefined;

  logError("staff.audit-clips.unchecked", {
    ...entry,
    errorName: error?.name,
    statusCode: typeof statusCode === "number" ? statusCode : undefined,
  });

  return { entry, status: "unchecked" } as const;
}

function failureReason({
  operation,
  signal,
}: {
  operation: "Download" | "Listen";
  signal: AbortSignal;
}) {
  return signal.aborted ? `${operation} timed out.` : `${operation} failed.`;
}

async function downloadClip({ signal, url }: { signal: AbortSignal; url: string }) {
  const response = await fetch(url, { redirect: "error", signal });

  if (!response.ok) {
    return { reason: `Download returned HTTP ${String(response.status)}.` };
  }

  const audio = new Uint8Array(await response.arrayBuffer());

  if (audio.length === 0) {
    return { reason: "Download returned an empty clip." };
  }

  const [contentType] = response.headers.get("content-type")?.split(";") ?? [];
  const mediaType = contentType?.startsWith("audio/") ? contentType : AUDIO_MEDIA_TYPE;

  return { audio, mediaType };
}

async function listenToClip({ audioUrl, clip }: { audioUrl: string; clip: StoredClip }) {
  const downloadSignal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  const download = await safeAsync(() => downloadClip({ signal: downloadSignal, url: audioUrl }));

  if (download.error) {
    return uncheckedClip({
      clip,
      error: download.error,
      reason: failureReason({ operation: "Download", signal: downloadSignal }),
    });
  }

  if (download.data.reason !== undefined) {
    return uncheckedClip({ clip, reason: download.data.reason });
  }

  const { audio, mediaType } = download.data;
  const abortSignal = AbortSignal.timeout(LISTEN_TIMEOUT_MS);

  const listen = await safeAsync(() =>
    checkClipEnding({
      abortSignal,
      analytics: { contentScope: "shared" },
      audio,
      language: clip.language,
      mediaType,
      model: AUDIT_MODEL,
      serviceTier: chooseServiceTier({ wait: "soon" }),
      text: clip.text,
    }),
  );

  if (listen.error) {
    return uncheckedClip({
      clip,
      error: listen.error,
      reason: failureReason({ operation: "Listen", signal: abortSignal }),
    });
  }

  return {
    costUsd: listen.data.provenance.costUsd ?? 0,
    status: "heard",
    verdict: listen.data.data,
  } as const;
}

type Item = { jobId: string; targetId: string };

async function finishAuditItem({
  costUsd,
  db = prisma,
  item,
  reason = null,
  status,
}: {
  costUsd?: number;
  db?: TransactionClient;
  item: Item;
  reason?: string | null;
  status: "clean" | "failed" | "flagged" | "skipped";
}) {
  await db.staffJobItem.updateMany({
    data: { costUsd, reason, status },
    where: { ...item, status: "running" },
  });
}

export async function auditClaimedClip(item: Item) {
  const pending = await prisma.staffJobItem.findUnique({
    select: { job: { select: { key: true, kind: true } }, source: true },
    where: { jobId_targetId: item, status: "running" },
  });

  if (pending?.job.kind !== CLIP_AUDIT) {
    return;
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

    return;
  }

  const skip = await clipsToSkip([clip]);

  if (skip.has(clip.id)) {
    await finishAuditItem({
      item,
      reason: "A staff fix covers this recording.",
      status: "skipped",
    });

    return;
  }

  if (!clip.language || !clip.text) {
    await failClipAuditItem(item, "Clip is missing a language or text.");
    return;
  }

  await checkAndRecordClip({ audioUrl, clip, item });
}

async function checkAndRecordClip({
  audioUrl,
  clip,
  item,
}: {
  audioUrl: string;
  clip: StoredClip;
  item: Item;
}) {
  const recording = { audioUrl, clipId: clip.id, unit: UNIT_KIND[clip.model] };
  const where = { recording };
  const current = await prisma.clipEndingAudit.findUnique({ where });

  if (current?.added) {
    await finishAuditItem({ item, status: current.added === "none" ? "clean" : "flagged" });
    return;
  }

  const now = new Date();
  const claimExpiresAt = new Date(now.getTime() + AUDIT_CLAIM_TTL_MS);

  const claim = current
    ? await prisma.clipEndingAudit.updateMany({
        data: { claimExpiresAt },
        where: { ...recording, added: null, claimExpiresAt: { lte: now } },
      })
    : await prisma.clipEndingAudit.createMany({
        data: { ...recording, claimExpiresAt },
        skipDuplicates: true,
      });

  if (claim.count === 0) {
    throw new Error("Another check still holds this recording.");
  }

  const result = await listenToClip({ audioUrl, clip });
  const ownedClaim = { ...recording, added: null, claimExpiresAt };

  if (result.status === "unchecked") {
    await prisma.$transaction([
      prisma.clipEndingAudit.deleteMany({ where: ownedClaim }),
      prisma.staffJobItem.updateMany({
        data: { reason: result.entry.reason },
        where: { ...item, status: "running" },
      }),
    ]);

    throw new Error(result.entry.reason);
  }

  await prisma.$transaction(async (db) => {
    const saved = await db.clipEndingAudit.updateMany({ data: result.verdict, where: ownedClaim });

    if (saved.count === 0) {
      throw new Error("The recording claim expired.");
    }

    await finishAuditItem({
      costUsd: result.costUsd,
      db,
      item,
      status: result.verdict.added === "none" ? "clean" : "flagged",
    });
  });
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
