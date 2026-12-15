import { getAppLocale } from "@/i18n/locale";
import { type EnergyDay } from "@zoonk/core/progress/energy";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { formatMetricPercent } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { PROGRESS_CONTENT_SELECTOR } from "../_components/progress-content";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";

const SHOWN_DAYS = 30;
const PERCENT = 100;
const TITLE_ID = "energy-history-title";

/** `--energy-bar` is how tall a day at 100% is; the dashed line over the bars marks it. */
const PLOT_CLASS =
  "relative flex h-(--energy-bar) items-end gap-0.5 [--energy-bar:7rem] sm:[--energy-bar:9rem]";

function EnergyBar({ day, index, today }: { day: EnergyDay; index: number; today: boolean }) {
  return (
    <ChartInspectorPoint
      className="data-active:bg-muted flex h-full min-w-0 flex-1 items-end rounded-xs"
      index={index}
      render={<li />}
    >
      {day.energy === null ? (
        <span aria-hidden="true" className="bg-surface-3 block h-1 w-full rounded-xs" />
      ) : (
        <span
          aria-hidden="true"
          className={cn("block w-full rounded-t-xs", today ? "bg-energy" : "bg-energy/40")}
          style={{ height: `max(2px, ${Math.min(PERCENT, day.energy)}%)` }}
        />
      )}
    </ChartInspectorPoint>
  );
}

/**
 * The past 30 days as bars, today's solid, under a dashed line at 100%; beside the title, how many
 * of them were full.
 */
export async function EnergyChart({ days }: { days: EnergyDay[] }) {
  const [t, format, locale] = await Promise.all([getExtracted(), getFormatter(), getAppLocale()]);
  const shown = days.slice(-SHOWN_DAYS);
  const formatDay = getProgressDayFormatter({ locale, newest: shown.at(-1)?.date });
  const fullDays = shown.filter((day) => day.energy !== null && day.energy >= PERCENT).length;

  const details = shown.map((day): ChartPointDetail => [
    formatDay(day.date),
    day.energy === null
      ? t({
          description:
            "A chart day's value, shown in a small tooltip under the day's date, for a day without an Energy value.",
          message: "No Energy recorded",
        })
      : t({
          description:
            "A chart day's value, shown in a small tooltip under the day's date: the buddy's Energy that day, such as “72% Energy”.",
          message: "{percentage} Energy",
          values: { percentage: formatMetricPercent({ format, value: day.energy }) },
        }),
  ]);

  const first = shown.at(0);

  return (
    <PageSection aria-labelledby={TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={TITLE_ID}>{t("Past 30 days")}</PageSectionTitle>
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs tabular-nums">
          <EnergyBattery className="w-5" share={1} />
          {t({
            description:
              "Beside the title of an Energy chart of the past 30 days, after a small full battery: on how many of those days the buddy's Energy reached 100%, such as “Full on 3 days”, or “Never full” when it didn't in those 30 days.",
            message: "{count, plural, =0 {Never full} one {Full on # day} other {Full on # days}}",
            values: { count: fullDays },
          })}
        </p>
      </PageSectionHeader>

      <ChartInspector defaultIndex={Math.max(0, shown.length - 1)} details={details}>
        <div className="flex flex-col gap-2">
          <span aria-hidden="true" className="border-faint border-t border-dashed" />

          <ChartInspectorPoints aria-label={t("Energy by day")}>
            <ul className={PLOT_CLASS}>
              {shown.map((day, index) => (
                <EnergyBar
                  day={day}
                  index={index}
                  key={day.date.toISOString()}
                  today={index === shown.length - 1}
                />
              ))}
            </ul>
          </ChartInspectorPoints>

          <div
            aria-hidden="true"
            className="text-muted-foreground flex justify-between font-mono text-xs tabular-nums"
          >
            <span>{first ? formatDay(first.date) : ""}</span>
            <span>{t("Today")}</span>
          </div>
        </div>

        <ChartInspectorTooltip within={PROGRESS_CONTENT_SELECTOR} />
      </ChartInspector>
    </PageSection>
  );
}

export function EnergyChartSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <Skeleton className="my-1 h-4 w-28" />
      <Skeleton className="h-36 w-full rounded-lg sm:h-44" />
    </div>
  );
}
