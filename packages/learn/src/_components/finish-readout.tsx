"use client";

import { type FinishPrecision, type FinishReason } from "@zoonk/core/plans/finish-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { getMonthYearParts } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useAppLocale } from "../_utils/locale";

/** When an undated plan finishes, as core forecasts it for the schedule shown. */
export type FinishForecast = {
  endDate: string | null;
  finishReason?: FinishReason | null;
  precision?: FinishPrecision | null;
};

const READOUT_SIZE = {
  line: { figure: "text-2xl leading-tight", root: "gap-1" },
  stage: {
    figure:
      "flex h-11 items-center justify-center whitespace-nowrap text-(length:--readout-size,2.75rem) lg:h-14",
    root: "items-center gap-1.5",
  },
} as const;

/**
 * A figure over the words that say what it counts. `size="stage"` is a story screen's readout
 * (`StageReadouts`): the figure large in a 44px line, so a number, a row of marks and a time stand
 * level.
 */
export function Readout({
  children,
  className,
  label,
  size = "line",
}: {
  children: React.ReactNode;
  className?: string;
  label: React.ReactNode;
  size?: keyof typeof READOUT_SIZE;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col", READOUT_SIZE[size].root, className)}
      data-slot="readout"
    >
      <span className={cn("text-readout", READOUT_SIZE[size].figure)}>{children}</span>
      <span
        className={cn(
          "text-muted-foreground text-xs leading-snug",
          size === "stage" && "lg:text-sm",
        )}
      >
        {label}
      </span>
    </div>
  );
}

/** The month big, its year small with its own unit ("2026년"), in the locale's order. */
export function MonthYear({ isoDate }: { isoDate: string }) {
  const locale = useAppLocale();

  return getMonthYearParts({ isoDate, locale }).map((part, index) =>
    part.small ? (
      // oxlint-disable-next-line react/no-array-index-key -- the parts are fixed for this date
      <span className="text-muted-foreground text-compact font-medium tracking-normal" key={index}>
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}

function FinishFigure({ endDate, precision }: { endDate: string; precision: FinishPrecision }) {
  const formatDate = useFormatIsoDate();

  return precision === "year" ? formatDate(endDate, "year") : <MonthYear isoDate={endDate} />;
}

/** A language plan ends where its aim is, so it reads as the aim and when it's reached. */
function useAimLabel() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ endDate, precision }: { endDate: string; precision: FinishPrecision }) =>
    t({
      description:
        'Under the level a language plan reaches: when. {month} is a month and year, like "Nov 2027", or a year alone, like "2031", when the finish is far.',
      message: "by {month}",
      values: {
        month:
          precision === "year"
            ? formatDate(endDate, "year")
            : formatDate(endDate, "sentenceMonth", { year: "always" }),
      },
    });
}

/**
 * When an undated plan finishes: its month near, its year far, and "10+ years" past the years a
 * plan lays out, a language aim's too. No "~": the label already says it's an estimate. Nothing while there's no date to
 * show.
 */
export function FinishReadout({
  aim = null,
  className,
  forecast,
}: {
  aim?: string | null;
  className?: string;
  forecast: FinishForecast;
}) {
  const t = useExtracted();
  const aimLabel = useAimLabel();
  const { endDate } = forecast;
  const precision = forecast.precision ?? "month";
  const beyond = !endDate && forecast.finishReason === "beyondHorizon";

  if (!endDate && !beyond) {
    return null;
  }

  if (!endDate) {
    return (
      <Readout
        className={className}
        label={t({
          description: "Under '10+ years': how long finishing the plan takes at the time picked.",
          message: "to finish",
        })}
      >
        <BigQuantity>
          {t({
            description:
              "How long finishing the plan takes at the time picked, when it's more than ten years.",
            message: "10+ years",
          })}
        </BigQuantity>
      </Readout>
    );
  }

  if (aim) {
    return (
      <Readout className={className} label={aimLabel({ endDate, precision })}>
        {aim}
      </Readout>
    );
  }

  return (
    <Readout className={className} label={t("estimated finish")}>
      <FinishFigure endDate={endDate} precision={precision} />
    </Readout>
  );
}

/**
 * Beside the time picked: when that time finishes the plan, said again as the time or the days
 * change. While it's worked out again, the last one stays, dimmed.
 */
export function PickedTimeFinish({
  aim = null,
  forecast,
  updating = false,
}: {
  aim?: string | null;
  forecast: FinishForecast | null;
  updating?: boolean;
}) {
  return (
    <div
      aria-busy={updating || undefined}
      aria-live="polite"
      className={cn(
        "grid min-w-0 transition-opacity *:col-start-1 *:row-start-1",
        updating && "opacity-50",
      )}
    >
      <Readout className="invisible" label={"\u00A0"}>
        {"\u00A0"}
      </Readout>
      {forecast && <FinishReadout aim={aim} className="items-end text-end" forecast={forecast} />}
    </div>
  );
}
