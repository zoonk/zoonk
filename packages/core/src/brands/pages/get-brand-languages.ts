import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { siteTag } from "../sites/get-site";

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

  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(siteTag(actor.organizationId));

  const now = await getRequestInstant();
  const since = new Date(now.getTime() - DAYS_COUNTED * MS_PER_DAY);

  const [site, pages, asked] = await Promise.all([
    prisma.brandSite.findUniqueOrThrow({
      select: { languages: true },
      where: { organizationId: actor.organizationId },
    }),
    prisma.brandPage.findMany({
      select: { language: true },
      where: { organizationId: actor.organizationId },
    }),
    prisma.$queryRaw<{ language: string; people: number }[]>`
      SELECT coalesce(reader_language, language) AS language, count(DISTINCT user_id)::int AS people
      FROM onboarding_drafts
      WHERE organization_id = ${actor.organizationId}::uuid AND created_at >= ${since}
      GROUP BY 1
      ORDER BY people DESC, language
    `,
  ]);

  return {
    asked,
    offered: site.languages,
    status: "ready",
    written: pages.map((page) => page.language),
  };
}
