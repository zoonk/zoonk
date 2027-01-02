import { cn } from "@zoonk/ui/lib/utils";
import { TimerIcon } from "lucide-react";
import { TextLine } from "./drawing-parts";
import { ANSWERS } from "./missed-question";

const TIME_LEFT = "1:42:08";
const PICKED = 1;
/** The questions behind them, as a share of the exam. */
const ANSWERED = 34;

/** A mock exam in progress: its clock, how far in it is and a question with an answer picked, unmarked. */
export function MockCard() {
  return (
    <div className="flex flex-col gap-4 p-5">
      <span className="flex items-center gap-4">
        <span className="bg-foreground/15 h-1.5 flex-1 overflow-hidden rounded-full">
          <span
            className="bg-foreground block h-full rounded-full"
            style={{ width: `${ANSWERED}%` }}
          />
        </span>
        <span className="flex items-center gap-1.5 font-semibold tabular-nums">
          <TimerIcon className="size-5" />
          {TIME_LEFT}
        </span>
      </span>
      <span className="flex flex-col gap-2">
        <TextLine className="bg-foreground/60" width={96} />
        <TextLine className="bg-foreground/60" width={70} />
      </span>
      <span className="flex flex-col gap-2">
        {ANSWERS.map((width, index) => (
          <span
            className={cn(
              "flex h-10 items-center rounded-lg px-3.5 ring-inset",
              index === PICKED ? "bg-muted ring-foreground ring-2" : "ring-border ring-1",
            )}
            key={width}
          >
            <TextLine className={index === PICKED ? "bg-foreground/60" : undefined} width={width} />
          </span>
        ))}
      </span>
    </div>
  );
}
