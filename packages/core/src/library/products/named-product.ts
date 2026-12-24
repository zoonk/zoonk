import { type Filter, or } from "@zoonk/db";

/** A product is named by its own name's key or one of its aliases. */
export function whereProductNamed(nameKey: string): Filter<"Product"> {
  return (product, { fns }) =>
    or(
      product.normalizedName.eq(nameKey),
      fns.raw`${nameKey}::text = ANY(${product.aliases})`.returns("pg/bool@1"),
    );
}
