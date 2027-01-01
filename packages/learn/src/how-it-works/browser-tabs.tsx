import { cn } from "@zoonk/ui/lib/utils";
import { LOOSE_CARD, TextLine } from "./drawing-parts";

/** The sites' own little marks. */
const TABS = [
  "bg-viz-accent",
  "bg-viz-secondary",
  "bg-viz-highlight",
  "bg-success",
  "bg-viz-series-5",
  "bg-viz-highlight",
  "bg-viz-accent",
  "bg-success",
  "bg-viz-secondary",
  "bg-viz-highlight",
] as const;

/** A browser with ten tabs open, about to begin. */
export function BrowserTabs() {
  return (
    <div className={cn(LOOSE_CARD, "w-[19em] overflow-hidden rounded-[1.1em]")}>
      <div className="bg-foreground/8 flex items-end gap-[0.15em] px-[0.7em] pt-[0.6em]">
        {TABS.map((mark, index) => (
          <span
            className={cn(
              "flex h-[2.1em] min-w-0 flex-1 items-center justify-center rounded-t-[0.5em]",
              index === 0 && "bg-card flex-[2.2] justify-start gap-[0.4em] px-[0.6em]",
            )}
            key={`${mark}-${String(index)}`}
          >
            <span className={cn("size-[0.75em] shrink-0 rounded-[0.22em]", mark)} />
            {index === 0 && <TextLine className="flex-1" width={100} />}
          </span>
        ))}
      </div>
      <div className="p-[1em]">
        <span className="bg-muted flex h-[1.9em] items-center rounded-full px-[0.9em]">
          <TextLine className="h-[0.4em]" width={46} />
        </span>
        <div className="mt-[1.1em] flex gap-[1em]">
          <span className="flex flex-1 flex-col gap-[0.65em]">
            <TextLine className="bg-foreground/40 h-[0.75em]" width={82} />
            <TextLine width={100} />
            <TextLine width={94} />
            <TextLine width={98} />
            <TextLine width={60} />
          </span>
          <span className="bg-viz-accent-soft h-[5.6em] w-[5.6em] rounded-[0.7em]" />
        </div>
      </div>
    </div>
  );
}
