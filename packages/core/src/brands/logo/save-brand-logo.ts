import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { sitePageTags } from "../sites/get-site";
import { findBrandLogo } from "./find-brand-logo";
import { readIconColor, readThemeColor } from "./logo-color";

/** A site that was down gets another look each day; one that shows no logo isn't asked forever. */
const DAYS_LOOKED_FOR = 7;

/** Nobody chose its logo or took it off, so the one its own site shows is still wanted. */
const OWED = {
  OR: [{ brandSite: false }, { brandSite: { removedAt: { isNull: true } } }],
  domain: { isNotNull: true },
  kind: "brand",
  logo: { isNull: true },
  logoOwedAt: { isNotNull: true },
} satisfies Filter<"organizations">;

/** Internal workflow bridge for the daily sweep. */
export async function listOwedLogos(now = new Date()): Promise<string[]> {
  const companies = await db.query.organizations.findMany({
    columns: { id: true },
    where: { ...OWED, logoOwedAt: { gt: new Date(now.getTime() - DAYS_LOOKED_FOR * MS_PER_DAY) } },
  });

  return companies.map(({ id }) => id);
}

/** Research found its logo before it had a page to color. */
const UNCOLORED = {
  brandSite: { claimedAt: { isNull: true }, color: { isNull: true }, removedAt: { isNull: true } },
  domain: { isNotNull: true },
  kind: "brand",
} satisfies Filter<"organizations">;

/** Internal workflow bridge: a company's first logo and color, from its own website. */
export async function saveBrandLogo(organizationId: string): Promise<void> {
  const company = await db.query.organizations.findFirst({
    columns: { domain: true, logo: true, website: true },
    where: { OR: [OWED, UNCOLORED], id: organizationId },
  });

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

  await db.transaction(async (tx) => {
    if (uploaded) {
      await tx
        .update(tables.organizations)
        .set({ logo: uploaded.data, logoOwedAt: null })
        .where(matching.organizations({ ...OWED, id: organizationId }));
    }

    if (color) {
      await tx
        .update(tables.brandSites)
        .set({ color })
        .where(matching.brandSites({ color: { isNull: true }, organizationId }));
    }
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
