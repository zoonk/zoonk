"use client";

import { nameGradeRange } from "@/lib/name-grades";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { GradeRows, type PickedGrades } from "../classes/grade-rows";
import { type Asking, ListChoices, ListQuestion } from "./list-question";
import { useLocalName } from "./use-local-name";

type Doubts = SeenImport["doubts"];

function useGradeNames({ grades, languages }: Pick<Asking, "grades" | "languages">) {
  const toName = useLocalName(languages);

  return (keys: readonly string[]) =>
    grades
      .filter(({ key }) => keys.includes(key))
      .map(({ key, name }) => ({ key, name: toName(name) }));
}

/** "6/7" with nothing beside it: only the school knows how it names its classes, and it's asked once. */
export function PairDoubt({
  asking,
  doubt: { gradeKeys, name },
}: {
  asking: Asking;
  doubt: NonNullable<Doubts["pair"]>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const names = useGradeNames(asking)(gradeKeys).map((grade) => grade.name);
  const [first = ""] = names;
  const own = name.split(/[-–/]/u).at(-1)?.trim() ?? "";

  const together =
    names.length > 2
      ? nameGradeRange(first, names.at(-1) ?? first)
      : new Intl.ListFormat(locale).format(names);

  return (
    <ListQuestion asking={asking} title={t("What is {name}?", { name })}>
      <ListChoices
        asking={asking}
        choices={[
          { answers: { pairs: "grades" }, label: together },
          {
            answers: { pairs: "section" },
            label: t("{grade}, class {number}", { grade: first, number: own }),
          },
        ]}
      />
    </ListQuestion>
  );
}

/** "Red" beside grades 1 to 5 can be five classes, and it's asked once for every name like it. */
export function SharedNameDoubt({ asking, name }: { asking: Asking; name: string }) {
  const t = useExtracted();

  return (
    <ListQuestion asking={asking} title={t("Is {name} one class, or one in each grade?", { name })}>
      <ListChoices
        asking={asking}
        choices={[
          { answers: { names: "together" }, label: t("One class") },
          { answers: { names: "byGrade" }, label: t("One in each grade") },
        ]}
      />
    </ListQuestion>
  );
}

/** "Email" beside older students may be theirs or their parents', and it's asked once for the whole list. */
export function EmailDoubt({ asking, email }: { asking: Asking; email: string }) {
  const t = useExtracted();

  return (
    <ListQuestion asking={asking} title={t("Whose emails are these, like {email}?", { email })}>
      <ListChoices
        asking={asking}
        choices={[
          { answers: { emails: "students" }, label: t("The students’ own") },
          { answers: { emails: "family" }, label: t("Their families’") },
        ]}
      />
    </ListQuestion>
  );
}

/** A heading that only says "Language" may be about a class or about a home. */
export function LanguageDoubt({ asking }: { asking: Asking }) {
  const t = useExtracted();

  return (
    <ListQuestion asking={asking} title={t("What does “Language” mean here?")}>
      <ListChoices
        asking={asking}
        choices={[
          { answers: { language: "learning" }, label: t("They’re learning it") },
          { answers: { language: "home" }, label: t("They speak it at home") },
        ]}
      />
    </ListQuestion>
  );
}

/** Marks, courses and rules start from a child's grade, so nobody gets the first of a class's by themselves. */
export function GradeDoubt({
  asking,
  doubt: { gradeKeys, name, students },
}: {
  asking: Asking;
  doubt: Doubts["grades"][number];
}) {
  const t = useExtracted();
  const id = useId();
  const toNames = useGradeNames(asking);
  const [picked, setPicked] = useState<PickedGrades>({});
  const people = students.map((one) => ({ id: one.row, name: one.name }));

  return (
    <ListQuestion
      asking={asking}
      picture={null}
      send={{ form: id, isReady: people.every((one) => picked[one.id]) }}
      title={t({
        description: "Asks for the grade of each student of one class. {name} is the class.",
        message: "Which grade is each one in {name}?",
        values: { name },
      })}
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          const rows = people.flatMap((one) => {
            const gradeKey = picked[one.id];
            return gradeKey ? [[one.id, { gradeKey }] as const] : [];
          });

          asking.onAnswer({ rows: Object.fromEntries(rows) });
        }}
      >
        <GradeRows
          grades={toNames(gradeKeys)}
          onChange={setPicked}
          picked={picked}
          students={people}
        />
      </form>
    </ListQuestion>
  );
}
