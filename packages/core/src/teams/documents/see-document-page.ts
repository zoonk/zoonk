import "server-only";
import { type Source, asc, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PrivateFile, readPrivateFile } from "../../files/read-private-file";
import { getMaterialUnit, toSourcePages } from "../../library/sources/material-pages";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readTeams } from "../access/run-teams-capability";
import { notThere } from "../access/teams-answer";

type Page = { number: number; sourceId: string; text: string; title: string; url: string | null };

type PageSource = Pick<
  Source,
  "contentHash" | "extractedText" | "id" | "mimeType" | "title" | "url"
>;

function toPages(sources: readonly PageSource[]): Page[] {
  const [first, ...others] = sources;

  if (first && others.length === 0 && getMaterialUnit(first.mimeType) !== "section") {
    return toSourcePages({ index: 0, source: { ...first, text: first.extractedText ?? "" } }).map(
      ({ page, text }) => ({
        number: page ?? 1,
        sourceId: first.id,
        text,
        title: first.title,
        url: null,
      }),
    );
  }

  return sources.map(({ extractedText, id, title, url }, index) => ({
    number: index + 1,
    sourceId: id,
    text: extractedText ?? "",
    title,
    url,
  }));
}

/**
 * In the words we read there, which are the ones a course is checked against. With a rule of a course, it
 * opens where that rule is.
 */
export const seeDocumentPage = defineTeamsRead({
  input: z.strictObject({
    documentId: uuidSchema(),
    page: z.int().positive().optional(),
    pointId: uuidSchema().optional(),
  }),
  name: "seeDocumentPage",
  needs: "writes",
  output: z.object({
    isFile: z.boolean(),
    next: z.int().nullable(),
    page: z
      .object({ number: z.int(), text: z.string(), title: z.string(), url: z.string().nullable() })
      .nullable(),
    pages: z.int(),
    previous: z.int().nullable(),
    rule: z.string().nullable(),
    title: z.string(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client }, { documentId, page: asked, pointId }) => {
    const [document, point] = await Promise.all([
      db.query.brandDocuments.findFirst({
        where: { archivedAt: { isNull: true }, id: documentId, organizationId },
        with: {
          sources: {
            orderBy: (row) => [asc(row.createdAt), asc(row.sourceId)],
            where: {
              source: {
                extractedText: { isNotNull: true },
                organizationId,
                replacedById: { isNull: true },
              },
            },
            with: { source: true },
          },
        },
      }),
      pointId ? client.query.teamsPoints.findFirst({ where: { id: pointId } }) : null,
    ]);

    if (!document) {
      return notThere();
    }

    const pages = toPages(document.sources.map(({ source }) => source));

    const ofSource = pages.filter(({ sourceId }) => sourceId === point?.sourceId);
    const ofRule = ofSource.find(({ number }) => number === point?.page) ?? ofSource[0];

    const page = (asked && pages.find(({ number }) => number === asked)) || ofRule || pages[0];
    const place = page ? pages.indexOf(page) : -1;

    return {
      isFile: document.origin === "upload",
      next: pages[place + 1]?.number ?? null,
      page: page ?? null,
      pages: pages.at(-1)?.number ?? 0,
      previous: pages[place - 1]?.number ?? null,
      rule: page && page === ofRule ? (point?.words ?? null) : null,
      title: document.title,
    };
  },
  tool: false,
});

const seeDocumentFile = defineTeamsRead({
  input: z.strictObject({ documentId: uuidSchema() }),
  name: "seeDocumentFile",
  needs: "writes",
  output: z.object({ pathname: z.string(), title: z.string() }),
  reach: "company",
  run: async ({ actor: { organizationId } }, { documentId }) => {
    const document = await db.query.brandDocuments.findFirst({
      where: { archivedAt: { isNull: true }, id: documentId, organizationId, origin: "upload" },
    });

    return document?.url ? { pathname: document.url, title: document.title } : notThere();
  },
  tool: false,
});

/** Its address says which company, and storage's own never leaves us. */
export async function readDocumentFile({
  company,
  documentId,
  ifNoneMatch,
}: {
  company: string;
  documentId: string;
  ifNoneMatch: string | null;
}): Promise<{ file: PrivateFile; title: string }> {
  const answer = await readTeams(seeDocumentFile, { company, input: { documentId } });

  return answer.status === "ready"
    ? {
        file: await readPrivateFile({ file: answer.data.pathname, ifNoneMatch }),
        title: answer.data.title,
      }
    : { file: { status: "notFound" }, title: "" };
}
