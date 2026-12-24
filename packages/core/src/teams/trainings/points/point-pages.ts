import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { loadCompanySources } from "../../../brands/problems/_utils/company-sources";
import { findAnsweringCompany } from "../../../brands/problems/company-pages";
import { type MaterialPage, toMaterialPages } from "../../../library/sources/material-pages";
import { systemDb } from "../../access/system-db";
import { readBrief } from "../brief";

const BATCH_CHARACTERS = 10_000;
const MAX_BATCHES = 40;

export type PointPage = Pick<MaterialPage, "page" | "text" | "title"> & {
  /** Null for what somebody typed to ask for the course. */
  sourceId: string | null;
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

type ReadPage = Pick<PointPage, "page" | "sourceId" | "textHash">;

function toPageKey({ sourceId, textHash }: { sourceId: string | null; textHash: string }): string {
  return `${sourceId}:${textHash}`;
}

/** "Only the driver can say yes" in the sentence that asks for a course is as much a rule as one in a file. */
async function readTypedPage({
  organizationId,
  trainingId,
}: {
  organizationId: string;
  trainingId: string;
}): Promise<PointPage[]> {
  const training = await systemDb(prisma, organizationId).teamsTraining.findFirst({
    where: { id: trainingId },
  });

  const { words } = readBrief(training?.brief);

  // A file picked alone gives the course its own name for words.
  return words && words !== training?.title
    ? [
        {
          page: null,
          sourceId: null,
          text: words,
          textHash: hashText(words),
          title: "What the company typed",
        },
      ]
    : [];
}

/**
 * A page that says what it said when its rules were found isn't read again: another reading could only lose
 * one of them.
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

  const pages: PointPage[] = [
    ...(await readTypedPage({ organizationId, trainingId })),
    ...toMaterialPages(sources).map(({ page, sourceId, text, title }) => ({
      page,
      sourceId,
      text,
      textHash: hashText(text),
      title,
    })),
  ];

  const known = await systemDb(prisma, organizationId).teamsPoint.findMany({
    select: { sourceId: true, textHash: true },
    where: { trainingId, words: { not: "" } },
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
