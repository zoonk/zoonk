import { type ProfileDate } from "@zoonk/core/people/public/contract";
import { useExtracted } from "next-intl";

type Dates = { ended: ProfileDate | null; isCurrent: boolean; started: ProfileDate | null };

/** "2018 – 2022", "2022 – now", or null when nobody said when. */
export function useRoleYears() {
  const t = useExtracted();

  function getYears({ ended, isCurrent, started }: Dates): string | null {
    if (isCurrent) {
      return started
        ? t({
            description:
              "The years of a job someone still has, in a column 12 characters wide. {year} is when it started.",
            message: "{year} – now",
            values: { year: String(started.year) },
          })
        : null;
    }

    const years = [started?.year, ended?.year].filter((year) => year !== undefined);
    return years.length > 0 ? [...new Set(years)].join(" – ") : null;
  }

  return getYears;
}
