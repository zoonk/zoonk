import "server-only";
import { prisma } from "@zoonk/db";
import { sourceKey } from "../pages/generation";
import { type OwnWebsite, listOwnWebsites } from "./own-websites";

type WebsitePage = { sourceId: string; text: string };

function toPages(sources: readonly { extractedText: string | null; id: string }[]): WebsitePage[] {
  return sources.flatMap(({ extractedText, id }) =>
    extractedText ? [{ sourceId: id, text: extractedText }] : [],
  );
}

async function readPages(website: OwnWebsite): Promise<WebsitePage[]> {
  const sources = await prisma.source.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { extractedText: true, id: true },
    where: { brandDocuments: { some: { documentId: website.id } }, extractedText: { not: null } },
  });

  return toPages(sources);
}

/** Until the company pays, its first website's text is the one its page was made from. */
async function readFirstText(organizationId: string): Promise<WebsitePage[]> {
  const source = await prisma.source.findFirst({
    select: { extractedText: true, id: true },
    where: { identityKey: sourceKey(organizationId) },
  });

  return source ? toPages([source]) : [];
}

async function readWebsite({
  organizationId,
  website,
}: {
  organizationId: string;
  website: OwnWebsite;
}) {
  const [pages, products] = await Promise.all([
    readPages(website),
    prisma.product.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { description: true, id: true, name: true },
      where: { archivedAt: null, organizationId, websiteDocumentId: website.id },
    }),
  ]);

  const read = pages.length > 0 || !website.isMain ? pages : await readFirstText(organizationId);

  return { ...website, pages: read, products };
}

/** What each website the company showed is its own says, and the products taken from it. */
export async function readOwnWebsites(organizationId: string) {
  const { websites } = await listOwnWebsites(organizationId);
  return Promise.all(websites.map((website) => readWebsite({ organizationId, website })));
}
