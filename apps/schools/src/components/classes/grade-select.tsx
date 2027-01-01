"use client";

import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { GradePick } from "./grade-pick";

/** What its last choice sends, in place of a grade. */
export const SEVERAL = "several";

export type GradeChoice = { key: string; mayLearn?: boolean; name: string };

/** The grade of a class, or that it has several together. */
export function GradeSelect({
  grades,
  isForLanguage = false,
  ...props
}: Omit<React.ComponentProps<typeof GradePick>, "children" | "grades"> & {
  grades: readonly GradeChoice[];
  /** They came to learn a language, so the grades too young for one say so. */
  isForLanguage?: boolean;
}) {
  const t = useExtracted();
  const young = isForLanguage ? grades.filter(({ mayLearn }) => mayLearn === false) : [];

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
