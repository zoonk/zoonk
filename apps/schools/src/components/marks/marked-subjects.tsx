"use client";

import { SubjectPicture } from "@/components/look/picture";
import { SubjectRow } from "@/components/look/subject-row";
import { getGradesPath, getReportsPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useSearchParams } from "next/navigation";

/** The subjects somebody teaches in a class, on a page that shows one at a time. */
export function MarkedSubjects({
  classId,
  current,
  languages,
  subjects,
  page,
}: Pick<SeenClass, "languages"> & {
  classId: string;
  subjects: Pick<SeenClass["subjects"][number], "id" | "key" | "name">[];
  current: string;
  page: "grades" | "reports";
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const termKey = useSearchParams().get("term") ?? undefined;
  const toPath = page === "grades" ? getGradesPath : getReportsPath;

  return (
    <SubjectRow
      current={current}
      label={t("Subjects")}
      subjects={subjects.map(({ id, key, name }) => ({
        href: toPath({ classId, subjectId: id, termKey }),
        id,
        name: readName({ language, languages, name }),
        picture: <SubjectPicture languages={languages} subjectKey={key} />,
      }))}
    />
  );
}
