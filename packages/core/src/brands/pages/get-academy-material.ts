import "server-only";
import { asc, db, desc, foundRow } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { isSamePage } from "../../library/products/site-addresses";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { hasSetupRoom } from "../_utils/setup";
import { type DocumentSummary, listBrandDocuments } from "../documents/list-brand-documents";
import { readFindings } from "../websites/findings";

const MAX_QUESTIONS = 12;

/** What it brought to the academy, by name. */
export type AcademySource = DocumentSummary & { finds: string[] };

export type AcademyMaterial = {
  /** Another file or address can still be added before going live. */
  hasRoom: boolean;
  /** What the company sells, with what another website of its own just added to it. */
  products: { id: string; isNew: boolean; name: string }[];
  /** What its customers ask, the most common first. */
  questions: { id: string; title: string }[];
  sources: AcademySource[];
  /** Its own help center and shop, linked from its website and not added yet. */
  suggested: string[];
};

/** Everything an academy will be written from, as its team gathers it before pressing Build. */
export async function getAcademyMaterial(): Promise<
  BrandRefusal | (AcademyMaterial & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader();

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));

  const [listed, site, rows, products, questions, hasRoom] = await Promise.all([
    listBrandDocuments(),
    db.query.brandSites.findFirst({ where: { organizationId } }).then(foundRow),
    db.query.brandDocuments.findMany({
      columns: { findings: true, id: true, isMain: true },
      where: { archivedAt: { isNull: true }, organizationId },
    }),
    db.query.products.findMany({
      columns: { id: true, name: true, websiteDocumentId: true },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { archivedAt: { isNull: true }, organizationId },
    }),
    db.query.brandProblems.findMany({
      columns: { id: true, title: true },
      limit: MAX_QUESTIONS,
      orderBy: (row) => [desc(row.ticketCount), asc(row.id)],
      where: { organizationId, ticketCount: { gt: 0 } },
    }),
    hasSetupRoom(organizationId),
  ]);

  if (listed.status !== "ready") {
    return listed;
  }

  const main = rows.find((row) => row.isMain);

  const found = new Map(
    rows.map((row) => [row.id, readFindings(row.findings)?.products.map(({ name }) => name) ?? []]),
  );

  return {
    hasRoom,
    products: [
      ...products.map(({ id, name, websiteDocumentId }) => ({
        id,
        isNew: websiteDocumentId !== null && websiteDocumentId !== main?.id,
        name,
      })),
      // Still to be added, which Build does.
      ...[...found].flatMap(([documentId, names]) =>
        names.map((name) => ({ id: `${documentId}:${name}`, isNew: true, name })),
      ),
    ],
    questions,
    sources: listed.documents.map((document) => ({
      ...document,
      finds: [
        ...document.products.map((product) => product.name),
        ...(found.get(document.id) ?? []),
      ],
    })),
    status: "ready",
    suggested: site.linkedSites.filter((address) =>
      listed.documents.every(({ url }) => url === null || !isSamePage(url, address)),
    ),
  };
}
