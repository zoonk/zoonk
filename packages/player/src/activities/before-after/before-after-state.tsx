"use client";

import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { type FactChange, barShares, describeChange } from "./fact-change";

type Fields = ActivityContentFor<"beforeAfter">["fields"];
type State = Fields["before"];
type Fact = State["facts"][number];

const PERCENT = 100;

function useChangeLabel() {
  const t = useExtracted();
  const format = useFormatNumber();

  return (change: FactChange) => {
    if (change.kind === "same") {
      return t("No change");
    }

    if (change.kind === "percent") {
      return format(change.percent, { signed: true, unit: "%" });
    }

    return change.kind === "less"
      ? t("{times} times less", { times: format(change.times) })
      : t("{times} times more", { times: format(change.times) });
  };
}

function FactRow({
  change,
  fact,
  isAfter,
  isHidden,
  other,
  showsChange,
}: {
  change: FactChange | null;
  fact: Fact;
  isAfter: boolean;
  isHidden: boolean;
  other: Fact | undefined;
  showsChange: boolean;
}) {
  const format = useFormatNumber();
  const changeLabel = useChangeLabel();
  const otherValue = other?.value ?? 0;
  const shares = isAfter ? barShares(otherValue, fact.value) : barShares(fact.value, otherValue);
  const share = isAfter && !isHidden ? shares.after : shares.before;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn("text-sm", isAfter ? "text-foreground" : "text-muted-foreground")}>
          {fact.label}
        </span>
        <span className={cn("text-base font-semibold tabular-nums", isAfter && "text-viz-accent")}>
          {format(fact.value, { unit: fact.unit })}
        </span>
      </div>

      <div
        aria-hidden="true"
        className={cn(
          "h-1.5 overflow-hidden rounded-full forced-color-adjust-none",
          isAfter ? "bg-background" : "bg-muted",
        )}
      >
        <div
          className={cn(
            "h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out",
            isAfter ? "bg-viz-accent" : "bg-muted-foreground",
          )}
          style={{ width: `${share * PERCENT}%` }}
        />
      </div>

      {change && (
        <span
          className={cn(
            "w-fit rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
            !showsChange && "invisible",
            isAfter ? "bg-viz-accent/10 text-viz-accent" : "bg-background text-foreground",
          )}
        >
          {changeLabel(change)}
        </span>
      )}
    </div>
  );
}

/**
 * `isHidden` keeps the state's room while it waits to be shown, and `showsChange` keeps each
 * fact's change in its place until a check says it.
 */
export function BeforeAfterState({
  isAfter,
  isHidden = false,
  other,
  ratios,
  ref,
  showsChange = false,
  state,
}: {
  isAfter: boolean;
  isHidden?: boolean;
  other: State;
  ratios: Record<string, number | null> | null;
  ref?: React.Ref<HTMLElement>;
  showsChange?: boolean;
  state: State;
}) {
  return (
    <section
      aria-label={state.label}
      ref={ref}
      tabIndex={-1}
      className={cn(
        "flex flex-col gap-3 p-4 outline-none",
        isAfter
          ? "bg-viz-accent-soft motion-safe:duration-base rounded-xl motion-safe:transition-opacity"
          : ACTIVITY_BOX_CLASS,
        isHidden && "invisible opacity-0",
      )}
    >
      <p
        className={cn(
          "text-sm font-semibold",
          isAfter ? "text-viz-accent" : "text-muted-foreground",
        )}
      >
        {state.label}
      </p>

      {state.facts.map((fact) => {
        const ratio = ratios?.[fact.id] ?? null;

        return (
          <FactRow
            change={ratio === null ? null : describeChange(ratio)}
            fact={fact}
            isAfter={isAfter}
            isHidden={isHidden}
            key={fact.id}
            other={other.facts.find((item) => item.id === fact.id)}
            showsChange={showsChange}
          />
        );
      })}

      <p className="text-sm leading-snug">
        <LessonRichText text={state.description} />
      </p>
    </section>
  );
}
