"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** How much of what each subject's curriculum asks for the year was taught. */
export function YearProgress({ progress }: Pick<PlanList, "progress">) {
  const t = useExtracted();
  const language = useAppLocale();

  return (
    progress.length > 0 && (
      <PageSection className="gap-4">
        <PageSectionTitle>{t("This year")}</PageSectionTitle>
        <ul className="flex flex-col gap-5">
          {progress.map(({ of, taught, track }) => (
            <li className="flex flex-col gap-2" key={`${track.classSubjectId}:${track.gradeKey}`}>
              <span className="flex items-baseline justify-between gap-4 text-sm">
                <span className="font-medium">
                  {readName({ language, languages: [], name: track.subjectName })}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {t({
                    description:
                      "How much of a year's topics a class was taught, such as “21 of 34 topics taught”.",
                    message: "{taught, number} of {of, number} topics taught",
                    values: { of, taught },
                  })}
                </span>
              </span>
              <Meter>
                <MeterFill className="bg-success" share={taught / of} />
              </Meter>
            </li>
          ))}
        </ul>
      </PageSection>
    )
  );
}
