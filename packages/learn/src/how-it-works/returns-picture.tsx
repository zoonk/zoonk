import { cn } from "@zoonk/ui/lib/utils";
import { CalendarClockIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PaperDesk, TextLine } from "./paper-desk";
import { ANSWERS, MissedPaper, RIGHT } from "./papers";

/** A miss seen once and left behind, and the same one back on another day, now right. */
export function ReturnsPicture({
  className,
  turned = true,
}: {
  className?: string;
  turned?: boolean;
}) {
  const t = useExtracted();

  return (
    <PaperDesk
      card={
        turned && (
          <div className="flex flex-col gap-[0.55em] p-[1em]">
            <span className="text-muted-foreground flex items-center gap-[0.5em] pb-[0.15em] leading-[1.4em] font-medium">
              <CalendarClockIcon className="size-[1.15em]" />
              {t({
                description:
                  "On a drawing of a question that comes back: when it returns. No exact number of days.",
                message: "A few days later",
              })}
            </span>
            {ANSWERS.map((width, index) => (
              <span
                className={cn(
                  "flex h-[2.5em] items-center justify-between rounded-[0.6em] px-[0.9em]",
                  index === RIGHT
                    ? "bg-success/10 text-success-text shadow-[inset_0_0_0_0.1em_var(--success)]"
                    : "shadow-[inset_0_0_0_0.0625em_var(--border)]",
                )}
                key={width}
              >
                <TextLine
                  className={index === RIGHT ? "bg-success/60" : undefined}
                  width={width}
                />
                {index === RIGHT && <CheckIcon className="text-success size-[1.2em]" strokeWidth={2.75} />}
              </span>
            ))}
          </div>
        )
      }
      className={className}
    >
      <MissedPaper />
    </PaperDesk>
  );
}
