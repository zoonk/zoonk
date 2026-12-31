import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { ProductRows } from "@zoonk/learner-web/company/product-rows";
import { CompanyPageMain, CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/products", site, title: t("Products") });
}

async function Products() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  const { products } = await readSitePage(site);

  if (products.length === 0) {
    notFound();
  }

  return (
    <CompanyPageMain>
      <CompanyPageTitle>{t("Products")}</CompanyPageTitle>
      <ProductRows home="" products={products} />
    </CompanyPageMain>
  );
}

export default function ProductsPage() {
  return (
    <Suspense>
      <Products />
    </Suspense>
  );
}
