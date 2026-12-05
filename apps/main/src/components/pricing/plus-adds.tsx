import { ProductWindow } from "@/components/public/product-window";
import { Stop, StopBody, StopHeader, StopTitle } from "@/components/public/stop";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

const PLUS_ADDS_TITLE_ID = "plus-adds";

/** The picture's example: a plan at 15 minutes a day has about four short lessons each weekday. */
const EXAMPLE_MINUTES = 15;
const EXAMPLE_LESSONS_A_DAY = 4;

const WEEKS_IN_PICTURE = 4;
const WEEKDAYS_IN_WEEK = 5;

const WEEKS = Array.from({ length: WEEKS_IN_PICTURE }, (_, week) => week);
const WEEKDAYS = Array.from({ length: WEEKDAYS_IN_WEEK }, (_, day) => day);

/** Each row spans the month's grid, so every label shares the widest one's column. */
const MONTH_ROW_CLASS = "col-span-2 grid grid-cols-subgrid items-center";

const WEEKS_CLASS = "grid grid-cols-4 gap-2";

/** One mark is one weekday of study. */
function MonthRow({ daysCovered, name }: { daysCovered: number; name: string }) {
  return (
    <div className={MONTH_ROW_CLASS}>
      <p className="text-sm font-semibold">{name}</p>

      <div aria-hidden="true" className={WEEKS_CLASS}>
        {WEEKS.map((week) => (
          <MeterParts className="h-2.5" key={week}>
            {WEEKDAYS.map((day) => (
              <MeterPart
                className={cn(week * WEEKDAYS.length + day < daysCovered && "bg-success")}
                key={day}
              />
            ))}
          </MeterParts>
        ))}
      </div>
    </div>
  );
}

async function WeekLabels() {
  const t = await getExtracted();

  return (
    <div aria-hidden="true" className={cn(MONTH_ROW_CLASS, "text-muted-foreground -mb-2 text-xs")}>
      <span className="whitespace-nowrap">
        {t({
          description: "Beside the numbers 1 to 4, one per week, in a picture of a month of study.",
          message: "Weeks",
        })}
      </span>
      <div className={WEEKS_CLASS}>
        {WEEKS.map((week) => (
          <span className="tabular-nums" key={week}>
            {week + 1}
          </span>
        ))}
      </div>
    </div>
  );
}

export async function PlusAdds() {
  const t = await getExtracted();
  const minutesText = await getMinutesFormatter();
  const lessons = getFreePlanLimits().lessonsPer30Days ?? 0;
  const freeDays = Math.ceil(lessons / EXAMPLE_LESSONS_A_DAY);

  return (
    <Stop aria-labelledby={PLUS_ADDS_TITLE_ID} band>
      <StopHeader>
        <Eyebrow>
          {t({
            description: "Small label over a section that shows what a subscription adds.",
            message: "What Plus adds",
          })}
        </Eyebrow>

        <StopTitle id={PLUS_ADDS_TITLE_ID}>
          {t(
            "At {minutes, number} minutes a day, {lessons, plural, one {# lesson lasts} other {# lessons last}} {days, plural, =5 {about a week} =10 {about two weeks} one {a day} other {about # days of study}}.",
            { days: freeDays, lessons, minutes: EXAMPLE_MINUTES },
          )}
        </StopTitle>
      </StopHeader>

      <StopBody>
        <ProductWindow className="flex flex-col gap-5 p-6 sm:p-7">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-semibold">{t("A month of study")}</p>
            <p className="text-muted-foreground text-compact">
              {t({
                description:
                  "Under a picture of a month of study: the example it draws. {time} is a duration such as “15 min”.",
                message:
                  "Example · {time} a day, about {count, plural, one {# short lesson} other {# short lessons}}",
                values: { count: EXAMPLE_LESSONS_A_DAY, time: minutesText(EXAMPLE_MINUTES) },
              })}
            </p>
          </div>

          <div className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-5">
            <WeekLabels />
            <MonthRow daysCovered={freeDays} name={t("Free")} />
            <MonthRow daysCovered={WEEKS.length * WEEKDAYS.length} name={t("Plus")} />
          </div>
        </ProductWindow>
      </StopBody>
    </Stop>
  );
}
