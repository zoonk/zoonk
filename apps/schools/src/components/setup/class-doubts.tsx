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
import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GradePick } from "../classes/grade-pick";
import { PickChips } from "../classes/pick-chips";
import { useLocalName } from "./use-local-name";

type Shared = {
  grades: SeenImport["grades"];
  /** They came to learn a language, so the grades too young for one say so. */
  isForLanguage?: boolean;
  languages: readonly string[];
  onAnswer: (id: string, answers: Partial<ListAnswers>) => void;
};

const SEVERAL = "several";

/** One grade for most classes, or several for one that has them together. */
function useGrades({
  grades,
  languages,
  saved = [],
}: Pick<Shared, "grades" | "languages"> & { saved?: string[] }) {
  const toName = useLocalName(languages);
  const [picked, setPicked] = useState(saved);
  const [isSeveral, setIsSeveral] = useState(saved.length > 1);

  return {
    isSeveral,
    options: grades.map(({ key, mayLearn, name }) => ({ key, mayLearn, name: toName(name) })),
    pick: (value: string) => {
      setIsSeveral(value === SEVERAL);
      setPicked(value === SEVERAL ? [] : [value]);
    },
    picked,
    setPicked,
  };
}

function GradeSelect({
  grades,
  isForLanguage = false,
  ...props
}: Omit<React.ComponentProps<typeof GradePick>, "children" | "grades"> &
  Pick<Shared, "isForLanguage"> & {
    grades: readonly { key: string; mayLearn: boolean; name: string }[];
  }) {
  const t = useExtracted();
  const young = isForLanguage ? grades.filter(({ mayLearn }) => !mayLearn) : [];

  return (
    <GradePick {...props} grades={grades.filter((grade) => !young.includes(grade))}>
      <NativeSelectOption value={SEVERAL}>
        {t({
          description:
            "Last choice of a list of school grades, for a class that has several together.",
          message: "More than one",
        })}
      </NativeSelectOption>
      {young.length > 0 && (
        <optgroup
          label={t({
            description:
              "Over the youngest grades in a list, when a language teacher says which grade a class is. They can be picked, and the class then comes without a language.",
            message: "Under 11: no language lessons",
          })}
        >
          {young.map(({ key, name }) => (
            <NativeSelectOption key={key} value={key}>
              {name}
            </NativeSelectOption>
          ))}
        </optgroup>
      )}
    </GradePick>
  );
}

/** The grade of one class of a list, and the grades of one that has several. */
export function ClassGrade({
  classKey: key,
  grades,
  isForLanguage,
  languages,
  name,
  onAnswer,
  saved,
}: Shared & { classKey: string; name: string; saved?: string[] }) {
  const t = useExtracted();

  const { isSeveral, options, pick, picked, setPicked } = useGrades({ grades, languages, saved });

  const [first = ""] = picked;
  const answer = (keys: string[]) => onAnswer(key, { classes: { [key]: keys } });

  return (
    <>
      <GradeSelect
        grades={options}
        isForLanguage={isForLanguage}
        label={t("The grade of {name}", { name })}
        onPick={(value) => {
          pick(value);

          if (value !== SEVERAL) {
            answer([value]);
          }
        }}
        value={isSeveral ? SEVERAL : first}
      />
      {isSeveral && (
        <div className="col-span-2 flex w-full flex-col gap-3 pb-4">
          <PickChips
            isTitled
            label={t("Grades in {name}", { name })}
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
    </>
  );
}

function ClassRow({
  doubt: { key, name, students },
  ...shared
}: Shared & { doubt: SeenImport["doubts"]["classes"][number] }) {
  const t = useExtracted();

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
      <ClassGrade {...shared} classKey={key} name={name} />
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
      <PageSectionTitle>{t("Which grade is this class?")}</PageSectionTitle>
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
          grades={options}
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
