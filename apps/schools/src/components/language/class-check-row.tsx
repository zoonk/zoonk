"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { useLocalName } from "@/components/setup/use-local-name";
import { nameGrades } from "@/lib/name-grades";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type LanguageOptions } from "./language-options";
import { type Duolingo, type ReadClass, type readLearned } from "./learned-language";

/** "Grade 9, Spanish", and for a class whose school teaches in what it learns, "Grade 9, English from Spanish". */
export function useClassLine({
  duolingo: { hasLanguages },
  grades,
  languages,
}: {
  duolingo: Duolingo;
  grades: SeenImport["grades"];
  languages: LanguageOptions;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toName = useLocalName([locale]);
  const every = grades.map(({ key, name }) => ({ key, name: toName(name) }));

  const nameLanguage = (wanted?: string | null) =>
    languages.find(({ code }) => code === wanted)?.name ?? "";

  const toLanguage = (one: ReadClass, learned: ReturnType<typeof readLearned>["learned"]) => {
    if (one.isLearning) {
      return nameLanguage(one.language);
    }

    if (!learned) {
      return t({
        description: "Under a class's name, after its grade: it comes without language lessons.",
        message: "no language",
      });
    }

    return learned.reads
      ? t({
          description:
            "Under a class's name, after its grade: the language it learns and the one its lessons are explained in, such as “English from Spanish”.",
          message: "{language} from {reads}",
          values: { language: nameLanguage(learned.to), reads: nameLanguage(learned.reads) },
        })
      : nameLanguage(learned.to);
  };

  return (one: ReadClass, learned: ReturnType<typeof readLearned>["learned"]) =>
    [
      grades.length > 1 && nameGrades({ every, grades: one.gradeKeys, locale }),
      hasLanguages && toLanguage(one, learned),
    ]
      .filter(Boolean)
      .join(", ");
}

function useCountLine() {
  const t = useExtracted();

  return ({ isHere, newStudents, students }: ReadClass) => {
    if (isHere && newStudents === 0) {
      return t({
        description: "Under a class of a list, when the school has it with all of these students.",
        message: "Already here",
      });
    }

    return isHere
      ? t("{count, plural, one {# new student} other {# new students}}", { count: newStudents })
      : t("{count, plural, one {# student} other {# students}}", { count: students });
  };
}

/** One class as we read it. It opens where something of it can be another. */
export function ClassCheckRow({
  line,
  one,
  onOpen,
}: {
  line: string;
  one: ReadClass;
  onOpen?: () => void;
}) {
  const toCount = useCountLine();

  const row = (
    <>
      <ClassCircle isNamed name={one.name} />
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{one.name}</ListRowTitle>
          <ListRowDescription className="empty:hidden">{line}</ListRowDescription>
        </ListRowContent>
        <ListRowTrailing>{toCount(one)}</ListRowTrailing>
      </ListRowBody>
    </>
  );

  return onOpen ? (
    <ListRowButton className="py-1.5" onClick={onOpen}>
      {row}
    </ListRowButton>
  ) : (
    <ListRow className="py-1.5">
      {row}
      <ListRowChevronSpace />
    </ListRow>
  );
}
