import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";
import { QuietPick } from "../look/quiet-pick";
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
    <QuietPick
      label={t({
        description: "[button] Moves a planned class. {when} is its day and time now.",
        message: "{className}, {when}. Another time",
        values: { className, when },
      })}
      onPick={onPick}
    >
      {`${className}, ${when}`}
    </QuietPick>
  ) : (
    [planner, className, when].filter(Boolean).join(", ")
  );
}
