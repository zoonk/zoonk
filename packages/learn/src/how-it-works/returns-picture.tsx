import { cn } from "@zoonk/ui/lib/utils";
import { CalendarClockIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PaperDesk, Scribble, TextLine } from "./paper-desk";

const ANSWERS = [58, 44, 66] as const;
const MISSED = 0;
const RIGHT = 1;

function MissedPaper() {
  return (
    <div className="w-[16em] max-w-full">
      <div className="flex flex-col gap-[0.65em]">
        <Scribble width={96} />
        <Scribble width={68} />
      </div>
      <div className="mt-[1.4em] flex flex-col gap-[0.95em]">
        {ANSWERS.map((width, index) => (
          <div className="relative flex items-center gap-[0.7em]" key={width}>
            <span className="size-[1.05em] shrink-0 rounded-full border-[0.13em] border-current" />
            <Scribble width={width} />
            {index === MISSED && (
              <svg
                className="absolute start-[-0.45em] size-[2em] text-(--school-pen)"
                viewBox="0 0 24 24"
              >
                <path
                  d="M4 4.5l16 15M19.5 4L4.5 20"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="3"
                />
              </svg>
            )}
            {index === RIGHT && (
              <span className="absolute start-[-0.5em] h-[1.9em] w-[72%] rounded-[50%] border-[0.16em] border-(--school-pen)" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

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
