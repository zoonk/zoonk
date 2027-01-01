import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTimeName } from "./pick-time";
import { type PlanView, isToRead } from "./plan-parts";

/** Whose class it is and when, which moves it where it can still move. */
export function PlanLine({ onPick, view: { seen } }: { onPick: () => void; view: PlanView }) {
  const t = useExtracted();
  const nameTime = useTimeName(seen.class.today);
  const when = nameTime(seen);
  const { className, times } = seen.class;

  if (seen.state === "taught") {
    return (
      <span className="inline-flex items-center gap-2">
        {`${className}, ${when}`}
        <DoneMark />
        <span className="sr-only">{t("Taught")}</span>
      </span>
    );
  }

  if (seen.state === "skipped") {
    return `${className}, ${when}. ${t("No class that day")}`;
  }

  const planner = isToRead(seen) && seen.planner;

  return seen.may.change && !seen.may.read && times.length > 1 ? (
    <Button
      aria-label={t({
        description: "[button] Moves a planned class. {when} is its day and time now.",
        message: "{className}, {when}. Another time",
        values: { className, when },
      })}
      className="text-muted-foreground -ms-2 h-auto min-h-9 max-w-[calc(100%+0.5rem)] shrink-0 gap-1 px-2 text-start text-base font-normal"
      onClick={onPick}
      variant="ghost"
    >
      {`${className}, ${when}`}
      <ChevronsUpDownIcon aria-hidden="true" className="size-4" />
    </Button>
  ) : (
    [planner, className, when].filter(Boolean).join(", ")
  );
}
