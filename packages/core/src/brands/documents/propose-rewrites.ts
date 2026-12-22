import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { REWRITE_CLIENT } from "../changes/_utils/rewrite-client";
import { proposeLessonRewrites } from "../changes/propose-lesson-rewrites";
import { type ChangedPage, settleChangedPage } from "./changed-pages";
import { type LessonRewrite } from "./find-lessons-to-rewrite";

export type CheckedPage = Pick<ChangedPage, "contentHash" | "revision" | "sourceId"> & {
  lessonIds: string[];
  rewrites: LessonRewrite[];
};

const waitingSchema = z.array(
  z.object({ id: z.string(), op: z.string(), why: z.string().nullish() }),
);

/** The lessons an earlier change asked about, which nobody has decided. */
async function listWaiting({
  documentId,
  organizationId,
}: {
  documentId: string;
  organizationId: string;
}): Promise<LessonRewrite[]> {
  const fixes = await prisma.contentFix.findMany({
    orderBy: { id: "asc" },
    select: { changes: true },
    where: {
      changes: {
        array_contains: [{ op: "rewrite", source: { id: documentId, kind: "document" } }],
      },
      organizationId,
      proposerClientId: REWRITE_CLIENT,
      status: "proposed",
    },
  });

  return fixes
    .flatMap((fix) => waitingSchema.parse(fix.changes))
    .filter((change) => change.op === "rewrite")
    .map(({ id, why }) => ({ lessonId: id, reason: why ?? "" }));
}

function toVersion(pages: readonly CheckedPage[]): string {
  const changed = pages.map(({ contentHash, revision, sourceId }) => [
    sourceId,
    contentHash,
    revision,
  ]);

  return createHash("sha256").update(JSON.stringify(changed)).digest("hex");
}

/**
 * Internal workflow bridge: asks the company about the lessons a reading of its document made wrong,
 * then settles the pages. A document has one proposal at a time, so the lessons an earlier change
 * asked about, still waiting, go into this one. Run again after a crash, it finds the same proposal.
 */
export async function proposeDocumentRewrites({
  documentId,
  pages,
}: {
  documentId: string;
  pages: readonly CheckedPage[];
}): Promise<void> {
  const { organizationId, title } = await prisma.brandDocument.findUniqueOrThrow({
    select: { organizationId: true, title: true },
    where: { id: documentId },
  });

  const found = pages.flatMap((page) => page.rewrites);

  if (found.length > 0) {
    const waiting = await listWaiting({ documentId, organizationId });

    const reasons = new Map(
      [...waiting, ...found].map(({ lessonId, reason }) => [lessonId, reason]),
    );

    await proposeLessonRewrites({
      lessons: [...reasons].map(([id, why]) => ({ id, ...(why && { why }) })),
      organizationId,
      reason: title,
      source: { id: documentId, kind: "document", version: toVersion(pages) },
    });
  }

  await Promise.all(
    pages.map(({ lessonIds, revision, rewrites, sourceId }) => {
      const wrong = new Set(rewrites.map((rewrite) => rewrite.lessonId));
      const keptLessonIds = lessonIds.filter((id) => !wrong.has(id));
      return settleChangedPage({ keptLessonIds, revision, sourceId });
    }),
  );
}
