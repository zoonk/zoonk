import { type EnergyDay, MAX_ENERGY, MIN_ENERGY } from "@zoonk/core/progress/energy";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatMetricPercent } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import { StatsCalendar, type StatsCalendarDay } from "../_components/stats-calendar";

const TITLE_ID = "energy-history-title";

const TENTH = MAX_ENERGY / 10;

/**
 * One for every tenth, so a few weeks of study show as a slope, then the solid one for a full day
 * alone. They start at Activity's lightest: any paler and a learner's first week fades into the page.
 */
const SHADES = ["25%", "31%", "37%", "43%", "49%", "55%", "61%", "67%", "73%", "79%", "100%"];
/** Of every quarter, from the empty square at 0%. */
const LEGEND_SHADES = [null, "37%", "55%", "67%", "100%"];

/** None without Energy or at 0%, where the square is as empty as the battery. */
function getShade(energy: number | null) {
  return energy ? (SHADES[Math.floor(energy / TENTH)] ?? null) : null;
}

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
    shade: getShade(day.energy),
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
