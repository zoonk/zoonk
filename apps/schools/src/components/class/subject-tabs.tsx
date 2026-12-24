import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** The subjects somebody teaches in a class, on a page that shows one at a time. */
export async function SubjectTabs({
  current,
  languages,
  subjects,
  toPath,
}: Pick<SeenClass, "languages" | "subjects"> & {
  current: string | undefined;
  toPath: (subjectId: string) => React.ComponentProps<typeof PageTab>["href"];
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <PageTabs label={t("Subjects")}>
      {subjects.map(({ id, name }) => (
        <PageTab current={id === current} href={toPath(id)} key={id}>
          {readName({ language, languages, name })}
        </PageTab>
      ))}
    </PageTabs>
  );
}
