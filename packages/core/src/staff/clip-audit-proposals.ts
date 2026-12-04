import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { isCleanClip } from "./_utils/listen-to-clip";
import { clipsToSkip, readAuditClips } from "./audit-clips";
import { CLIP_AUDIT, clipAuditJobSchema, modelFromAuditKey } from "./clip-audit-jobs";
import { MAX_BATCH_FIXES } from "./content-fixes/batches";
import { UNIT_KIND } from "./content-fixes/handlers/vocabulary-row";
import { staffIntegerMax } from "./input";
import { staffRead } from "./read";

const pageSchema = clipAuditJobSchema.extend({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(Math.floor(staffIntegerMax / MAX_BATCH_FIXES)),
});

const REASON =
  "Replace vocabulary recordings that say another word, read their text with the wrong sounds, or add speech or sounds outside their text.";

export function readClipAuditProposal(input: unknown) {
  return staffRead({
    call: { verb: "audit-clips" },
    input,
    run: async ({ jobId, page }) => {
      const job = await prisma.staffJob.findUnique({
        select: { key: true },
        where: { endedAt: { not: null }, id: jobId, kind: CLIP_AUDIT },
      });

      if (!job) {
        return { message: "No ended clip audit with that id.", rows: 0, status: "notFound" };
      }

      const items = await prisma.staffJobItem.findMany({
        orderBy: { position: "asc" },
        select: { reason: true, source: true, status: true, targetId: true },
        skip: (page - 1) * MAX_BATCH_FIXES,
        take: MAX_BATCH_FIXES,
        where: { jobId, status: { in: ["flagged", "failed"] } },
      });

      const model = modelFromAuditKey(job.key);
      const flagged = items.filter((item) => item.status === "flagged");
      const ids = flagged.map((item) => item.targetId);
      const clips = await readAuditClips(model, ids);
      const skip = await clipsToSkip(clips);
      const clipsById = new Map(clips.map((clip) => [clip.id, clip]));

      const audits =
        ids.length > 0
          ? await prisma.clipAudit.findMany({
              select: {
                added: true,
                audioUrl: true,
                clipId: true,
                heard: true,
                reading: true,
                readingHeard: true,
              },
              where: {
                OR: flagged.flatMap(({ source, targetId }) =>
                  source ? [{ audioUrl: source, clipId: targetId }] : [],
                ),
                unit: UNIT_KIND[model],
              },
            })
          : [];

      const auditsById = new Map(audits.map((audit) => [audit.clipId, audit]));
      const fixes = [];
      const unsupported = [];
      const stale = [];

      for (const { source, targetId } of flagged) {
        const clip = clipsById.get(targetId);
        const audit = auditsById.get(targetId);

        if (
          !clip ||
          clip.audio.audioUrl !== source ||
          skip.has(targetId) ||
          !audit?.added ||
          !audit.reading ||
          isCleanClip(audit)
        ) {
          stale.push({ id: targetId, model });
        } else if (isTTSSupportedLanguage(clip.language)) {
          fixes.push({ changes: [{ id: targetId, model, revoice: true }] });
        } else {
          unsupported.push({
            added: audit.added,
            heard: audit.heard,
            id: clip.id,
            language: clip.language,
            model,
            reading: audit.reading,
            readingHeard: audit.readingHeard,
            text: clip.text,
          });
        }
      }

      const unchecked = items.flatMap(({ reason, status, targetId }) =>
        status === "failed" ? [{ id: targetId, model, reason }] : [],
      );

      return {
        data: { proposal: { fixes, reason: REASON }, stale, unchecked, unsupported },
        rows: items.length,
      };
    },
    schema: pageSchema,
  });
}
