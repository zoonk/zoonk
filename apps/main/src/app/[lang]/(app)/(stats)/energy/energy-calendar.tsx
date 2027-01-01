import { type EnergyDay, MAX_ENERGY, MIN_ENERGY } from "@zoonk/core/progress/energy";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatMetricPercent } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import { StatsCalendar, type StatsCalendarDay } from "../_components/stats-calendar";

const TITLE_ID = "energy-history-title";

const TENTH = MAX_ENERGY / 10;

/** One for every tenth, so a few weeks of study show as a slope, then the solid one for a full day alone. */
const SHADES = [
  "10%",
  "17.5%",
  "25%",
  "32.5%",
  "40%",
  "47.5%",
  "55%",
  "62.5%",
  "70%",
  "77.5%",
  "100%",
];

const LEGEND_SHADES = ["10%", "32.5%", "47.5%", "70%", "100%"];

export async function EnergyCalendar({ days }: { days: EnergyDay[] }) {
  const [t, format, locale] = await Promise.all([getExtracted(), getFormatter(), getAppLocale()]);
  const formatDay = getProgressDayFormatter({ locale, newest: days.at(-1)?.date });

  /* Whole, as the headline and Learn read, so a day that says 100% is a solid one. */
  const wholeDays = days.map(({ date, energy }) => ({
    date,
    energy: energy === null ? null : Math.round(energy),
  }));

  const shaded = wholeDays.map((day): StatsCalendarDay => ({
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
    shade: day.energy === null ? null : (SHADES[Math.floor(day.energy / TENTH)] ?? null),
  }));

  return (
    <StatsCalendar
      color="energy"
      days={shaded}
      gridLabel={t("Energy by day")}
      legend={{
        high: formatMetricPercent({ format, value: MAX_ENERGY }),
        low: formatMetricPercent({ format, value: MIN_ENERGY }),
        shades: LEGEND_SHADES,
        title: t("Energy"),
      }}
      titleId={TITLE_ID}
    />
  );
}
