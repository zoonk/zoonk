import {
  type ReviewItem,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { ChangeItem } from "./change-item";
import { type ReviewWords } from "./review-words";
import { ScreenChange } from "./screen-change";
import { withoutMarks } from "./without-marks";

type Screen = Extract<ReviewItem, { kind: "screen" }>;

function isNew({ items }: ReviewedChange): boolean {
  return items.some((item) => item.kind === "presence" && item.change === "created");
}

/** The screens of a page's lesson that's all new, or none for any other change. */
export function listBoardScreens(change: ReviewedChange): Screen[] {
  return isNew(change)
    ? change.items.flatMap((item) => (item.kind === "screen" && item.isPage ? [item] : []))
    : [];
}

/** Whether some of it is read across the page, not down a column. */
export function needsBoard({ changes }: { changes: readonly ReviewedChange[] }): boolean {
  return changes.some((change) => listBoardScreens(change).length > 0);
}

/**
 * Every screen of a new lesson beside the next, so a set of lessons is read without scrolling
 * through each at full size: a row to swipe on a phone, and as many across as fit on a computer.
 */
export function LessonBoard({
  facts,
  screens,
  title,
  words,
}: {
  facts: ReviewedChange["items"];
  screens: readonly Screen[];
  title: string;
  words: ReviewWords;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
        {facts.map((item, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- a change's items never reorder
          <ChangeItem item={item} key={index} words={words} />
        ))}
      </div>
      <SidewaysScroll label={title}>
        <ol className="flex w-max gap-3 @2xl:grid @2xl:w-auto @2xl:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))]">
          {screens.map((screen, index) => (
            <li
              className="w-60 rounded-xl border p-3 text-sm leading-6 [--review-figure:0.8] [--review-picture:19rem] @2xl:w-auto"
              // oxlint-disable-next-line react/no-array-index-key -- a lesson's screens never reorder
              key={index}
            >
              <ScreenChange isNewLesson item={withoutMarks(screen)} words={words} />
            </li>
          ))}
        </ol>
      </SidewaysScroll>
    </>
  );
}
