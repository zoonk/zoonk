import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewItem } from "./review-item";
import { type ReviewNames } from "./review-names";

/** Each product a website brings, with its line in every language of the page. */
export function foundLines({
  findings,
  products,
}: Extract<StoredChange, { op: "leaveFindings" | "takeFindings" }>): string[] {
  return products.flatMap(({ key }) => {
    const found = findings.products.find((product) => product.key === key);
    return found ? Object.values(found.lines).map((line) => `${found.name}: ${line}`) : [];
  });
}

/** What leaves the page with a website. */
export function archivedProducts(
  change: Extract<StoredChange, { op: "archive" }>,
  names: ReviewNames,
): ReviewItem[] {
  const ids = change.model === "BrandDocument" ? change.state.productIds : [];

  return ids.length > 0
    ? [
        {
          after: [],
          before: ids.map((id) => names.titles.get(id) ?? ""),
          kind: "list",
          of: "products",
        },
      ]
    : [];
}
