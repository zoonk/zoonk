import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { ProductScreen } from "@/components/dashboard/products/product-screen";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getTeamProduct } from "@zoonk/core/brands/products/team-products";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/products/[productId]">;

async function Product({ params, searchParams }: Props) {
  const [{ productId }, { language }] = await Promise.all([params, searchParams]);

  const { status: _status, ...saved } = readyOrMissing(
    await getTeamProduct({ language: toSearchText(language), productId }),
  );

  return <ProductScreen key={saved.language} saved={saved} />;
}

async function ProductSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/products", label: t("Products") }}
      className="gap-10"
      measure="column"
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function ProductPage(props: Props) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <Product {...props} />
    </Suspense>
  );
}
