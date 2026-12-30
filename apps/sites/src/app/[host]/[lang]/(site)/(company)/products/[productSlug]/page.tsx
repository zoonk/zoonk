import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { getSiteProduct } from "@zoonk/core/brands/sites/site-content";
import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { UpdateRows } from "@zoonk/learner-web/company/update-rows";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { ProductHeader } from "@zoonk/learner-web/profile/product-header";
import { CompanyPageMain } from "@zoonk/ui/patterns/company-page/company-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/products/[productSlug]">;

async function readProduct(params: Props["params"]) {
  const [{ productSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const { organizationId } = site;
  return { product: await getSiteProduct({ language, organizationId, productSlug }), site };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { product, site } = await readProduct(params);

  return product
    ? getPublicPageMetadata({
        description: product.line ?? undefined,
        path: `/products/${product.slug}`,
        site,
        title: product.name,
      })
    : { robots: { index: false } };
}

async function Product({ params }: Pick<Props, "params">) {
  const [t, { product, site }] = await Promise.all([getExtracted(), readProduct(params)]);

  if (!product) {
    notFound();
  }

  return (
    <CompanyPageMain className="gap-8 pt-3 lg:pt-6">
      <ProductHeader product={product} />
      {product.companyCourses.length > 0 && (
        <CompanyLessons
          color={site.color}
          company={null}
          courses={product.courses}
          home=""
          lessons={product.companyCourses}
          products={[]}
          topics={[]}
          website={null}
        />
      )}
      {product.updates.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-section">{t("What’s new")}</h2>
          <UpdateRows updates={product.updates} />
        </section>
      )}
    </CompanyPageMain>
  );
}

export default function ProductPage({ params }: Props) {
  return (
    <Suspense>
      <Product params={params} />
    </Suspense>
  );
}
