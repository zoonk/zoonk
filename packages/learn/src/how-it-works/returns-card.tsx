import { cn } from "@zoonk/ui/lib/utils";
import { CalendarClockIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TextLine } from "./drawing-parts";
import { ANSWERS, RIGHT } from "./missed-question";

export function ReturnsCard() {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2 p-4">
      <span className="text-muted-foreground flex items-center gap-2 pb-0.5 leading-snug font-medium">
        <CalendarClockIcon className="size-5" />
        {t({
          description:
            "On a drawing of a question that comes back: when it returns. No exact number of days.",
          message: "A few days later",
        })}
      </span>
      {ANSWERS.map((width, index) => (
        <span
          className={cn(
            "flex h-10 items-center justify-between rounded-lg px-3.5 ring-inset",
            index === RIGHT ? "bg-success/15 ring-success ring-2" : "ring-border ring-1",
          )}
          key={width}
        >
          <TextLine
            className={index === RIGHT ? "bg-success opacity-60" : undefined}
            width={width}
          />
          {index === RIGHT && <CheckIcon className="text-success size-5" strokeWidth={2.75} />}
        </span>
      ))}
    </div>
  );
}
