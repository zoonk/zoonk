"use client";

import { usePickedPath } from "@/lib/use-picked-path";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { ResultsGrid } from "./results-grid";
import { getResultsPath } from "./results-path";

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
  const { languages, measure, measures, termKey, terms } = results;

  const { isOpening, pick, picked } = usePickedPath({ termKey }, (next) =>
    getResultsPath({ measure, termKey: next.termKey }),
  );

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
      <div className="flex min-w-0 items-center justify-between gap-4">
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
        {terms.length > 1 && (
          <NativeSelect
            aria-busy={isOpening}
            aria-label={termLabel}
            onChange={({ target: { value } }) => pick({ termKey: value })}
            size="sm"
            value={picked.termKey}
          >
            {terms.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {say(name)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>
      {measures.length > 0 ? (
        <ResultsGrid results={results} say={say} schoolId={schoolId} />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to show yet")}</p>
      )}
    </div>
  );
}
