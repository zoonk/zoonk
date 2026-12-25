import "server-only";
import { db, foundRow, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

const DAYS_COUNTED = 30;

/**
 * The languages of a company's page: the ones it offers, the main one first, the ones its words are
 * ready in, and how many people asked something in each over the last 30 days, offered or not.
 */
export async function getBrandLanguages(
  organizationId?: string,
): Promise<
  | BrandRefusal
  | {
      asked: { language: string; people: number }[];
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

  const now = await getRequestInstant();
  const since = new Date(now.getTime() - DAYS_COUNTED * MS_PER_DAY);

  const [site, pages, asked] = await Promise.all([
    db.query.brandSites
      .findFirst({ columns: { languages: true }, where: { organizationId: reader.organizationId } })
      .then(foundRow),
    db.query.brandPages.findMany({
      columns: { language: true },
      where: { organizationId: reader.organizationId },
    }),
    db
      .execute<{ language: string; people: number }>(sql`
      SELECT coalesce(reader_language, language) AS language, count(DISTINCT user_id)::int AS people
      FROM onboarding_drafts
      WHERE organization_id = ${reader.organizationId}::uuid AND created_at >= ${since}
      GROUP BY 1
      ORDER BY people DESC, language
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
