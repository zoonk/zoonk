import "server-only";
import { db, desc, getAddressWhere } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { getAcademy } from "../academy/get-academy";
import { isPrivateSite } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";
import { toBrandCourse } from "./_utils/brand-course";
import { type BrandProfile } from "./contract";
import { getProductCourseWhere } from "./list-brands";

const MAX_COURSES = 24;

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return db.query.organizations
    .findFirst({
      where: { ...getAddressWhere(brandSlug), kind: "brand", slug: { ne: AI_ORG_SLUG } },
      with: {
        brandPages: {
          where: {
            language,
            organization: { brandSite: { languages: { arrayContains: [language] } } },
          },
        },
        brandSite: true,
        courses: {
          columns: { id: true, slug: true, title: true },
          limit: MAX_COURSES,
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: getProductCourseWhere(language),
        },
        products: {
          columns: { id: true, name: true },
          orderBy: { id: "asc" },
          where: { archivedAt: { isNull: true } },
        },
      },
    })
    .then((row) => row ?? null);
}

/** The company's courses, as its own page groups them. */
async function readPageCourses(place: { language: string; organizationId: string }) {
  const { firstCourses, shelves } = await getAcademy(place);

  return {
    firstCourses: firstCourses.map((course) => toBrandCourse(course)),
    shelves: shelves.map(({ courses, guides, id, title }) => ({
      courses: courses.map((course) => toBrandCourse(course)),
      guides: guides.map((guide) => ({
        courses: guide.courses.map((course) => toBrandCourse(course)),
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
