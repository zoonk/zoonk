import { type ReviewItem } from "@zoonk/core/brands/changes/get-brand-change-review";

type Told = Extract<ReviewItem, { lines: unknown }>;

/** Where everything is new, marking every word as new only hides them. */
export function withoutMarks<Item extends Told>(item: Item): Item {
  return {
    ...item,
    lines: item.lines.map((line) => ({
      ...line,
      before: line.after,
      correct: line.correct && { after: line.correct.after, before: line.correct.after },
    })),
  };
}
