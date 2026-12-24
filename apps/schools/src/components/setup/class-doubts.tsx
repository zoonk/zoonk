"use client";

import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useLocalName } from "./use-local-name";

type Shared = {
  grades: SeenImport["grades"];
  languages: readonly string[];
  onAnswer: (id: string, answers: Partial<ListAnswers>) => void;
};

function GradeSelect({
  grades,
  label,
  languages,
  onPick,
  value,
}: Pick<Shared, "grades" | "languages"> & {
  label: string;
  onPick: (key: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const toName = useLocalName(languages);

  return (
    <NativeSelect aria-label={label} onChange={(event) => onPick(event.target.value)} value={value}>
      <NativeSelectOption disabled value="">
        {t({ description: "An empty box where a school year is picked.", message: "Grade" })}
      </NativeSelectOption>
      {grades.map(({ key, name }) => (
        <NativeSelectOption key={key} value={key}>
          {toName(name)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** "Sunflowers" says nothing of its grade, and marks, courses and rules all start from it. */
export function ClassDoubts({
  classes,
  grades,
  languages,
  onAnswer,
}: Shared & { classes: SeenImport["doubts"]["classes"] }) {
  const t = useExtracted();

  if (classes.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Which grade are these classes?")}</PageSectionTitle>
      <ListGroup>
        {classes.map(({ key, name, students }) => (
          <ListRow className="items-center" key={key}>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{name}</ListRowTitle>
              {students > 0 && (
                <ListRowDescription>
                  {t("{count, plural, one {# student} other {# students}}", { count: students })}
                </ListRowDescription>
              )}
            </ListRowContent>
            <GradeSelect
              grades={grades}
              label={t("The grade of {name}", { name })}
              languages={languages}
              onPick={(grade) => onAnswer(key, { classes: { [key]: [grade] } })}
              value=""
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Names with no class, such as a teacher's own list: one class for all of them. */
export function NoClassDoubt({
  grades,
  languages,
  onAnswer,
  students,
}: Shared & { students: number }) {
  const t = useExtracted();
  const [name, setName] = useState("");
  const [gradeKey, setGradeKey] = useState("");

  return (
    <PageSection>
      <PageSectionTitle>
        {t(
          "{count, plural, one {Which class is # student in?} other {Which class are # students in?}}",
          { count: students },
        )}
      </PageSectionTitle>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer("rest", { classForRest: { gradeKey, name: name.trim() } });
        }}
      >
        <Input
          aria-label={t("The class’s name")}
          className="min-w-0 flex-1 basis-32"
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          placeholder={t({
            description: "An example of what a class is called, in an empty box.",
            message: "6A",
          })}
          required
          value={name}
        />
        <GradeSelect
          grades={grades}
          label={t("The class’s grade")}
          languages={languages}
          onPick={setGradeKey}
          value={gradeKey}
        />
        <Button disabled={!name.trim() || !gradeKey} type="submit">
          {t("Continue")}
        </Button>
      </form>
    </PageSection>
  );
}
