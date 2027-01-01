"use client";

import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { GradeSelect, SEVERAL } from "../classes/grade-select";
import { NameStep, TeachesDoors } from "../classes/new-class-steps";
import { PickChips } from "../classes/pick-chips";
import { useClassName } from "../classes/use-class-name";
import { ClassCircle } from "../look/class-circle";
import { type Asking, ListQuestion } from "./list-question";
import { useLocalName } from "./use-local-name";

const NO_GRADES: readonly string[] = [];

/** The grade of one class, or every grade of one that has several together. */
function GradesField({
  asking: { grades, isForLanguage, languages },
  children,
  name,
  onPick,
  picked,
}: {
  asking: Pick<Asking, "grades" | "isForLanguage" | "languages">;
  /** Under the grades of one that has several. */
  children?: React.ReactNode;
  name: string;
  /** `isWhole` when nothing else is left to pick. */
  onPick: (keys: string[], isWhole: boolean) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();
  const toName = useLocalName(languages);
  const [isSeveral, setIsSeveral] = useState(picked.length > 1);
  const options = grades.map((grade) => ({ ...grade, name: toName(grade.name) }));
  const [first = ""] = picked;

  return (
    <>
      <GradeSelect
        grades={options}
        isForLanguage={isForLanguage}
        label={t("The grade of {name}", { name })}
        onPick={(value) => {
          setIsSeveral(value === SEVERAL);
          onPick(value === SEVERAL ? [] : [value], value !== SEVERAL);
        }}
        value={isSeveral ? SEVERAL : first}
      />
      {isSeveral && (
        <div className="col-span-2 flex w-full flex-col gap-3 pb-4">
          <PickChips
            isTitled
            label={t("Grades in {name}", { name })}
            onChange={(keys) => onPick(keys, false)}
            options={options}
            picked={picked}
          />
          {children}
        </div>
      )}
    </>
  );
}

/** A class's grade beside what else a list says of it, saved as it's picked. */
export function ClassGrade({
  asking,
  classKey: key,
  name,
  saved = NO_GRADES,
}: {
  asking: Pick<Asking, "grades" | "isForLanguage" | "languages" | "onAnswer">;
  classKey: string;
  name: string;
  saved?: readonly string[];
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState([...saved]);
  const answer = (keys: string[]) => asking.onAnswer({ classes: { [key]: keys } });

  return (
    <GradesField
      asking={asking}
      name={name}
      onPick={(keys, isWhole) => {
        setPicked(keys);

        if (isWhole) {
          answer(keys);
        }
      }}
      picked={picked}
    >
      <Button className="self-start" disabled={picked.length === 0} onClick={() => answer(picked)}>
        {t("Continue")}
      </Button>
    </GradesField>
  );
}

/**
 * "Sunflowers" says nothing of its grade, and marks, courses and rules all start from it. It's asked once for all of
 * them, and the first answer fills the others, since most teachers have one grade.
 */
export function ClassDoubts({
  asking,
  classes,
}: {
  asking: Asking;
  classes: SeenImport["doubts"]["classes"];
}) {
  const t = useExtracted();
  const id = useId();
  const [picked, setPicked] = useState<Partial<Record<string, string[]>>>({});
  const [only, ...others] = classes;

  const pick = (key: string, keys: string[], isWhole: boolean) =>
    setPicked((before) => ({
      ...(isWhole && Object.fromEntries(classes.map((one) => [one.key, keys]))),
      ...before,
      [key]: keys,
    }));

  return (
    <ListQuestion
      asking={asking}
      send={{ form: id, isReady: classes.every(({ key }) => (picked[key] ?? []).length > 0) }}
      title={
        only && others.length === 0
          ? t("Which grade is {name}?", { name: only.name })
          : t("Which grade is each class?")
      }
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          asking.onAnswer({
            classes: Object.fromEntries(classes.map(({ key }) => [key, picked[key] ?? []])),
          });
        }}
      >
        <ListGroup>
          {classes.map(({ key, name, students }) => (
            <ListRow className="flex-wrap items-center gap-x-3 gap-y-2 py-3" key={key}>
              <ClassCircle isNamed name={name} />
              <ListRowContent className="min-w-32">
                <ListRowTitle>{name}</ListRowTitle>
                {students > 0 && (
                  <ListRowDescription>
                    {t("{count, plural, one {# student} other {# students}}", { count: students })}
                  </ListRowDescription>
                )}
              </ListRowContent>
              <GradesField
                asking={asking}
                name={name}
                onPick={(keys, isWhole) => pick(key, keys, isWhole)}
                picked={picked[key] ?? NO_GRADES}
              />
            </ListRow>
          ))}
        </ListGroup>
      </form>
    </ListQuestion>
  );
}

/** Names with no class, such as a teacher's own list: one class for all of them. */
export function NoClassDoubt({ asking }: { asking: Asking }) {
  const { grades, isForLanguage, languages, onAnswer } = asking;
  const t = useExtracted();
  const id = useId();
  const toName = useLocalName(languages);

  const { called, gradeKeys, isNamed, name, setGrades, setName } = useClassName(
    grades.map((grade) => ({ ...grade, names: grade.name })),
  );

  const title = t({
    description: "Asks for the name of a new class.",
    message: "What’s the class called?",
  });

  return (
    <ListQuestion
      asking={asking}
      picture={null}
      send={{ form: id, isReady: isNamed }}
      title={title}
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          if (isNamed) {
            onAnswer({ classForRest: { gradeKeys, name: called } });
          }
        }}
      >
        <NameStep
          gradeKeys={gradeKeys}
          grades={
            grades.length > 1 ? grades.map((grade) => ({ ...grade, name: toName(grade.name) })) : []
          }
          isForLanguage={isForLanguage}
          label={title}
          name={name}
          onGrades={setGrades}
          onName={setName}
        />
      </form>
    </ListQuestion>
  );
}

/** A teacher alone says it once for every class of their list. */
export function TeachesDoubt({
  asking,
  subjects,
}: {
  asking: Asking;
  subjects: SeenImport["doubts"]["teaches"];
}) {
  const t = useExtracted();
  const id = useId();
  const toName = useLocalName(asking.languages);
  const [picked, setPicked] = useState<string[]>([]);

  return (
    <ListQuestion
      asking={asking}
      picture={null}
      send={{ form: id, isReady: picked.length > 0 }}
      title={t({
        description: "Asks a teacher for the subjects they teach all their classes.",
        message: "What do you teach?",
      })}
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          if (picked.length > 0) {
            asking.onAnswer({ teaches: picked });
          }
        }}
      >
        <TeachesDoors
          offered={subjects.map(({ key, name }) => ({ key, name: toName(name) }))}
          onChange={setPicked}
          picked={picked}
        />
      </form>
    </ListQuestion>
  );
}
