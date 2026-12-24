import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { loadCompanySources } from "../../../brands/problems/_utils/company-sources";
import { findAnsweringCompany } from "../../../brands/problems/company-pages";
import { type MaterialPage, toMaterialPages } from "../../../library/sources/material-pages";

/** What one call reads well: a few pages, whole. */
const BATCH_CHARACTERS = 10_000;
/** A book of rules. Whoever picks more than this is told which part wasn't read. */
const MAX_BATCHES = 40;

export type PointPage = Pick<MaterialPage, "page" | "sourceId" | "text" | "title"> & {
  textHash: string;
};

export function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function toBatches(pages: readonly PointPage[]): PointPage[][] {
  const batches: PointPage[][] = [];

  for (const page of pages) {
    const last = batches.at(-1);
    const size = last?.reduce((sum, { text }) => sum + text.length, 0) ?? 0;

    if (last && size + page.text.length <= BATCH_CHARACTERS) {
      last.push(page);
    } else {
      batches.push([page]);
    }
  }

  return batches;
}

/** Every page of the documents picked for a course, in lots one call can read. */
export async function listPointBatches(
  courseId: string,
): Promise<{ batches: PointPage[][]; isWhole: boolean }> {
  const reading = await findAnsweringCompany(courseId);
  const sources = reading?.pickedOnly ? await loadCompanySources(reading) : [];

  const pages = toMaterialPages(sources).map(({ page, sourceId, text, title }) => ({
    page,
    sourceId,
    text,
    textHash: hashText(text),
    title,
  }));

  const batches = toBatches(pages);
  return { batches: batches.slice(0, MAX_BATCHES), isWhole: batches.length <= MAX_BATCHES };
}

/** The course's documents that a run has to wait for: just added, and still being read. */
export async function countUnreadPicks({
  documentIds,
  organizationId,
}: {
  documentIds: readonly string[];
  organizationId: string;
}): Promise<number> {
  return documentIds.length > 0
    ? prisma.brandDocument.count({
        where: {
          archivedAt: null,
          id: { in: [...documentIds] },
          organizationId,
          readAt: null,
          state: { in: ["owed", "reading"] },
        },
      })
    : 0;
}
