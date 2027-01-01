import { cn } from "@zoonk/ui/lib/utils";
import { LOOSE_CARD, TextLine } from "./drawing-parts";

const TABS = [
  "bg-viz-accent",
  "bg-viz-secondary",
  "bg-destructive",
  "bg-success",
  "bg-viz-series-5",
  "bg-viz-secondary",
  "bg-viz-accent",
  "bg-success",
  "bg-destructive",
  "bg-viz-accent",
] as const;

const TAB_CORNERS = "0.5em 0.5em 0 0";

export function BrowserTabs() {
  return (
    <div className={cn(LOOSE_CARD, "overflow-hidden rounded-2xl")} style={{ width: "19em" }}>
      <div className="bg-foreground/15 flex items-end gap-0.5 px-3 pt-2.5">
        {TABS.map((mark, index) => (
          <span
            className={cn(
              "flex h-8 min-w-0 items-center justify-center",
              index === 0 && "bg-card gap-1.5 px-2.5",
            )}
            key={`${mark}-${String(index)}`}
            style={{ borderRadius: TAB_CORNERS, flex: index === 0 ? 2.2 : 1 }}
          >
            <span className={cn("size-3 shrink-0 rounded-xs", mark)} />
            {index === 0 && <TextLine className="flex-1" width={100} />}
          </span>
        ))}
      </div>
      <div className="p-4">
        <span className="bg-muted flex h-8 items-center rounded-full px-3.5">
          <TextLine className="h-1.5" width={46} />
        </span>
        <div className="mt-4 flex gap-4">
          <span className="flex flex-1 flex-col gap-2.5">
            <TextLine className="bg-foreground/60 h-3" width={82} />
            <TextLine width={100} />
            <TextLine width={94} />
            <TextLine width={98} />
            <TextLine width={60} />
          </span>
          <span className="bg-success/15 size-24 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
