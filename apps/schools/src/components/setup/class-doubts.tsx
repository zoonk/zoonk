"use client";

import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { GradeSelect, SEVERAL } from "../classes/grade-select";
import { NameStep, TeachesDoors } from "../classes/new-class-steps";
import { PickChips } from "../classes/pick-chips";
import { useClassName } from "../classes/use-class-name";
import { type Asking, ListQuestion } from "./list-question";
import { useLocalName } from "./use-local-name";

const NO_GRADES: readonly string[] = [];

/** The grade of one class of a list, and the grades of one that has several. */
export function ClassGrade({
  asking: { grades, isForLanguage, languages, onAnswer },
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
  const toName = useLocalName(languages);
  const [picked, setPicked] = useState([...saved]);
  const [isSeveral, setIsSeveral] = useState(saved.length > 1);

  const options = grades.map((grade) => ({ ...grade, name: toName(grade.name) }));
  const [first = ""] = picked;
  const answer = (keys: string[]) => onAnswer({ classes: { [key]: keys } });

  return (
    <>
      <GradeSelect
        grades={options}
        isForLanguage={isForLanguage}
        label={t("The grade of {name}", { name })}
        onPick={(value) => {
          setIsSeveral(value === SEVERAL);
          setPicked(value === SEVERAL ? [] : [value]);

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

/** "Sunflowers" says nothing of its grade, and marks, courses and rules all start from it. */
export function ClassDoubt({
  asking,
  doubt: { key, name },
}: {
  asking: Asking;
  doubt: SeenImport["doubts"]["classes"][number];
}) {
  const t = useExtracted();

  return (
    <ListQuestion asking={asking} title={t("Which grade is {name}?", { name })}>
      <div className="flex flex-col items-center gap-4">
        <ClassGrade asking={asking} classKey={key} name={name} />
      </div>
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
