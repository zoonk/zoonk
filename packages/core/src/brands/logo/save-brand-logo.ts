import "server-only";
import { type OrganizationWhereInput, prisma } from "@zoonk/db";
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
  OR: [{ brandSite: null }, { brandSite: { removedAt: null } }],
  domain: { not: null },
  kind: "brand",
  logo: null,
  logoOwedAt: { not: null },
} satisfies OrganizationWhereInput;

/** Internal workflow bridge for the daily sweep. */
export async function listOwedLogos(now = new Date()): Promise<string[]> {
  const companies = await prisma.organization.findMany({
    select: { id: true },
    where: { ...OWED, logoOwedAt: { gt: new Date(now.getTime() - DAYS_LOOKED_FOR * MS_PER_DAY) } },
  });

  return companies.map(({ id }) => id);
}

/** Internal workflow bridge: a company's first logo and color, from its own website. */
export async function saveBrandLogo(organizationId: string): Promise<void> {
  const company = await prisma.organization.findFirst({
    select: { domain: true, website: true },
    where: { ...OWED, id: organizationId },
  });

  if (!company) {
    return;
  }

  const { logo, themeColor } = await findBrandLogo(company.website ?? `https://${company.domain}/`);
  const color = (logo && (await readIconColor(logo.image))) ?? readThemeColor(themeColor);

  const uploaded =
    logo &&
    (await uploadImage({ fileName: `brands/${organizationId}/logo.webp`, image: logo.image }));

  if (uploaded?.error) {
    throw uploaded.error;
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.organization.updateMany({
      data: uploaded ? { logo: uploaded.data, logoOwedAt: null } : {},
      where: { ...OWED, id: organizationId },
    });

    if (count > 0 && color) {
      await tx.brandSite.updateMany({ data: { color }, where: { color: null, organizationId } });
    }
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
