import { CatalogNotFound } from "@/components/catalog/catalog-not-found";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";

export { getCatalogNotFoundMetadata as generateMetadata } from "@/components/catalog/catalog-not-found";

/** A brand has no page of its own, so its address alone is not found, inside the catalog's frame. */
export default function BrandPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/b/[brandSlug]/page.tsx" />
      <NotFoundPage>
        <CatalogNotFound />
      </NotFoundPage>
    </>
  );
}
