import "server-only";
import { and, getAddressWhere, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { companyNameTag, siteTag } from "../../cache/tags";
import { findBrandSubscription } from "../sites/subscription";
import { asksSchema } from "./_utils/asks";
import { type BrandOpeningSummary, type BrandOpeningView } from "./contract";

/** What the posting asks for, by the language it was read in. */
function readAsks({ asks, language }: { asks: unknown; language: string }): string[] {
  return asksSchema.safeParse(asks).data?.[language] ?? [];
}

function toSummary({ id, place, slug, team, title }: BrandOpeningSummary): BrandOpeningSummary {
  return { id, place, slug, team, title };
}

/** A company whose page anyone can open. A page nobody claimed is private, its jobs included. */
function findPublicCompany(brandSlug: string) {
  return prisma.orm.public.Organization.where(getAddressWhere(brandSlug))
    .where((row) =>
      row.brandSite.some((brandSite) =>
        and(
          brandSite.claimedAt.isNotNull(),
          brandSite.removedAt.isNull(),
          brandSite.state.eq("ready"),
        ),
      ),
    )
    .select("id")
    .include("brandSite", (brandSite) => brandSite.select("paysJobPrep"))
    .first();
}

/** The jobs a company takes applications for now, by title. Null when it has no public page. */
export async function listBrandOpenings(brandSlug: string): Promise<BrandOpeningSummary[] | null> {
  "use cache";
  cacheTag(companyNameTag(brandSlug));

  const company = await findPublicCompany(brandSlug);

  if (!company) {
    return null;
  }

  cacheTag(siteTag(company.id));

  const openings = await prisma.orm.public.BrandOpening.where({
    organizationId: company.id,
    status: "open",
  })
    .orderBy([(row) => row.title.asc(), (row) => row.id.asc()])
    .all();

  return openings.map((opening) => toSummary(opening));
}

/** One job, closed ones included, since someone may still be preparing for it. */
export async function getBrandOpening({
  brandSlug,
  language,
  openingSlug,
}: {
  brandSlug: string;
  language: string;
  openingSlug: string;
}): Promise<BrandOpeningView | null> {
  "use cache";
  cacheTag(companyNameTag(brandSlug));

  const company = await findPublicCompany(brandSlug);

  if (!company) {
    return null;
  }

  cacheTag(siteTag(company.id));

  const [opening, subscription] = await Promise.all([
    prisma.orm.public.BrandOpening.where({ organizationId: company.id, slug: openingSlug }).first(),
    findBrandSubscription({ organizationId: company.id }),
  ]);

  return (
    opening && {
      ...toSummary(opening),
      applyUrl: opening.applyUrl,
      asks: readAsks({ asks: opening.asks, language }),
      isOpen: opening.status === "open",
      isPaidByCompany: Boolean(company.brandSite?.paysJobPrep && subscription),
    }
  );
}
