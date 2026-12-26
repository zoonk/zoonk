import { getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { getExtracted, getFormatter } from "next-intl/server";

/** How much of what they met in each subject they know now. */
export async function StudentLearning({ personId }: { personId: string }) {
  const [t, format, language, answer] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getAppLocale(),
    getStudentLearning({ personId }),
  ]);

  if (answer.status !== "ready" || answer.data.subjects.length === 0) {
    return null;
  }

  const { languages, subjects } = answer.data;

  return (
    <PageSection className="gap-4">
      <PageSectionTitle>{t("What they know")}</PageSectionTitle>
      <ul className="flex flex-col gap-4">
        {subjects.map(({ key, known, met, name }) => (
          <li
            className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_2.5rem] items-center gap-4 text-sm"
            key={key}
          >
            <span className="wrap-break-word">{readName({ language, languages, name })}</span>
            <Meter>
              <MeterFill className="bg-success" share={known / met} />
            </Meter>
            <span className="text-muted-foreground text-end font-mono text-xs tabular-nums">
              {format.number(known / met, { style: "percent" })}
            </span>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
