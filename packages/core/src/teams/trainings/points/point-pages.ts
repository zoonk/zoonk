import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { loadCompanySources } from "../../../brands/written-courses/_utils/company-sources";
import { findCourseReading } from "../../../brands/written-courses/company-pages";
import { type MaterialPage, toMaterialPages } from "../../../library/sources/material-pages";
import { systemDb } from "../../access/system-db";
import { readBrief } from "../brief";

const BATCH_CHARACTERS = 10_000;

export type PointPage = Pick<MaterialPage, "page" | "text" | "title"> & {
  /** Null for what somebody typed to ask for the course. */
  sourceId: string | null;
  textHash: string;
};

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
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { id: trainingId },
  });

  const { words } = readBrief(training?.brief);

  return words
    ? [
        {
          page: null,
          sourceId: null,
          text: words,
          textHash: sha256(words),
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
}): Promise<{ batches: PointPage[][]; startedAt: string; unchanged: ReadPage[] }> {
  const startedAt = new Date().toISOString();
  const reading = await findCourseReading(courseId);
  const sources = reading?.pickedOnly ? await loadCompanySources(reading) : [];

  const pages: PointPage[] = [
    ...(await readTypedPage({ organizationId, trainingId })),
    ...toMaterialPages(sources).map(({ page, sourceId, text, title }) => ({
      page,
      sourceId,
      text,
      textHash: sha256(text),
      title,
    })),
  ];

  const known = await systemDb(db, organizationId).query.teamsPoints.findMany({
    columns: { sourceId: true, textHash: true },
    where: { trainingId, words: { ne: "" } },
  });

  const read = new Set(known.map((point) => toPageKey(point)));

  return {
    batches: toBatches(pages.filter((page) => !read.has(toPageKey(page)))),
    startedAt,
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
    ? db.$count(
        tables.brandDocuments,
        matching.brandDocuments({
          archivedAt: { isNull: true },
          id: { in: [...documentIds] },
          organizationId,
          readAt: { isNull: true },
          state: { in: ["owed", "reading"] },
        }),
      )
    : 0;
}
