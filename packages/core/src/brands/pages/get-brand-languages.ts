import "server-only";
import { db, foundRow, sql } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

/**
 * The languages of a company's page: the ones it offers, the main one first, the ones its words are
 * ready in, and how many times visitors asked something in each, offered or not.
 */
export async function getBrandLanguages(
  organizationId?: string,
): Promise<
  | BrandRefusal
  | {
      asked: { language: string; times: number }[];
      offered: string[];
      status: "ready";
      written: string[];
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const [site, pages, asked] = await Promise.all([
    db.query.brandSites
      .findFirst({ columns: { languages: true }, where: { organizationId: reader.organizationId } })
      .then(foundRow),
    db.query.brandPages.findMany({
      columns: { language: true },
      where: { organizationId: reader.organizationId },
    }),
    db
      .execute<{ language: string; times: number }>(sql`
      SELECT language, sum(ask_count)::int AS times
      FROM brand_problems
      WHERE organization_id = ${reader.organizationId}::uuid AND ask_count > 0
      GROUP BY language
      ORDER BY times DESC, language
    `)
      .then(({ rows }) => rows),
  ]);

  return {
    asked,
    offered: site.languages,
    status: "ready",
    written: pages.map((page) => page.language),
  };
}
