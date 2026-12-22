import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { proposeLessonRewrites } from "../changes/propose-lesson-rewrites";
import { type ChangedPage, settleChangedPage } from "./changed-pages";
import { type LessonRewrite } from "./find-lessons-to-rewrite";

export type CheckedPage = Pick<ChangedPage, "contentHash" | "revision" | "sourceId"> & {
  lessonIds: string[];
  rewrites: LessonRewrite[];
};

/** An AI tool a member connected reads these lines too, so a private document lends them no words. */
const TEAM_REASON = "One of your team documents changed.";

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
 * then settles the pages. Lessons an earlier change asked about keep waiting unless this one names
 * them too. Run again after a crash, it finds the same proposal.
 */
export async function proposeDocumentRewrites({
  documentId,
  pages,
}: {
  documentId: string;
  pages: readonly CheckedPage[];
}): Promise<void> {
  const { audience, organizationId, title } = await prisma.brandDocument.findUniqueOrThrow({
    select: { audience: true, organizationId: true, title: true },
    where: { id: documentId },
  });

  const found = pages.flatMap((page) => page.rewrites);

  if (found.length > 0) {
    const isPrivate = audience === "team";
    const byLesson = Map.groupBy(found, (rewrite) => rewrite.lessonId);

    await proposeLessonRewrites({
      lessons: [...byLesson].map(([id, rewrites]) =>
        isPrivate ? { id } : { id, why: rewrites.map(({ reason }) => reason).join(" ") },
      ),
      organizationId,
      reason: isPrivate ? TEAM_REASON : title,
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
