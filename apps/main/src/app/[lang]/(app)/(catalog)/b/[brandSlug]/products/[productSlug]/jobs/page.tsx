import { getProductMetadata } from "@/lib/brands/brand-metadata";
import { readProduct } from "@/lib/brands/read-brand";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { JobRows } from "@zoonk/learner-web/company/job-rows";
import { NoJobs } from "@zoonk/learner-web/company/profile-empties";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/products/[productSlug]/jobs">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getProductStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getProductMetadata({
    describe: (product) => ({
      isIndexed: false,
      title: t({
        description:
          "A page's title in its tab: the jobs of the team that makes a product. {product} is its name.",
        message: "Jobs on {product}",
        values: { product: product.name },
      }),
    }),
    params,
    tab: "/jobs",
  });
}

/** What the company does hire for, when none of it is about this product. */
async function CompanyJobsLink({ company }: { company: { name: string; slug: string } }) {
  const t = await getExtracted();

  return (
    <Link className={buttonVariants({ variant: "outline" })} href={`/b/${company.slug}/jobs`}>
      {t({
        description: "A search result's title for a company's open jobs. {brand} is its name.",
        message: "Jobs at {brand}",
        values: { brand: company.name },
      })}
    </Link>
  );
}

export default async function ProductJobsPage({ params }: Props) {
  const { product } = await readProduct(params);

  if (!product) {
    return null;
  }

  const { id, name } = product;
  const open = (await listBrandOpenings(product.brand.slug)) ?? [];
  const jobs = open.filter(({ productIds }) => productIds.includes(id));

  return jobs.length > 0 ? (
    <JobRows home={`/b/${product.brand.slug}`} jobs={jobs} />
  ) : (
    <NoJobs action={open.length > 0 && <CompanyJobsLink company={product.brand} />} name={name} />
  );
}
