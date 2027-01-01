import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { LOOSE_CARD, TextLine } from "./drawing-parts";

export const ANSWERS = [58, 44, 66] as const;
export const RIGHT = 1;
const MISSED = 0;

/** The questions behind this one, each a little further in and down. */
const BEHIND = [
  { bottom: 0, className: "opacity-40", inset: "2em" },
  { bottom: "0.8em", className: "opacity-70", inset: "1em" },
] as const;

export function MissedQuestion() {
  return (
    <div className="relative pb-6" style={{ width: "17.5em" }}>
      {BEHIND.map(({ bottom, className, inset }) => (
        <span
          className={cn(LOOSE_CARD, "absolute h-20 rounded-2xl", className)}
          key={inset}
          style={{ bottom, insetInline: inset }}
        />
      ))}
      <div className={cn(LOOSE_CARD, "relative rounded-2xl p-4")}>
        <div className="flex flex-col gap-2">
          <TextLine className="bg-foreground/60" width={94} />
          <TextLine className="bg-foreground/60" width={62} />
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {ANSWERS.map((width, index) => (
            <span
              className={cn(
                "flex h-10 items-center justify-between rounded-lg px-3.5 ring-inset",
                index === MISSED
                  ? "bg-destructive/10 ring-destructive ring-2"
                  : "ring-border ring-1",
              )}
              key={width}
            >
              <TextLine
                className={index === MISSED ? "bg-destructive opacity-60" : undefined}
                width={width}
              />
              {index === MISSED && (
                <XIcon className="text-destructive-text size-5" strokeWidth={2.75} />
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
