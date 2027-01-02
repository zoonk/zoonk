"use client";

import { getGivePath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { SubjectPicture } from "../look/picture";
import { SubjectRow } from "../look/subject-row";
import { useGiveTo } from "./give-draft";

/** Which subject something is given in, for whoever has a class for several. */
export function GiveSubjects({
  classId,
  current,
  languages,
  subjects,
}: {
  classId: string;
  current: string;
  languages: readonly string[];
  subjects: SeenClass["subjects"];
}) {
  const to = useGiveTo([]);
  const t = useExtracted();
  const language = useAppLocale();

  return (
    subjects.length > 1 && (
      <SubjectRow
        current={current}
        label={t("Subjects")}
        subjects={subjects.map(({ id, key, name }) => ({
          href: getGivePath({ ...to, classId, subjectId: id }),
          id,
          name: readName({ language, languages: [...languages], name }),
          picture: <SubjectPicture languages={languages} subjectKey={key} />,
        }))}
      />
    )
  );
}
