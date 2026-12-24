import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PrivateFile, readPrivateFile } from "../../files/private-file";
import { getMaterialUnit, toSourcePages } from "../../library/sources/material-pages";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readTeams } from "../access/run-teams-capability";
import { notThere } from "../access/teams-answer";

type Page = { number: number; sourceId: string; text: string; title: string; url: string | null };

type PageSource = Pick<
  Source,
  "contentHash" | "extractedText" | "id" | "mimeType" | "title" | "url"
>;

/** A file's own pages by the number printed for people, and anything without pages whole. */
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
 * One page of a document, in the words we read there, which are the ones a course is checked against. With a rule
 * of a course, it opens where that rule is.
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
    /** Of its pages with words on them. Null at an end. */
    next: z.int().nullable(),
    /** Null while nobody could read it. */
    page: z
      .object({
        number: z.int(),
        text: z.string(),
        /** The page's own, when each has one, such as a website's. */
        title: z.string(),
        url: z.string().nullable(),
      })
      .nullable(),
    pages: z.int(),
    previous: z.int().nullable(),
    /** The rule it was opened for, as the page says it. */
    rule: z.string().nullable(),
    title: z.string(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db }, { documentId, page: asked, pointId }) => {
    const [document, point] = await Promise.all([
      prisma.brandDocument.findFirst({
        include: {
          sources: {
            include: { source: true },
            orderBy: [{ createdAt: "asc" }, { sourceId: "asc" }],
            where: { source: { extractedText: { not: null }, organizationId, replacedById: null } },
          },
        },
        where: { archivedAt: null, id: documentId, organizationId },
      }),
      pointId ? db.teamsPoint.findFirst({ where: { id: pointId } }) : null,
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

/** Where a document's own file is in our private storage, for the route that sends it to whoever may read it. */
export const seeDocumentFile = defineTeamsRead({
  input: z.strictObject({ documentId: uuidSchema() }),
  name: "seeDocumentFile",
  needs: "writes",
  output: z.object({ pathname: z.string(), title: z.string() }),
  reach: "company",
  run: async ({ actor: { organizationId } }, { documentId }) => {
    const document = await prisma.brandDocument.findFirst({
      where: { archivedAt: null, id: documentId, organizationId, origin: "upload" },
    });

    return document?.url ? { pathname: document.url, title: document.title } : notThere();
  },
  tool: false,
});

/** The file as they sent it. Its address says which company, and storage's own never leaves us. */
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
        file: await readPrivateFile({ ifNoneMatch, pathname: answer.data.pathname }),
        title: answer.data.title,
      }
    : { file: { status: "notFound" }, title: "" };
}
