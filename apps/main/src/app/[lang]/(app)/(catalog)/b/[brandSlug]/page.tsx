import { CatalogNotFound } from "@/components/catalog/catalog-not-found";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";

export { getNotFoundMetadata as generateMetadata } from "@zoonk/learner-web/components/errors/not-found-page";

/** A brand has no page of its own, so its address alone is not found, inside the catalog's frame. */
export default function BrandPage() {
  return (
    <NotFoundPage>
      <CatalogNotFound />
    </NotFoundPage>
  );
}
