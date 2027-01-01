import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { listCompanyFonts } from "./company-fonts";
import { drawLook } from "./draw-look";
import { type CompanyLook, companyLookSchema } from "./look-contract";

export function toCompanyLook(stored: unknown): CompanyLook | null {
  return companyLookSchema.nullable().parse(stored);
}

export const listFontIds = ({ text, title }: CompanyLook) =>
  [text.fontId, title.fontId].filter((id) => id !== null);

/** Every typeface the look names is one of the company's own. */
export async function ownsLookFonts(
  { look, siteId }: { look: CompanyLook; siteId: string },
  client: TransactionClient = db,
): Promise<boolean> {
  const ids = [...new Set(listFontIds(look))];

  const owned = await client.query.brandFonts.findMany({
    columns: { id: true },
    where: { id: { in: ids }, organization: { brandSite: { id: siteId } } },
  });

  return owned.length === ids.length;
}

/** What the company's pages wear, ready to draw. Null for our own design. */
export async function getDrawnLook(organizationId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const site = await db.query.brandSites.findFirst({
    columns: { look: true },
    where: { organizationId },
  });

  const look = toCompanyLook(site?.look ?? null);
  const fonts = look && (await listCompanyFonts({ ids: listFontIds(look), organizationId }));
  return look && fonts && drawLook({ fonts, look, reader: "page" });
}
