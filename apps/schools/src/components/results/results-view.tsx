"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { ResultsGrid } from "./results-grid";
import { getResultsPath } from "./results-path";

/** The whole school in one picture, and what it's looked at by. */
export function ResultsView({ results, schoolId }: { results: Results; schoolId: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { languages, measure, measures, termKey, terms } = results;

  const say = (name: Results["terms"][number]["name"]) =>
    readName({ language: locale, languages, name });

  const names = {
    answers: t({
      description: "What a school's results are counted by: the questions its students got right.",
      message: "Questions right",
    }),
    marks: t({
      description: "What a school's results are counted by: the grades teachers gave.",
      message: "Grades",
    }),
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <PageTabs label={t("What it’s counted by")}>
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
        {terms.length > 1 && (
          <PageTabs label={t("Term")}>
            {terms.map(({ key, name }) => (
              <PageTab
                current={key === termKey}
                href={getResultsPath({ measure, termKey: key })}
                key={key}
              >
                {say(name)}
              </PageTab>
            ))}
          </PageTabs>
        )}
      </div>
      {measures.length > 0 ? (
        <ResultsGrid results={results} say={say} schoolId={schoolId} />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to show this term yet")}</p>
      )}
    </div>
  );
}
