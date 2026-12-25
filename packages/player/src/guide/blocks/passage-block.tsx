import { cn } from "@zoonk/ui/lib/utils";
import { type BlockOf, HIGHLIGHT_CLASS, type Tappable, shownState } from "./guide-block";

type Passage = BlockOf<"passage">;
type Mark = Passage["marks"][number];

const MARK_CLASS = {
  dim: "opacity-50",
  done: "bg-viz-accent-soft text-viz-accent-text",
  now: HIGHLIGHT_CLASS,
  plain: "transition-colors",
  wrong: "bg-destructive/15 line-through decoration-destructive-text",
} as const;

function MarkedPart({ children, mark, taps }: { children: string; mark: Mark; taps: Tappable }) {
  const state = shownState(mark.id, mark.state, taps);

  return taps.canTap(mark.id) ? (
    // A button is one box that can't break across lines, so the text would move once it's pressed.
    <span
      className={cn(
        "focus-visible:ring-ring/50 decoration-foreground/60 inline cursor-pointer rounded-sm [box-decoration-break:clone] py-1 text-start underline decoration-2 underline-offset-4 outline-none focus-visible:ring-[3px]",
        MARK_CLASS[state],
      )}
      onClick={() => taps.onTap(mark.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          taps.onTap(mark.id);
        }
      }}
      role="button"
      tabIndex={0}
    >
      {children}
    </span>
  ) : (
    <mark
      className={cn(
        "rounded-sm bg-transparent [box-decoration-break:clone] py-1 text-inherit",
        MARK_CLASS[state],
      )}
      data-state={state}
    >
      {children}
    </mark>
  );
}

/** Up to this many characters a text is the whole drawing, such as an equation, and is drawn large. */
const SHORT_TEXT = 48;

/** A text to read, with the parts that can be pressed underlined as links are. */
export function PassageBlock({ block, taps }: { block: Passage; taps: Tappable }) {
  const { author, marks, text, title } = block;
  const parts = marks.toSorted((first, second) => first.start - second.start);
  const by = [title, author].filter((item) => item !== null).join(" · ");
  const isMarking = taps.isLive || taps.found.length > 0;

  const textClass = cn(
    text.length <= SHORT_TEXT ? "text-2xl leading-snug font-semibold" : "text-lg leading-relaxed",
    isMarking && "leading-9",
  );

  return (
    <blockquote
      className="border-viz-accent w-full border-s-3 ps-3.5"
      data-slot="guide-passage"
      dir="auto"
    >
      {by && <p className="text-muted-foreground mb-1 text-sm font-medium">{by}</p>}
      <p className={cn("whitespace-pre-wrap", textClass)}>
        {parts.map((mark, index) => (
          <span key={mark.id}>
            {text.slice(parts[index - 1]?.end ?? 0, mark.start)}
            <MarkedPart mark={mark} taps={taps}>
              {text.slice(mark.start, mark.end)}
            </MarkedPart>
          </span>
        ))}
        {text.slice(parts.at(-1)?.end ?? 0)}
      </p>
    </blockquote>
  );
}
