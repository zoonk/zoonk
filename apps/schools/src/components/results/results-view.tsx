"use client";

import { usePickedPath } from "@/lib/use-picked-path";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { TermSelect } from "../marks/term-select";
import { NoResults } from "./no-results";
import { ResultsGrid } from "./results-grid";
import { getResultsPath, getSquarePath } from "./results-path";
import { useComparedText, useShareWords } from "./use-change-text";

/** What the numbers under it are, and what the gray ones beside them were. */
function ResultsKey({ before, measure }: { before: string | null; measure: Results["measure"] }) {
  const t = useExtracted();

  const words = {
    answers: before
      ? t({
          description:
            "Over a school's results by grade and subject, each a share with an older one in gray beside it. {term} is an earlier term, such as “2nd quarter”.",
          message: "Right answers. In gray, {term}.",
          values: { term: before },
        })
      : t({
          description:
            "[accuracy-rate] What a school's results are counted by: the questions its students got right.",
          message: "Right answers",
        }),
    marks: before
      ? t({
          description:
            "Over a school's average grades by grade and subject, each with an older one in gray beside it. {term} is an earlier term, such as “2nd quarter”.",
          message: "Average grade. In gray, {term}.",
          values: { term: before },
        })
      : t({
          description: "Over a school's average grades by grade and subject.",
          message: "Average grade",
        }),
  };

  return <h2 className="text-base font-semibold">{words[measure]}</h2>;
}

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
  const toText = useComparedText();
  const toWords = useShareWords();

  const { cells, grades, languages, measure, measures, subjects, termKey, terms } = results;

  const { isOpening, pick, picked } = usePickedPath({ termKey }, (next) =>
    getResultsPath({ measure, termKey: next.termKey }),
  );

  const hasTabs = measures.length > 1;
  const hasTerms = terms.length > 1;

  const say = (name: Results["terms"][number]["name"]) =>
    readName({ language: locale, languages, name });

  const shown = cells.map((cell) => ({
    ...cell,
    said: toText(cell, results.scales[cell.gradeKey] ?? null),
  }));

  const last = terms[terms.findIndex(({ key }) => key === termKey) - 1];
  const before = last && shown.some(({ said }) => said.was) ? say(last.name) : null;

  const names = {
    answers: t({
      description:
        "[accuracy-rate] What a school's results are counted by: the questions its students got right.",
      message: "Right answers",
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
      {shown.some(({ said }) => said.now) && <ResultsKey before={before} measure={measure} />}
      {cells.length > 0 ? (
        <ResultsGrid
          cells={shown.map(({ gradeKey, said, subjectKey, ...cell }) => ({
            gradeKey,
            href: getSquarePath({ gradeKey, measure, schoolId, subjectKey, termKey }),
            isWriting: cell.isWriting,
            label: toWords(cell.isWriting ? null : said),
            share: cell.share,
            subjectKey,
            value: said.now,
            was: said.was,
          }))}
          grades={grades}
          languages={languages}
          say={say}
          subjects={subjects}
        />
      ) : (
        <NoResults />
      )}
    </div>
  );
}
