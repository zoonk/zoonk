import { showPastDay } from "@/lib/school-clock";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { PageSection } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

/** A bar's foot. No school has half its students away on an ordinary day, so the days can be told apart. */
const FOOT = 0.5;
const PERCENT = 100;

function getHeight({ here, of }: { here: number; of: number }): string {
  const share = of > 0 ? here / of : 0;
  return `${Math.max(0, (share - FOOT) / (1 - FOOT)) * PERCENT}%`;
}

/**
 * How many came today, only in the classes that said, beside the days before. Before any of them says, or on a day
 * with no classes, the last day there was, so whoever leads a school never opens a blank page.
 */
export async function SchoolPicture({ day: { counted, days, today } }: { day: SchoolDay }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const last = days.at(-1);

  if (!last) {
    return null;
  }

  return (
    <PageSection className="gap-5">
      <h2 className="flex flex-col gap-1">
        <BigQuantity className="text-2xl">
          {t({
            description: "How many students are at school today, of how many were expected.",
            message: "{here, number} of {of, number}",
            values: { here: last.here, of: last.of },
          })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">
          {last.day === today
            ? t({
                description: "Under how many students are at school. Not every class has said yet.",
                message:
                  "{count, plural, one {here, in the one class counted so far} other {here, in the # classes counted so far}}",
                values: { count: counted },
              })
            : t({
                description:
                  "Under how many students came to school on the last day of classes. {day} is a day, such as “Friday” or “Thu, Dec 17”.",
                message: "came on {day}",
                values: { day: showPastDay({ day: last.day, locale, today }) },
              })}
        </span>
      </h2>
      {days.length > 1 && (
        <div aria-hidden="true" className="flex h-24 items-end gap-2 sm:h-28 sm:gap-4">
          {days.map(({ day, ...count }) => (
            <span
              className={cn(
                "min-w-0 flex-1 rounded-md forced-color-adjust-none",
                day === last.day ? "bg-success" : "bg-muted",
              )}
              key={day}
              style={{ height: getHeight(count) }}
            />
          ))}
        </div>
      )}
    </PageSection>
  );
}
