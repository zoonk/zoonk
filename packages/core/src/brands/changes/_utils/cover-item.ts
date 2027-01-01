import { getIconLine } from "../../lessons/cover-icon";
import { type ReviewItem } from "./review-item";

const toCover = (name: string) => ({ icon: getIconLine(name), name });

export function coverItem({ after, before }: { after: string; before: string | null }): ReviewItem {
  return { after: toCover(after), before: before === null ? null : toCover(before), kind: "cover" };
}
