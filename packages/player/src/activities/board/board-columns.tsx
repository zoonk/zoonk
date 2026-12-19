import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "@zoonk/ui/components/progress";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { widestWord } from "../../_utils/widest-word";
import { ACTIVITY_LINE_CLASS, ACTIVITY_PRESS_CLASS } from "../_components/activity-canvas";

export type Card = {
  label: string;
  progress?: number;
  state?: string;
  correct?: boolean;
  pick?: () => void;
  selected?: boolean;
};

function CardFace({ card }: { card: Card }) {
  const locale = useAppLocale();
  const t = useExtracted();
  const { label, progress, state, correct } = card;
  const Icon = correct ? CheckIcon : XIcon;

  const placed = correct !== undefined || (card.pick && !state);

  const style = cn(
    "bg-muted flex min-h-10 w-full flex-col items-start justify-center gap-1 rounded-xl px-2 py-1.5 text-sm wrap-anywhere",
    placed && "min-h-11 border border-transparent",
  );

  const face = (
    <>
      <span className="flex max-w-full items-center gap-1">
        {label}
        {placed && correct === undefined && <span className="size-4 shrink-0" />}
        {correct !== undefined && (
          <>
            <Icon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0",
                correct ? "text-success-text" : "text-destructive-text",
              )}
            />
            <span className="sr-only">{correct ? t("Correct answer") : t("Incorrect")}</span>
          </>
        )}
      </span>
      {state && <span className="text-muted-foreground">{state}</span>}
      {progress !== undefined && progress > 0 && progress < 1 && (
        <ProgressRoot
          className="w-full"
          locale={locale}
          value={progress}
          max={1}
          aria-label={label}
        >
          <ProgressTrack className="bg-muted-foreground/20 h-1">
            <ProgressIndicator className="bg-foreground/70" />
          </ProgressTrack>
        </ProgressRoot>
      )}
    </>
  );

  return card.pick ? (
    <button
      type="button"
      aria-pressed={card.selected}
      onClick={card.pick}
      className={cn(
        style,
        ACTIVITY_PRESS_CLASS,
        "hover:border-foreground/40 cursor-pointer border border-transparent",
        card.selected && ACTIVITY_LINE_CLASS.active,
      )}
    >
      {face}
    </button>
  ) : (
    <div className={style}>{face}</div>
  );
}

export function Cards({ cards }: { cards: Card[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {cards.map((card) => (
        <li key={card.label}>
          <CardFace card={card} />
        </li>
      ))}
    </ul>
  );
}

type Group = { label: string; items: Card[]; place?: () => void };

type Fit = {
  columns: number;
  gap: number;
  labels: readonly string[];
  headings: readonly string[];
  marked?: boolean;
  padded?: boolean;
};

const CARD_INSET_REM = 1;
const MARK_REM = 1.25;
const COUNT_GAP_REM = 0.25;
const BORDERS_PX = 2;
const REGULAR = 400;
const MEDIUM = 500;

function fitsSideBySide(
  board: HTMLElement,
  { columns, gap, labels, headings, marked, padded }: Fit,
) {
  const style = getComputedStyle(board);
  const unit = Number(getComputedStyle(document.documentElement).fontSize.replace("px", ""));

  const font = (weight: number) =>
    `${style.fontStyle} ${weight} ${style.fontSize} ${style.fontFamily}`;

  const column = (board.clientWidth - gap * unit * (columns - 1)) / columns;
  const counts = [...board.querySelectorAll<HTMLElement>("[data-board-count]")];
  const count = Math.max(0, ...counts.map((element) => element.offsetWidth));

  const headingInset =
    (padded ? CARD_INSET_REM * unit : 0) + (counts.length > 0 ? COUNT_GAP_REM * unit + count : 0);

  const cardInset = (CARD_INSET_REM + (marked ? MARK_REM : 0)) * unit;
  const cardRoom = column - cardInset - BORDERS_PX;
  const headingRoom = column - headingInset - BORDERS_PX;

  return (
    Math.ceil(widestWord(labels, font(REGULAR))) <= cardRoom &&
    Math.ceil(widestWord(headings, font(MEDIUM))) <= headingRoom
  );
}

/** Columns sit side by side only while every word on the board fits one, at the learner's text size. */
export function useBoardFit({ columns, gap, labels, headings, marked, padded }: Fit) {
  const ref = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  const cardText = labels.join("\n");
  const headingText = headings.join("\n");

  useLayoutEffect(() => {
    const board = ref.current;

    if (!board) {
      return;
    }

    const fit = {
      columns,
      gap,
      headings: headingText.split("\n"),
      labels: cardText.split("\n"),
      marked,
      padded,
    };

    const measure = () => setStacked(!fitsSideBySide(board, fit));
    measure();
    void document.fonts.ready.then(measure);

    const observer = new ResizeObserver(measure);
    observer.observe(board);

    return () => observer.disconnect();
  }, [cardText, columns, gap, headingText, marked, padded]);

  return { ref, stacked };
}

function BoardColumn({
  group,
  height,
  stacked,
}: {
  group: Group;
  height?: string;
  stacked: boolean;
}) {
  const format = useFormatter();
  const { label, items, place } = group;

  const heading = (
    <>
      {label}
      <span className="text-foreground font-mono" data-board-count="">
        {format.number(items.length)}
      </span>
    </>
  );

  const style = "flex w-full items-center justify-between gap-1 text-sm wrap-anywhere";

  return (
    <div className={stacked ? "flex flex-col gap-2" : "row-span-2 grid grid-rows-subgrid"}>
      <dt className="text-muted-foreground flex items-end border-b pb-2">
        {place ? (
          <button
            type="button"
            onClick={place}
            className={cn(
              style,
              ACTIVITY_PRESS_CLASS,
              "border-viz-accent bg-viz-accent-soft text-foreground cursor-pointer rounded-xl border border-dashed px-2 font-medium",
            )}
          >
            {heading}
          </button>
        ) : (
          <div className={cn(style, !height && "min-h-11 px-2")}>{heading}</div>
        )}
      </dt>
      <dd style={stacked ? undefined : { minHeight: height }}>
        <Cards cards={items} />
      </dd>
    </div>
  );
}

export function Columns({
  groups,
  height,
  labels,
  marked,
}: {
  groups: Group[];
  height?: string;
  labels: readonly string[];
  marked?: boolean;
}) {
  const { ref, stacked } = useBoardFit({
    columns: groups.length,
    gap: 0.5,
    headings: groups.map((group) => group.label),
    labels,
    marked,
    padded: !height,
  });

  return (
    <div className="text-sm" ref={ref}>
      <dl
        className={stacked ? "flex flex-col gap-4" : "grid grid-cols-3 grid-rows-[auto_1fr] gap-2"}
      >
        {groups.map((group) => (
          <BoardColumn group={group} height={height} key={group.label} stacked={stacked} />
        ))}
      </dl>
    </div>
  );
}
