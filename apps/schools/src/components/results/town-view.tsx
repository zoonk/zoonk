"use client";

import { getTownSchoolPath } from "@/lib/town-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type TownResults } from "@zoonk/core/schools/results/see-town";
import { EVERY_DAY } from "@zoonk/core/schools/results/town-source";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { NoResults } from "./no-results";
import { ResultsGrid } from "./results-grid";
import { getTownPath, getTownSquarePath } from "./results-path";
import { useResultText, useShareWords } from "./use-change-text";

/** All of a town's schools in one picture, or one of them by itself, by each test it gave or by every day. */
export function TownView({
  insideId = null,
  results: { cells, grades, languages, rounds, schools, source, students, subjects },
  schoolId,
}: {
  /** One of its schools, whose own page this is on. */
  insideId?: string | null;
  results: TownResults;
  schoolId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toText = useResultText();
  const toWords = useShareWords();

  const getPath = (by: string) =>
    insideId ? getTownSchoolPath(insideId, by) : getTownPath({ source: by });

  const shown = cells.map((cell) => ({ ...cell, value: toText(cell) }));

  return (
    <div className="flex flex-col gap-6">
      {rounds.length > 0 && (
        <PageTabs label={t("Counted by")}>
          {rounds.map(({ id, title }) => (
            <PageTab current={id === source} href={getPath(id)} key={id}>
              {title}
            </PageTab>
          ))}
          <PageTab current={source === EVERY_DAY} href={getPath(EVERY_DAY)}>
            {t({
              description:
                "What a town's students answer in ordinary lessons, beside the tests it gave.",
              message: "Every day",
            })}
          </PageTab>
        </PageTabs>
      )}
      {students !== null && (
        <h2 className="text-base font-semibold">
          {insideId
            ? t({
                description:
                  "Over a school's results by grade and subject: what the numbers are, and of how many students.",
                message: "Right answers, {count, plural, one {# student} other {# students}}",
                values: { count: students },
              })
            : t({
                description:
                  "Over a town's results by grade and subject: what the numbers are, and of how many students in how many schools.",
                message:
                  "Right answers, {count, plural, one {# student} other {# students}} in {schools, plural, one {# school} other {# schools}}",
                values: { count: students, schools },
              })}
        </h2>
      )}
      {cells.length > 0 ? (
        <ResultsGrid
          cells={shown.map(({ gradeKey, isWriting, share, subjectKey, value }) => ({
            gradeKey,
            href: getTownSquarePath({ gradeKey, insideId, schoolId, source, subjectKey }),
            isWriting,
            label: isWriting ? toWords(null) : toWords({ now: value, was: "" }),
            share,
            subjectKey,
            value,
          }))}
          grades={grades}
          languages={languages}
          say={(name) => readName({ language: locale, languages, name })}
          subjects={subjects}
        />
      ) : (
        <NoResults />
      )}
    </div>
  );
}
