import { CatalogNotFound } from "@/components/catalog/catalog-not-found";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";

export { getCatalogNotFoundMetadata as generateMetadata } from "@/components/catalog/catalog-not-found";

/** No `%5F` in its folder name: Next.js 16.4 then misses the route's fonts and paints the fallback font first. */
export default function CatalogNotFoundPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(catalog)/catalog-not-found/page.tsx" />
      <NotFoundPage>
        <CatalogNotFound />
      </NotFoundPage>
    </>
  );
}
