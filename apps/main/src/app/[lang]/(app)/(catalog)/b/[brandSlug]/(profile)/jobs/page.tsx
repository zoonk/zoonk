import { getBrandTabStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { JobRows } from "@zoonk/learner-web/company/job-rows";
import { NoJobs } from "@zoonk/learner-web/company/profile-empties";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/jobs">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getBrandTabStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, language } = await readBrand(params);

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    href: `/b/${brand.slug}/jobs`,
    isIndexed: brand.hasJobs,
    language,
    title: t({
      description: "A search result's title for a company's open jobs. {brand} is its name.",
      message: "Jobs at {brand}",
      values: { brand: brand.name },
    }),
  });
}

export default async function BrandJobsPage({ params }: Props) {
  const { brand } = await readBrand(params);

  if (!brand) {
    return null;
  }

  const jobs = await listBrandOpenings(brand.slug);

  return jobs?.length ? (
    <JobRows home={`/b/${brand.slug}`} jobs={jobs} />
  ) : (
    <NoJobs name={brand.name} />
  );
}
