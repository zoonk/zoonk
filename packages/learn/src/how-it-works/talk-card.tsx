import { cn } from "@zoonk/ui/lib/utils";

const TURNS = [
  { bars: [5, 9, 14, 8, 12, 6, 10, 15, 9, 5, 8, 4], who: "them" },
  { bars: [4, 10, 16, 11, 7, 13, 17, 9, 12, 6], who: "learner" },
  { bars: [6, 12, 8, 15, 10, 5, 9], who: "them" },
] as const;

/** A conversation by its voices, which needs no words in any language. */
export function TalkCard() {
  return (
    <div className="flex flex-col gap-3 p-4">
      {TURNS.map(({ bars, who }) => (
        <span
          className={cn(
            "flex h-13 w-fit items-center gap-1 rounded-2xl px-4",
            who === "learner"
              ? "bg-foreground text-background self-end rounded-br-sm"
              : "bg-muted text-muted-foreground rounded-bl-sm",
          )}
          key={bars.length}
        >
          {bars.map((height, index) => (
            <span
              className="rounded-full bg-current"
              // oxlint-disable-next-line react/no-array-index-key -- A voice's bars are positions.
              key={index}
              style={{ height: `${height / 12}em`, width: "0.2em" }}
            />
          ))}
        </span>
      ))}
    </div>
  );
}
