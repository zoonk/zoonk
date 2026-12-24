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
import { PickChips } from "../classes/pick-chips";
import { useLocalName } from "./use-local-name";

type Shared = {
  grades: SeenImport["grades"];
  languages: readonly string[];
  onAnswer: (id: string, answers: Partial<ListAnswers>) => void;
};

const SEVERAL = "several";

/** One grade for most classes, or several for one that has them together. */
function useGrades({ grades, languages }: Pick<Shared, "grades" | "languages">) {
  const toName = useLocalName(languages);
  const [picked, setPicked] = useState<string[]>([]);
  const [isSeveral, setIsSeveral] = useState(false);

  return {
    isSeveral,
    options: grades.map(({ key, name }) => ({ key, name: toName(name) })),
    pick: (value: string) => {
      setIsSeveral(value === SEVERAL);
      setPicked(value === SEVERAL ? [] : [value]);
    },
    picked,
    setPicked,
  };
}

function GradeSelect({
  label,
  onPick,
  options,
  value,
}: {
  label: string;
  onPick: (key: string) => void;
  options: readonly { key: string; name: string }[];
  value: string;
}) {
  const t = useExtracted();

  return (
    <NativeSelect aria-label={label} onChange={(event) => onPick(event.target.value)} value={value}>
      <NativeSelectOption disabled value="">
        {t({ description: "An empty box where a school year is picked.", message: "Grade" })}
      </NativeSelectOption>
      {options.map(({ key, name }) => (
        <NativeSelectOption key={key} value={key}>
          {name}
        </NativeSelectOption>
      ))}
      <NativeSelectOption value={SEVERAL}>
        {t({
          description:
            "Last choice of a list of school grades, for a class that has several together.",
          message: "More than one",
        })}
      </NativeSelectOption>
    </NativeSelect>
  );
}

function ClassRow({
  doubt: { key, name, students },
  grades,
  languages,
  onAnswer,
}: Shared & { doubt: SeenImport["doubts"]["classes"][number] }) {
  const t = useExtracted();
  const { isSeveral, options, pick, picked, setPicked } = useGrades({ grades, languages });
  const answer = (keys: string[]) => onAnswer(key, { classes: { [key]: keys } });

  return (
    <ListRow className="flex-wrap items-center">
      <ListRowContent className="py-2.5">
        <ListRowTitle>{name}</ListRowTitle>
        {students > 0 && (
          <ListRowDescription>
            {t("{count, plural, one {# student} other {# students}}", { count: students })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <GradeSelect
        label={t("The grade of {name}", { name })}
        onPick={(value) => {
          pick(value);

          if (value !== SEVERAL) {
            answer([value]);
          }
        }}
        options={options}
        value={isSeveral ? SEVERAL : ""}
      />
      {isSeveral && (
        <div className="flex w-full flex-col gap-3 pb-4">
          <PickChips
            isTitled
            label={t("The grades of {name}", { name })}
            onChange={setPicked}
            options={options}
            picked={picked}
          />
          <Button
            className="self-start"
            disabled={picked.length === 0}
            onClick={() => answer(picked)}
          >
            {t("Continue")}
          </Button>
        </div>
      )}
    </ListRow>
  );
}

/** "Sunflowers" says nothing of its grade, and marks, courses and rules all start from it. */
export function ClassDoubts({
  classes,
  ...shared
}: Shared & { classes: SeenImport["doubts"]["classes"] }) {
  const t = useExtracted();

  if (classes.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Which grade are these classes?")}</PageSectionTitle>
      <ListGroup>
        {classes.map((doubt) => (
          <ClassRow doubt={doubt} key={doubt.key} {...shared} />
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
  const { isSeveral, options, pick, picked, setPicked } = useGrades({ grades, languages });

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
          onAnswer("rest", { classForRest: { gradeKeys: picked, name: name.trim() } });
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
          label={t("The class’s grade")}
          onPick={pick}
          options={options}
          value={isSeveral ? SEVERAL : (picked[0] ?? "")}
        />
        {isSeveral && (
          <div className="w-full py-2">
            <PickChips
              isTitled
              label={t("The class’s grade")}
              onChange={setPicked}
              options={options}
              picked={picked}
            />
          </div>
        )}
        <Button disabled={!name.trim() || picked.length === 0} type="submit">
          {t("Continue")}
        </Button>
      </form>
    </PageSection>
  );
}
