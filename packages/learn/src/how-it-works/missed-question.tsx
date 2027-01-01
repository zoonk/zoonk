import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { LOOSE_CARD, TextLine } from "./drawing-parts";

export const ANSWERS = [58, 44, 66] as const;
export const RIGHT = 1;
const MISSED = 0;

/** A question answered wrong, on top of the next ones. */
export function MissedQuestion() {
  return (
    <div className="relative w-[17.5em] pb-[1.6em]">
      <span
        className={cn(
          LOOSE_CARD,
          "absolute inset-x-[2em] bottom-0 h-[5em] rounded-[1.1em] opacity-50",
        )}
      />
      <span
        className={cn(
          LOOSE_CARD,
          "absolute inset-x-[1em] bottom-[0.8em] h-[5em] rounded-[1.1em] opacity-75",
        )}
      />
      <div className={cn(LOOSE_CARD, "relative rounded-[1.1em] p-[1.05em]")}>
        <div className="flex flex-col gap-[0.5em]">
          <TextLine className="bg-foreground/55" width={94} />
          <TextLine className="bg-foreground/55" width={62} />
        </div>
        <div className="mt-[0.95em] flex flex-col gap-[0.55em]">
          {ANSWERS.map((width, index) => (
            <span
              className={cn(
                "flex h-[2.4em] items-center justify-between rounded-[0.65em] px-[0.9em]",
                index === MISSED
                  ? "bg-destructive/10 shadow-[inset_0_0_0_0.1em_var(--destructive)]"
                  : "shadow-[inset_0_0_0_0.0625em_var(--border)]",
              )}
              key={width}
            >
              <TextLine
                className={index === MISSED ? "bg-destructive/50" : undefined}
                width={width}
              />
              {index === MISSED && (
                <XIcon className="text-destructive size-[1.2em]" strokeWidth={2.75} />
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
