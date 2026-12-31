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

/** Where one file of the company's typeface is kept. Null for another company's. */
export async function findFontFile({
  file,
  fontId,
  organizationId,
}: {
  file: number;
  fontId: string;
  organizationId: string;
}) {
  const font = await db.query.brandFonts.findFirst({
    columns: { files: true },
    where: { id: fontId, organizationId },
  });

  return (font && fontFilesSchema.parse(font.files)[file]) ?? null;
}
