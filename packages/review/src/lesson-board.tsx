import {
  type ReviewItem,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { ChangeItem } from "./change-item";
import { type ReviewWords } from "./review-words";
import { ScreenChange } from "./screen-change";
import { withoutMarks } from "./without-marks";
import "./lesson-board.css";

type Screen = Extract<ReviewItem, { kind: "screen" }>;

function isNew({ items }: ReviewedChange): boolean {
  return items.some((item) => item.kind === "presence" && item.change === "created");
}

export function listBoardScreens(change: ReviewedChange): Screen[] {
  return isNew(change)
    ? change.items.flatMap((item) => (item.kind === "screen" && item.isPage ? [item] : []))
    : [];
}

export function needsBoard({ changes }: { changes: readonly ReviewedChange[] }): boolean {
  return changes.some((change) => listBoardScreens(change).length > 0);
}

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
      <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:flex sm:flex-wrap sm:gap-x-10">
        {facts.map((item, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- a change's items never reorder
          <ChangeItem item={item} key={index} words={words} />
        ))}
      </div>
      <SidewaysScroll label={title}>
        <ol className="lesson-board">
          {screens.map((screen, index) => (
            <li
              className="rounded-xl border p-3 text-sm leading-6"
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
