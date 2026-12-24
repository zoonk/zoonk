import "server-only";
import { getAddressWhere, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { type AcademyCourse, getAcademy } from "../academy/get-academy";
import { isPrivateSite } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";
import { type BrandCourse, type BrandProfile } from "./contract";
import { getProductCourseWhere } from "./list-brands";

const MAX_COURSES = 24;

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return prisma.organization.findFirst({
    include: {
      brandPages: { where: { language } },
      brandSite: true,
      courses: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, slug: true, title: true },
        take: MAX_COURSES,
        where: getProductCourseWhere(language),
      },
      products: {
        orderBy: { id: "asc" },
        select: { id: true, name: true },
        where: { archivedAt: null },
      },
    },
    where: { ...getAddressWhere(brandSlug), kind: "brand", slug: { not: AI_ORG_SLUG } },
  });
}

const toCourse = ({
  id,
  imageUrl,
  lessons,
  line,
  product,
  slug,
  title,
}: AcademyCourse): BrandCourse => ({ id, imageUrl, lessons, line, product, slug, title });

/** The company's courses, as its own page groups them. */
async function readPageCourses(place: { language: string; organizationId: string }) {
  const { firstCourses, shelves } = await getAcademy(place);

  return {
    firstCourses: firstCourses.map((course) => toCourse(course)),
    shelves: shelves.map(({ courses, guides, id, title }) => ({
      courses: courses.map((course) => toCourse(course)),
      guides: guides.map((guide) => ({
        courses: guide.courses.map((course) => toCourse(course)),
        product: guide.product,
      })),
      id,
      title,
    })),
  };
}

/**
 * A brand as anyone sees it. A page nobody claimed is private, so without courses of ours its brand
 * isn't found, and with them nothing of that page shows. A page taken down stays down.
 */
export async function getBrandProfile({
  brandSlug,
  language,
}: {
  brandSlug: string;
  language: string;
}): Promise<BrandProfile | null> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, companyNameTag(brandSlug));

  const brand = await findBrand({ brandSlug, language });

  if (!brand) {
    return null;
  }

  cacheTag(siteTag(brand.id));

  const { brandSite, courses, id, name, products, slug } = brand;

  if (brandSite?.removedAt) {
    return null;
  }

  if (
    brandSite &&
    isPrivateSite({ claimed: Boolean(brandSite.claimedAt), state: brandSite.state })
  ) {
    return null;
  }

  const shared = { courses, id, name, products, slug };

  if (brandSite?.claimedAt && brandSite.state === "ready") {
    const [page] = brand.brandPages;

    return {
      ...shared,
      ...(await readPageCourses({ language, organizationId: id })),
      color: brandSite.color,
      domain: brand.domain,
      example: page?.example ?? null,
      kind: "company",
      line: page?.line ?? null,
      logo: brand.logo,
      url: siteUrl({ path: "/", slug }),
    };
  }

  return courses.length > 0
    ? {
        ...shared,
        color: null,
        domain: null,
        example: null,
        firstCourses: [],
        kind: "zoonk",
        line: null,
        logo: null,
        shelves: [],
        url: null,
      }
    : null;
}
