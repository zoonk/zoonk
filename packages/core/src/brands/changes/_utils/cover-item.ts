import { type ReviewItem } from "./review-item";
import { type ReviewNames } from "./review-names";

export function coverItem({
  after,
  before,
  names: { covers },
}: {
  after: string;
  before: string | null;
  names: Pick<ReviewNames, "covers">;
}): ReviewItem {
  const toCover = (name: string) => ({ drawing: covers.get(name) ?? null, name });
  return { after: toCover(after), before: before === null ? null : toCover(before), kind: "cover" };
}
