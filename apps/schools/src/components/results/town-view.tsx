"use client";

import { getTownSchoolPath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type TownResults } from "@zoonk/core/schools/results/see-town";
import { EVERY_DAY } from "@zoonk/core/schools/results/town-source";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { ResultsGrid } from "./results-grid";
import { getTownPath, getTownSquarePath } from "./results-path";
import { useShareWords } from "./use-change-text";

/** All of a town's schools in one picture, or one of them by itself, by each test it gave or by every day. */
export function TownView({
  insideId = null,
  results: { cells, grades, languages, rounds, source, subjects },
  schoolId,
}: {
  /** One of its schools, whose own page this is on. */
  insideId?: string | null;
  results: TownResults;
  schoolId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toWords = useShareWords();

  const getPath = (by: string) =>
    insideId ? getTownSchoolPath(insideId, by) : getTownPath({ source: by });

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
      {cells.length > 0 ? (
        <ResultsGrid
          cells={cells.map(({ gradeKey, isWriting, share, subjectKey }) => ({
            gradeKey,
            href: getTownSquarePath({ gradeKey, insideId, schoolId, source, subjectKey }),
            isWriting,
            label: isWriting ? toWords(null) : toWords({ before: null, share }),
            share,
            subjectKey,
          }))}
          grades={grades}
          say={(name) => readName({ language: locale, languages, name })}
          subjects={subjects}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to show yet")}</p>
      )}
    </div>
  );
}
