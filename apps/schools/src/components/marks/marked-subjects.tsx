import { SubjectPicture } from "@/components/look/picture";
import { SubjectRow } from "@/components/look/subject-row";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** The subjects somebody teaches in a class, on a page that shows one at a time. */
export async function MarkedSubjects({
  current,
  languages,
  subjects,
  toPath,
}: Pick<SeenClass, "languages" | "subjects"> & {
  current: string;
  toPath: (subjectId: string) => string;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <SubjectRow
      current={current}
      label={t("Subjects")}
      subjects={subjects.map(({ id, key, name }) => ({
        id,
        href: toPath(id),
        name: readName({ language, languages, name }),
        picture: <SubjectPicture languages={languages} subjectKey={key} />,
      }))}
    />
  );
}
