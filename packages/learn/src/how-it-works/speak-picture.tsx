import { cn } from "@zoonk/ui/lib/utils";
import { PaperDesk } from "./paper-desk";
import { DaysPaper } from "./papers";

/** How long the drawn learner has opened their language app without a conversation. */
export const DAYS_IN_A_ROW = 300;

const TURNS = [
  { bars: [5, 9, 14, 8, 12, 6, 10, 15, 9, 5, 8, 4], who: "them" },
  { bars: [4, 10, 16, 11, 7, 13, 17, 9, 12, 6], who: "learner" },
  { bars: [6, 12, 8, 15, 10, 5, 9], who: "them" },
] as const;

/** A conversation by its voices, which needs no words in any language. */
export function TalkCard() {
  return (
    <div className="flex flex-col gap-[0.7em] p-[1.1em]">
      {TURNS.map(({ bars, who }) => (
        <span
          className={cn(
            "flex h-[3.2em] w-fit items-center gap-[0.2em] rounded-[1.1em] px-[1.1em]",
            who === "learner"
              ? "bg-foreground text-background self-end rounded-ee-[0.3em]"
              : "bg-muted text-muted-foreground rounded-es-[0.3em]",
          )}
          key={bars.length}
        >
          {bars.map((height, index) => (
            <span
              className="w-[0.2em] rounded-full bg-current"
              // oxlint-disable-next-line react/no-array-index-key -- A voice's bars are positions.
              key={index}
              style={{ height: `${height / 12}em` }}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

/** Days counted on a wall, and a conversation. */
export function SpeakPicture({ turned }: { turned: boolean }) {
  return (
    <PaperDesk card={turned && <TalkCard />}>
      <DaysPaper count={DAYS_IN_A_ROW} />
    </PaperDesk>
  );
}
