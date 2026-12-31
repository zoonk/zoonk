import { type EnergyDay, MAX_ENERGY, MIN_ENERGY } from "@zoonk/core/progress/energy";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatMetricPercent } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import { StatsCalendar, type StatsCalendarDay } from "../_components/stats-calendar";
import { ENERGY_LEGEND_CLASSES, getEnergyShadeClass } from "./_utils/energy-shade";

const TITLE_ID = "energy-history-title";

export async function EnergyCalendar({ days }: { days: EnergyDay[] }) {
  const [t, format, locale] = await Promise.all([getExtracted(), getFormatter(), getAppLocale()]);
  const formatDay = getProgressDayFormatter({ locale, newest: days.at(-1)?.date });

  const shaded = days.map((day): StatsCalendarDay => ({
    date: day.date,
    detail: [
      formatDay(day.date),
      day.energy === null
        ? t({
            description:
              "A calendar day's value, shown in a small tooltip under the day's date, for a day without an Energy value.",
            message: "No Energy recorded",
          })
        : t({
            description:
              "A calendar day's value, shown in a small tooltip under the day's date: the buddy's Energy that day, such as “72% Energy”.",
            message: "{percentage} Energy",
            values: { percentage: formatMetricPercent({ format, value: day.energy }) },
          }),
    ],
    hasValue: day.energy !== null,
    shadeClass: getEnergyShadeClass(day.energy),
  }));

  return (
    <StatsCalendar
      days={shaded}
      gridLabel={t("Energy by day")}
      legend={{
        high: formatMetricPercent({ format, value: MAX_ENERGY }),
        low: formatMetricPercent({ format, value: MIN_ENERGY }),
        shadeClasses: ENERGY_LEGEND_CLASSES,
        title: t("Energy"),
      }}
      titleId={TITLE_ID}
    />
  );
}
