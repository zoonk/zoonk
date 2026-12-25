import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon } from "lucide-react";
import { ProcessStepIcon } from "../../activities/process-order/process-step-icon";
import {
  type BlockOf,
  NUDGE_CLASS,
  TAPPABLE_CLASS,
  type Tappable,
  WRONG_CLASS,
  shownState,
} from "./guide-block";
import { Room } from "./room";

type Row = BlockOf<"rows">["rows"][number];

const ROW_CLASS = {
  dim: "opacity-50",
  done: "",
  now: "ring-viz-accent ring-[1.5px]",
  plain: "",
  wrong: WRONG_CLASS,
} as const;

function RowText({ later, row }: { later: readonly string[]; row: Row }) {
  return (
    <span className="min-w-0 flex-1">
      <Room
        others={later.map((text) => (
          <LessonRichText key={text} text={text} />
        ))}
      >
        {row.text !== null && <LessonRichText text={row.text} />}
      </Room>
      {row.note && (
        <span className="text-muted-foreground block text-sm">
          <LessonRichText text={row.note} />
        </span>
      )}
    </span>
  );
}

function GuideRow({
  children,
  row,
  taps,
}: {
  children: React.ReactNode;
  row: Row;
  taps: Tappable;
}) {
  const canTap = taps.canTap(row.id);

  const className = cn(
    "bg-card ring-border flex min-h-13 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-start text-base leading-snug ring-1 ring-inset",
    ROW_CLASS[shownState(row.id, row.state, taps)],
    taps.found.includes(row.id) && "bg-viz-accent-soft text-viz-accent-text",
    canTap && TAPPABLE_CLASS,
    canTap && taps.isNudged && NUDGE_CLASS,
  );

  return canTap ? (
    <button className={className} onClick={() => taps.onTap(row.id)} type="button">
      {children}
    </button>
  ) : (
    <div className={className} data-state={row.state}>
      {children}
    </div>
  );
}

/** Up to this many characters, a row alone is drawn large. */
const SHORT_TEXT = 48;

/** The one thing a turn is about: a word to match, a problem to solve, a claim to prove. */
function LoneRow({ text }: { text: string }) {
  return (
    <p
      className={cn(
        "w-full text-balance",
        text.length <= SHORT_TEXT ? "text-2xl leading-snug font-semibold" : "text-lg",
      )}
      data-slot="guide-lone-row"
      dir="auto"
    >
      <LessonRichText text={text} />
    </p>
  );
}

/** Things one after another: a sequence being put together, a line of reasoning, lines to choose from. */
export function RowsBlock({
  block,
  later,
  taps,
}: {
  block: BlockOf<"rows">;
  later: readonly BlockOf<"rows">[];
  taps: Tappable;
}) {
  const [first, ...others] = block.rows;

  const isLone = others.length === 0 && later.every(({ rows }) => rows.length <= 1);

  if (block.join === "none" && first?.text && isLone) {
    return <LoneRow text={first.text} />;
  }

  return (
    <ol className="flex w-full flex-col gap-2" data-slot="guide-rows">
      {block.rows.map((row, index) => (
        <li className="flex flex-col items-center gap-2" key={row.id}>
          {block.join === "arrow" && index > 0 && (
            <ArrowDownIcon aria-hidden="true" className="text-muted-foreground size-4" />
          )}
          <GuideRow row={row} taps={taps}>
            {block.join === "number" && (
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                  row.state === "now" ? "bg-viz-accent-soft text-viz-accent-text" : "bg-muted",
                )}
              >
                {index + 1}
              </span>
            )}
            <ProcessStepIcon icon={row.icon ?? undefined} />
            <RowText
              later={later.flatMap(({ rows }) => rows.find(({ id }) => id === row.id)?.text ?? [])}
              row={row}
            />
          </GuideRow>
        </li>
      ))}
    </ol>
  );
}
