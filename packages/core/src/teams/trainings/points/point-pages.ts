import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { loadCompanySources } from "../../../brands/problems/_utils/company-sources";
import { findAnsweringCompany } from "../../../brands/problems/company-pages";
import { type MaterialPage, toMaterialPages } from "../../../library/sources/material-pages";
import { systemDb } from "../../access/system-db";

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

/** A page some rule was found on, by its words. */
type ReadPage = Pick<PointPage, "page" | "sourceId" | "textHash">;

function toPageKey({ sourceId, textHash }: { sourceId: string | null; textHash: string }): string {
  return `${sourceId}:${textHash}`;
}

/**
 * Every page of the documents picked for a course, in lots one call can read. A page that says what it said when
 * its rules were found isn't read again: another reading could only lose one of them.
 */
export async function listPointBatches({
  courseId,
  organizationId,
  trainingId,
}: {
  courseId: string;
  organizationId: string;
  trainingId: string;
}): Promise<{ batches: PointPage[][]; isWhole: boolean; unchanged: ReadPage[] }> {
  const reading = await findAnsweringCompany(courseId);
  const sources = reading?.pickedOnly ? await loadCompanySources(reading) : [];

  const pages = toMaterialPages(sources).map(({ page, sourceId, text, title }) => ({
    page,
    sourceId,
    text,
    textHash: hashText(text),
    title,
  }));

  const known = await systemDb(prisma, organizationId).teamsPoint.findMany({
    select: { sourceId: true, textHash: true },
    where: { sourceId: { not: null }, trainingId, words: { not: "" } },
  });

  const read = new Set(known.map((point) => toPageKey(point)));
  const batches = toBatches(pages.filter((page) => !read.has(toPageKey(page))));

  return {
    batches: batches.slice(0, MAX_BATCHES),
    isWhole: batches.length <= MAX_BATCHES,
    unchanged: pages.flatMap(({ page, sourceId, textHash }) =>
      read.has(toPageKey({ sourceId, textHash })) ? [{ page, sourceId, textHash }] : [],
    ),
  };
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
