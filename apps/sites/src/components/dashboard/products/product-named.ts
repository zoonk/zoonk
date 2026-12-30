import { type ProductName } from "@zoonk/core/brands/products/team-products";
import { toNameKey } from "@zoonk/core/library/products/product-keys";

/** The company's other product that answers to this name, if one does. */
export function findProductNamed({
  except,
  name,
  names,
}: {
  except?: string;
  name: string;
  names: readonly ProductName[];
}): ProductName | undefined {
  const key = toNameKey(name);
  return names.find(({ id, keys }) => id !== except && keys.includes(key));
}

/** A name of symbols alone tells no product from another. */
export function isProductName(name: string): boolean {
  return toNameKey(name) !== "";
}
