import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { AddProduct } from "@/components/dashboard/products/add-product";
import { NoProducts } from "@/components/dashboard/products/no-products";
import { ProductRows } from "@/components/dashboard/products/product-rows";
import { RemovedProducts } from "@/components/dashboard/products/removed-products";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { listTeamProducts } from "@zoonk/core/brands/products/team-products";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Products() {
  const { language, names, pageId, products } = readyOrMissing(await listTeamProducts());

  return (
    <>
      {products.length === 0 ? (
        <NoProducts language={language} names={names} />
      ) : (
        <ProductRows language={language} pageId={pageId} saved={products} />
      )}
      <RemovedProducts names={names} />
    </>
  );
}

/** An empty list has its own way to add the first one. */
async function AddAction() {
  const { language, names, products } = readyOrMissing(await listTeamProducts());
  return products.length > 0 && <AddProduct language={language} names={names} />;
}

export default async function ProductsPage() {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <AddAction />
        </Suspense>
      }
      measure="column"
      title={t("Products")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Products />
      </Suspense>
    </DashboardRootPage>
  );
}
