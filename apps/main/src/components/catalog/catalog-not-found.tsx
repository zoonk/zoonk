import { CatalogPageBar } from "@/components/catalog/catalog-page-bar";
import { PageNotFound } from "@/components/learn/page-not-found";
import { CatalogNotFoundSearch } from "@/components/public/not-found-search";
import { getExtracted } from "next-intl/server";

export async function CatalogNotFound() {
  const t = await getExtracted();

  return (
    <>
      <CatalogPageBar back={{ href: "/courses", label: t("Explore courses") }} />
      <PageNotFound search={<CatalogNotFoundSearch />} />
    </>
  );
}
