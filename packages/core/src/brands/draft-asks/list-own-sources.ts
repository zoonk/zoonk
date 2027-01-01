import "server-only";
import { asc, db } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

const MOST_SHOWN = 50;

export type OwnSource = { id: string; isFile: boolean; title: string };

/** What the company already gave us that a page's lesson can be written from: never its team's alone. */
export async function listOwnSources(
  organizationId?: string,
): Promise<BrandRefusal | { sources: OwnSource[]; status: "ready" }> {
  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const rows = await db.query.brandDocuments.findMany({
    columns: { id: true, origin: true, title: true },
    limit: MOST_SHOWN,
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: {
      archivedAt: { isNull: true },
      audience: "public",
      organizationId: reader.organizationId,
      state: "ready",
      topic: "product",
    },
  });

  return {
    sources: rows.map(({ id, origin, title }) => ({ id, isFile: origin === "upload", title })),
    status: "ready",
  };
}
