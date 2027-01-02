"use client";

import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useLocalName } from "../setup/use-local-name";
import { ClassSelect } from "./class-select";

/** Grades come with the names their own place gives them, so no other language is looked for first. */
const NO_OTHERS: readonly string[] = [];

/**
 * The class someone goes into, and their grade when it isn't plain. It's asked only when the class doesn't
 * teach the grade they're in, or teaches several and nobody knows theirs.
 */
export function useClassPick({
  classes,
  grade,
  startsIn,
}: {
  classes: readonly ClassChoice[];
  /** The one they're in now. */
  grade?: string;
  /** The class somebody came from, picked until they pick another. */
  startsIn?: string;
}) {
  const [first] = classes;
  const start = classes.find(({ id }) => id === startsIn) ?? first;
  const [classId, setClassId] = useState(start?.id ?? "");
  const [picked, setPicked] = useState("");
  const into = classes.find(({ id }) => id === classId);
  const grades = into?.grades ?? [];
  const [only, ...others] = grades;
  const keeps = grades.some(({ key }) => key === grade);
  const asks = !keeps && (others.length > 0 || Boolean(grade && only));
  const gradeKey = others.length === 0 ? (only?.key ?? "") : picked;

  return {
    asks,
    classId,
    className: into?.name ?? "",
    gradeKey: asks ? gradeKey : undefined,
    grades,
    isReady: classId !== "" && (!asks || gradeKey !== ""),
    pickClass: (id: string) => {
      setClassId(id);
      setPicked("");
    },
    pickGrade: setPicked,
  };
}

export function ClassFields({
  classes,
  pick,
}: {
  classes: readonly ClassChoice[];
  pick: ReturnType<typeof useClassPick>;
}) {
  const t = useExtracted();
  const id = useId();
  const toName = useLocalName(NO_OTHERS);

  return (
    <>
      <ClassSelect
        classes={classes}
        classId={pick.classId}
        label={t("Class")}
        onPick={pick.pickClass}
      />
      {pick.asks && (
        <Field>
          <FieldLabel htmlFor={id}>{t("Grade")}</FieldLabel>
          <NativeSelect
            id={id}
            onChange={(event) => pick.pickGrade(event.target.value)}
            required
            value={pick.gradeKey}
          >
            {pick.grades.length > 1 && <NativeSelectOption value="" />}
            {pick.grades.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {toName(name)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
    </>
  );
}
