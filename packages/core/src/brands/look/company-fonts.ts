import "server-only";
import { type BrandFont, type TransactionClient, db } from "@zoonk/db";
import { type CompanyFont } from "./draw-look";
import { fontFilesSchema, fontMetricsSchema } from "./look-contract";

export function toCompanyFont({ files, id, metrics, name }: BrandFont): CompanyFont {
  return {
    files: fontFilesSchema
      .parse(files)
      .map(({ format, letters, weights }) => ({ format, letters, weights })),
    id,
    metrics: fontMetricsSchema.parse(metrics),
    name,
  };
}

/** The company's own typefaces, the newest first. */
export async function listCompanyFonts(
  { ids, organizationId }: { ids?: readonly string[]; organizationId: string },
  client: TransactionClient = db,
): Promise<CompanyFont[]> {
  const rows = await client.query.brandFonts.findMany({
    orderBy: { createdAt: "desc" },
    where: { organizationId, ...(ids && { id: { in: [...ids] } }) },
  });

  return rows.map((row) => toCompanyFont(row));
}
