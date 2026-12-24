import "server-only";
import { prisma } from "@zoonk/db";
import { DOCUMENT_USES } from "../documents/contract";
import { type AskedProblem, askedProblems } from "../problems/_utils/asked-problems";
import { readOwnWebsites } from "../websites/read-own-websites";
import { shareRoom } from "./share-room";

/** What the writer reads of everything a company published, about 15 long pages. */
const MAX_CHARACTERS = 60_000;
const MAX_QUESTIONS = 30;
/** Fewer than this, and one visitor could choose what a company's page teaches. */
const MIN_PEOPLE = 3;

/** One page or file, under the name the company knows its website or document by. */
export type AcademySource = { name: string; sourceId: string; text: string };

type Published = { name: string; pages: { sourceId: string; text: string }[] };

/** Files and folders the company added for its customers. A website is one only once it's proved. */
async function readDocuments(organizationId: string): Promise<Published[]> {
  const documents = await prisma.brandDocument.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      sources: {
        orderBy: [{ createdAt: "asc" }, { sourceId: "asc" }],
        select: { source: { select: { extractedText: true, id: true } } },
        where: {
          source: { extractedText: { not: null }, replacedById: null, visibility: "public" },
        },
      },
      title: true,
    },
    where: { ...DOCUMENT_USES.product, archivedAt: null, organizationId, origin: { not: "site" } },
  });

  return documents.map(({ sources, title }) => ({
    name: title,
    pages: sources.flatMap(({ source: { extractedText, id } }) =>
      extractedText ? [{ sourceId: id, text: extractedText }] : [],
    ),
  }));
}

/** What the company says its customers ask, and what several people brought, the most asked first. */
function readQuestions(organizationId: string) {
  return prisma.$queryRaw<Pick<AskedProblem, "id" | "title">[]>`
    SELECT id, title FROM (${askedProblems(organizationId)}) asked
    WHERE tickets > 0 OR people >= ${MIN_PEOPLE}
    ORDER BY people + tickets DESC, id
    LIMIT ${MAX_QUESTIONS}
  `;
}

/**
 * Everything a company has shared for its customers by now: the websites it showed are its own, its
 * documents for them and what they asked. Never what only its team may read. Each website and
 * document gets an equal share of the room, so a long file never pushes another out.
 */
export async function gatherAcademyMaterial(organizationId: string) {
  const [websites, documents, questions] = await Promise.all([
    readOwnWebsites(organizationId),
    readDocuments(organizationId),
    readQuestions(organizationId),
  ]);

  const published: Published[] = [
    ...websites.map(({ name, pages }) => ({ name, pages })),
    ...documents,
  ].filter(({ pages }) => pages.length > 0);

  const room = shareRoom({
    sizes: published.map(({ pages }) => pages.reduce((sum, page) => sum + page.text.length, 0)),
    total: MAX_CHARACTERS,
  });

  const sources: AcademySource[] = published.flatMap(({ name, pages }, index) =>
    clipPages({ pages, room: room[index] ?? 0 }).map((page) => ({ ...page, name })),
  );

  return { questions, sources };
}

/** The first pages whole, and what still fits of the next. */
function clipPages({ pages, room }: { pages: Published["pages"]; room: number }) {
  return pages
    .map((page, index) => {
      const before = pages.slice(0, index).reduce((sum, { text }) => sum + text.length, 0);
      return { ...page, text: page.text.slice(0, Math.max(0, room - before)) };
    })
    .filter(({ text }) => text !== "");
}

/** The sources as the writer reads them: each under its name. */
export function formatAcademySources(sources: readonly AcademySource[]): string {
  return [...Map.groupBy(sources, ({ name }) => name)]
    .map(([name, pages]) => [`## ${name}`, ...pages.map(({ text }) => text)].join("\n\n"))
    .join("\n\n");
}
