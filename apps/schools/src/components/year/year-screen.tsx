import { SettingsSections } from "@/components/settings/settings-page";
import { YearDetails } from "./year-details";
import { YearStep } from "./year-steps";
import { type YearView } from "./year-view";

export function YearScreen({
  canClose,
  hasNext,
  year,
}: {
  canClose: boolean;
  hasNext: boolean;
  year: YearView;
}) {
  const { calendars, cycle, ends, id, isEnding, name, openClasses, splits, starts, state, terms } =
    year;

  const daysOff = new Set(
    calendars.flatMap(({ days }) =>
      days.filter(({ kind }) => kind === "holiday" || kind === "no-class").map(({ date }) => date),
    ),
  );

  const lengths = calendars.flatMap(({ counts, for: reach, minutesADay, name: group }) =>
    minutesADay !== null && counts.some(({ unit }) => unit === "hours" || unit === "minutes")
      ? [{ for: reach, minutes: minutesADay, name: group }]
      : [],
  );

  return (
    <SettingsSections>
      <YearStep
        canClose={canClose}
        canPrepare={!hasNext && isEnding}
        year={{ ends, id, name, openClasses, starts, state }}
      />
      <YearDetails
        canChange={state !== "closed"}
        daysOff={daysOff.size}
        lengths={lengths}
        year={{ cycle, ends, id, splits, starts, terms }}
      />
    </SettingsSections>
  );
}
