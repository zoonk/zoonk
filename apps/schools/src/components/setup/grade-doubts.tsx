"use client";

import { nameGradeRange } from "@/lib/name-grades";
import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GradeRows, type PickedGrades } from "../classes/grade-rows";
import { useLocalName } from "./use-local-name";

type Shared = {
  grades: SeenImport["grades"];
  languages: readonly string[];
  onAnswer: (id: string, answers: Partial<ListAnswers>) => void;
};

type GradeDoubt = SeenImport["doubts"]["grades"][number];
type Pair = NonNullable<SeenImport["doubts"]["pair"]>;

function useGradeNames({ grades, languages }: Pick<Shared, "grades" | "languages">) {
  const toName = useLocalName(languages);

  return (keys: readonly string[]) =>
    grades
      .filter(({ key }) => keys.includes(key))
      .map(({ key, name }) => ({ key, name: toName(name) }));
}

/** "6/7" with nothing beside it: only the school knows how it names its classes, and it's asked once. */
export function PairDoubt({
  doubt: { gradeKeys, name },
  onAnswer,
  ...shared
}: Shared & { doubt: Pair }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toNames = useGradeNames(shared);
  const names = toNames(gradeKeys).map((grade) => grade.name);
  const [first = ""] = names;
  const own = name.split(/[-–/]/u).at(-1)?.trim() ?? "";

  const together =
    names.length > 2
      ? nameGradeRange(first, names.at(-1) ?? first)
      : new Intl.ListFormat(locale).format(names);

  return (
    <PageSection>
      <PageSectionTitle>{t("What is {name}?", { name })}</PageSectionTitle>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onAnswer("pair", { pairs: "grades" })} variant="outline">
          {together}
        </Button>
        <Button onClick={() => onAnswer("pair", { pairs: "section" })} variant="outline">
          {t("{grade}, class {number}", { grade: first, number: own })}
        </Button>
      </div>
    </PageSection>
  );
}

/** "Red" beside grades 1 to 5 can be five classes, and it's asked once for every name like it. */
export function SharedNameDoubt({ name, onAnswer }: Pick<Shared, "onAnswer"> & { name: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t("Is {name} one class, or one in each grade?", { name })}
      </PageSectionTitle>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onAnswer("name", { names: "together" })} variant="outline">
          {t("One class")}
        </Button>
        <Button onClick={() => onAnswer("name", { names: "byGrade" })} variant="outline">
          {t("One in each grade")}
        </Button>
      </div>
    </PageSection>
  );
}

/** "Email" beside older students may be theirs or their parents', and it's asked once for the whole list. */
export function EmailDoubt({ email, onAnswer }: Pick<Shared, "onAnswer"> & { email: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle className="wrap-anywhere">
        {t("Whose emails are these, like {email}?", { email })}
      </PageSectionTitle>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onAnswer("emails", { emails: "students" })} variant="outline">
          {t("The students’ own")}
        </Button>
        <Button onClick={() => onAnswer("emails", { emails: "family" })} variant="outline">
          {t("Their families’")}
        </Button>
      </div>
    </PageSection>
  );
}

function ClassGrades({ doubt, onAnswer, ...shared }: Shared & { doubt: GradeDoubt }) {
  const t = useExtracted();
  const toNames = useGradeNames(shared);
  const [picked, setPicked] = useState<PickedGrades>({});
  const { gradeKeys, key, name } = doubt;
  const students = doubt.students.map((one) => ({ id: one.row, name: one.name }));
  const isReady = students.every(({ id }) => picked[id]);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        const rows = students.flatMap(({ id }) => {
          const gradeKey = picked[id];
          return gradeKey ? [[id, { gradeKey }] as const] : [];
        });

        onAnswer(`grades ${key}`, { rows: Object.fromEntries(rows) });
      }}
    >
      <h3 className="text-sm font-medium">{name}</h3>
      <GradeRows
        grades={toNames(gradeKeys)}
        onChange={setPicked}
        picked={picked}
        students={students}
      />
      <Button className="self-start" disabled={!isReady} type="submit">
        {t("Continue")}
      </Button>
    </form>
  );
}

/** Marks, courses and rules start from a child's grade, so nobody gets the first of a class's by themselves. */
export function GradeDoubts({ doubts, ...shared }: Shared & { doubts: GradeDoubt[] }) {
  const t = useExtracted();

  return (
    doubts.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Which grade is each in?")}</PageSectionTitle>
        <div className="flex flex-col gap-8">
          {doubts.map((doubt) => (
            <ClassGrades doubt={doubt} key={doubt.key} {...shared} />
          ))}
        </div>
      </PageSection>
    )
  );
}
