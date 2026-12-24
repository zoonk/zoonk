import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** Where a week nobody learned anything still shows its place. */
const LEAST_PERCENT = 5;
const PERCENT = 100;

/** How many people learned something, week by week, this one last and filled. A bar is as wide on a laptop as on a phone. */
export function LearnedWeeks({ weeks }: { weeks: readonly number[] }) {
  const t = useExtracted();
  const most = Math.max(1, ...weeks);
  const people = weeks.at(-1) ?? 0;

  return (
    <section className="flex flex-wrap items-end gap-x-10 gap-y-5">
      <h2 className="flex flex-col gap-1">
        <BigQuantity className="text-2xl">
          {t("{count, plural, one {# person} other {# people}}", { count: people })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under a count of people at a company, as in 71 people.",
            message: "learned something this week",
          })}
        </span>
      </h2>
      <ol className="flex h-20 items-end gap-1.5">
        {weeks
          .map((count, index) => ({ count, weeksAgo: weeks.length - 1 - index }))
          .map(({ count, weeksAgo }) => (
            <li
              className={cn(
                "w-6 rounded-sm forced-color-adjust-none",
                weeksAgo === 0 ? "bg-success" : "bg-input",
              )}
              key={weeksAgo}
              style={{ height: `${Math.max(LEAST_PERCENT, (count / most) * PERCENT)}%` }}
            >
              <span className="sr-only">
                {t("{count, plural, one {# person} other {# people}}", { count })}
              </span>
            </li>
          ))}
      </ol>
    </section>
  );
}
