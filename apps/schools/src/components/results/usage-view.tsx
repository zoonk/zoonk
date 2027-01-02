"use client";

import { getTownSchoolUsePath } from "@/lib/town-paths";
import { usePickedPath } from "@/lib/use-picked-path";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type UsePicture } from "@zoonk/core/schools/results/read-use";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted } from "next-intl";
import { PickSelect } from "../look/pick-select";
import { NoResults } from "./no-results";
import { ResultsBar } from "./results-bar";
import { ResultsGrid } from "./results-grid";
import { getUsePath, getUseSquarePath } from "./results-path";
import { useShareWords } from "./use-change-text";
import { useUsageWords } from "./use-usage-words";

/** How many students did some work in a month, by grade and subject: a school's, a town's or one of its schools'. */
export function UsageView({
  insideId = null,
  isTown = false,
  learningPath,
  schoolId,
  use: { cells, grades, languages, month, months, subjects },
}: {
  /** One of a town's schools, whose own page this is on. */
  insideId?: string | null;
  isTown?: boolean;
  learningPath: `/${string}`;
  schoolId: string;
  use: UsePicture;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toShare = useFormatShare();
  const toWords = useShareWords();
  const { sayEach, sayMonth } = useUsageWords();

  const getPath = (asked?: string) =>
    insideId ? getTownSchoolUsePath(insideId, asked) : getUsePath(asked);

  const { isOpening, pick, picked } = usePickedPath({ month: month ?? "" }, (next) =>
    getPath(next.month),
  );

  return (
    <div className="flex flex-col gap-6">
      <ResultsBar isUse paths={{ learning: learningPath, use: getPath() }}>
        {months.length > 1 && (
          <PickSelect
            isOpening={isOpening}
            label={t({ description: "Over a list of months to pick from.", message: "Month" })}
            onPick={(next) => pick({ month: next })}
            options={months.map((key) => ({ key, name: sayMonth(key) }))}
            value={picked.month}
          />
        )}
      </ResultsBar>
      {month && cells.length > 0 ? (
        <>
          <h2 className="text-base font-semibold">
            {months.length > 1
              ? t({
                  description:
                    "Over a grid of shares by grade and subject: how many students finished or handed in any work in the month picked above it.",
                  message: "Who did some work",
                })
              : t({
                  description:
                    "Over a grid of shares by grade and subject: how many students finished or handed in any work that month. {month} is a month's name.",
                  message: "Who did some work in {month}",
                  values: { month: sayMonth(month) },
                })}
          </h2>
          <ResultsGrid
            cells={cells.map(({ each, gradeKey, share, subjectKey }) => {
              const value = share === null ? "" : toShare(share);
              // Nobody did any, which the ring says.
              const under = share ? sayEach(each) : "";

              return {
                gradeKey,
                href: insideId
                  ? null
                  : getUseSquarePath({ gradeKey, isTown, month, schoolId, subjectKey }),
                label: value
                  ? [value, under].filter(Boolean).join(", ")
                  : toWords({ now: "", was: "" }),
                ring: under,
                share,
                subjectKey,
                value,
              };
            })}
            grades={grades}
            languages={languages}
            say={(name) => readName({ language: locale, languages, name })}
            subjects={subjects}
          />
        </>
      ) : (
        <NoResults />
      )}
    </div>
  );
}
