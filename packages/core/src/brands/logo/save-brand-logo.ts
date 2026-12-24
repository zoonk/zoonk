import "server-only";
import { type Filter, and, or, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { sitePageTags } from "../sites/get-site";
import { findBrandLogo } from "./find-brand-logo";
import { readIconColor, readThemeColor } from "./logo-color";

/** A site that was down gets another look each day; one that shows no logo isn't asked forever. */
const DAYS_LOOKED_FOR = 7;

/** Nobody chose its logo or took it off, so the one its own site shows is still wanted. */
const owesLogo: Filter<"Organization"> = (row) =>
  and(
    or(
      row.brandSite.none(),
      row.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
    ),
    row.domain.isNotNull(),
    row.kind.eq("brand"),
    row.logo.isNull(),
    row.logoOwedAt.isNotNull(),
  );

/** Internal workflow bridge for the daily sweep. */
export async function listOwedLogos(now = new Date()): Promise<string[]> {
  const companies = await prisma.orm.public.Organization.where(owesLogo)
    .where((row) => row.logoOwedAt.gt(new Date(now.getTime() - DAYS_LOOKED_FOR * MS_PER_DAY)))
    .select("id")
    .all();

  return companies.map(({ id }) => id);
}

/** Research found its logo before it had a page to color. */
const lacksColor: Filter<"Organization"> = (row) =>
  and(
    row.brandSite.some((brandSite) =>
      and(brandSite.claimedAt.isNull(), brandSite.color.isNull(), brandSite.removedAt.isNull()),
    ),
    row.domain.isNotNull(),
    row.kind.eq("brand"),
  );

/** Internal workflow bridge: a company's first logo and color, from its own website. */
export async function saveBrandLogo(organizationId: string): Promise<void> {
  const company = await prisma.orm.public.Organization.where((row, tools) =>
    and(or(owesLogo(row, tools), lacksColor(row, tools)), row.id.eq(organizationId)),
  )
    .select("domain", "logo", "website")
    .first();

  if (!company) {
    return;
  }

  const { logo, themeColor } = await findBrandLogo(company.website ?? `https://${company.domain}/`);
  const color = (logo && (await readIconColor(logo.image))) ?? readThemeColor(themeColor);

  const uploaded =
    logo &&
    !company.logo &&
    (await uploadImage({ fileName: `brands/${organizationId}/logo.webp`, image: logo.image }));

  if (uploaded && uploaded.error) {
    throw uploaded.error;
  }

  await prisma.transaction(async (tx) => {
    await tx.orm.public.Organization.where(owesLogo)
      .where({ id: organizationId })
      .updateAndCount(uploaded ? { logo: uploaded.data, logoOwedAt: null } : {});

    await tx.orm.public.BrandSite.where({ color: null, organizationId }).updateAndCount({
      color: color ?? undefined,
    });
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
