import { PackageIcon, StoreIcon } from "lucide-react";
import { type PaletteRow } from "./command-palette-items";
import { type CatalogSearchResults } from "./search-courses-action";

export type BrandPaletteItem = PaletteRow & { brandSlug: string; kind: "brand" };

export type ProductPaletteItem = PaletteRow & {
  brandSlug: string;
  kind: "product";
  productSlug: string;
};

function createBrandPaletteItem({
  id,
  name,
  slug,
}: CatalogSearchResults["brands"][number]): BrandPaletteItem {
  return {
    brandSlug: slug,
    icon: StoreIcon,
    id: `brand-${id}`,
    kind: "brand",
    label: name,
    searchValue: name,
  };
}

/** Many products share a name, so each says whose it is. */
function createProductPaletteItem({
  brandName,
  brandSlug,
  id,
  name,
  slug,
}: CatalogSearchResults["products"][number]): ProductPaletteItem {
  return {
    brandSlug,
    icon: PackageIcon,
    id: `product-${id}`,
    kind: "product",
    label: name,
    meta: brandName,
    productSlug: slug,
    searchValue: `${name} ${brandName}`,
  };
}

/** The companies a search finds, then what they make. */
export function createBrandPaletteItems({
  brands,
  products,
}: Pick<CatalogSearchResults, "brands" | "products">) {
  return [
    ...brands.map((brand) => createBrandPaletteItem(brand)),
    ...products.map((product) => createProductPaletteItem(product)),
  ];
}
