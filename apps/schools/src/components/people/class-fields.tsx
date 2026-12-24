"use client";

import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useLocalName } from "../setup/use-local-name";

/** Grades come with the names their own place gives them, so no other language is looked for first. */
const NO_OTHERS: readonly string[] = [];

/**
 * The class someone goes into, and their grade when it isn't plain. It's asked only when the class doesn't
 * teach the grade they're in, or teaches several and nobody knows theirs.
 */
export function useClassPick({
  classes,
  grade,
}: {
  classes: readonly ClassChoice[];
  /** The one they're in now. */
  grade?: string;
}) {
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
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
      <Field>
        <FieldLabel htmlFor={`${id}-class`}>{t("Class")}</FieldLabel>
        <NativeSelect
          id={`${id}-class`}
          onChange={(event) => pick.pickClass(event.target.value)}
          value={pick.classId}
        >
          {classes.map((one) => (
            <NativeSelectOption key={one.id} value={one.id}>
              {one.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {pick.asks && (
        <Field>
          <FieldLabel htmlFor={`${id}-grade`}>{t("Grade")}</FieldLabel>
          <NativeSelect
            id={`${id}-grade`}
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
