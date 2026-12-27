"use client";

import { usePickedPath } from "@/lib/use-picked-path";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { TermSelect } from "../marks/term-select";
import { ResultsGrid } from "./results-grid";
import { getResultsPath, getSquarePath } from "./results-path";
import { getChange, useChangeText, useShareWords } from "./use-change-text";

/** The whole school in one picture, and what it's looked at by. */
export function ResultsView({
  marks,
  results,
  schoolId,
  termLabel,
}: {
  /** What this place calls them, such as "Grades". */
  marks: string;
  results: Results;
  schoolId: string;
  termLabel: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toChange = useChangeText();
  const toWords = useShareWords();

  const { cells, grades, languages, measure, measures, subjects, termKey, terms } = results;

  const { isOpening, pick, picked } = usePickedPath({ termKey }, (next) =>
    getResultsPath({ measure, termKey: next.termKey }),
  );

  const hasTabs = measures.length > 1;
  const hasTerms = terms.length > 1;

  const say = (name: Results["terms"][number]["name"]) =>
    readName({ language: locale, languages, name });

  const names = {
    answers: t({
      description: "What a school's results are counted by: the questions its students got right.",
      message: "Questions right",
    }),
    marks,
  };

  return (
    <div className="flex flex-col gap-6">
      {(hasTabs || hasTerms) && (
        <div className="flex min-w-0 items-center justify-between gap-4">
          {hasTabs && (
            <div className="min-w-0 flex-1">
              <PageTabs label={t("Counted by")}>
                {measures.map((one) => (
                  <PageTab
                    current={one === measure}
                    href={getResultsPath({ measure: one, termKey })}
                    key={one}
                  >
                    {names[one]}
                  </PageTab>
                ))}
              </PageTabs>
            </div>
          )}
          {hasTerms && (
            <TermSelect
              isOpening={isOpening}
              label={termLabel}
              onPick={pick}
              termKey={picked.termKey}
              terms={terms.map(({ key, name }) => ({ key, name: say(name) }))}
            />
          )}
        </div>
      )}
      {cells.length > 0 ? (
        <ResultsGrid
          cells={cells.map(({ gradeKey, subjectKey, ...cell }) => ({
            change: toChange(getChange(cell)),
            gradeKey,
            href: getSquarePath({ gradeKey, measure, schoolId, subjectKey, termKey }),
            isWriting: cell.isWriting,
            label: toWords(cell.isWriting ? null : cell),
            share: cell.share,
            subjectKey,
          }))}
          grades={grades}
          say={say}
          subjects={subjects}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to show yet")}</p>
      )}
    </div>
  );
}
