"use client";

import { Input } from "@zoonk/ui/components/input";
import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { Door, Doors } from "../look/doors";
import { getSubjectPicture } from "../look/kind-stickers";
import { GradePick } from "./grade-pick";
import { PickChips } from "./pick-chips";
import { type NewClassGrade, type NewClassSubject } from "./use-new-class";

const MAX_NAME = 40;
const SEVERAL = "several";

function GradeField({
  grades,
  onChange,
  picked,
}: {
  grades: readonly NewClassGrade[];
  onChange: (picked: string[]) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();
  const [isSeveral, setIsSeveral] = useState(false);

  return isSeveral ? (
    <PickChips
      label={t({
        description: "Asks for every grade of a class that has several.",
        message: "Which grades?",
      })}
      onChange={onChange}
      options={grades}
      picked={picked}
    />
  ) : (
    <div className="ms-auto">
      <GradePick
        grades={grades}
        label={t("Grade")}
        onPick={(key) => (key === SEVERAL ? setIsSeveral(true) : onChange([key]))}
        value={picked[0] ?? ""}
      >
        <NativeSelectOption value={SEVERAL}>
          {t({
            description: "The last of a list of grades: a class has more than one.",
            message: "Several grades",
          })}
        </NativeSelectOption>
      </GradePick>
    </div>
  );
}

/** What a teacher alone teaches the class: one press each. */
export function TeachesDoors({
  offered,
  onChange,
  picked,
}: {
  offered: readonly NewClassSubject[];
  onChange: (picked: string[]) => void;
  picked: readonly string[];
}) {
  return (
    <Doors>
      {offered.map(({ key, name }) => {
        const isPicked = picked.includes(key);

        return (
          <Door
            isPicked={isPicked}
            key={key}
            open={{
              onClick: () =>
                onChange(isPicked ? picked.filter((one) => one !== key) : [...picked, key]),
            }}
            picture={getSubjectPicture({ subjectKey: key })}
            title={name}
          />
        );
      })}
    </Doors>
  );
}

/** The class appears in its circle as it's typed, with the grade its name says. */
export function NameStep({
  gradeKeys,
  grades,
  label,
  name,
  onGrades,
  onName,
}: {
  gradeKeys: readonly string[];
  /** Empty where there's only one, so there's nothing to pick. */
  grades: readonly NewClassGrade[];
  label: string;
  name: string;
  onGrades: (picked: string[]) => void;
  onName: (name: string) => void;
}) {
  const called = name.trim();

  return (
    <div className="max-w-column flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <ClassCircle
          className="size-16"
          isNamed
          name={called}
          state={called ? "picked" : "plain"}
        />
        <Input
          aria-label={label}
          autoComplete="off"
          autoFocus
          className="h-14 text-xl font-semibold"
          maxLength={MAX_NAME}
          onChange={({ target }) => onName(target.value)}
          placeholder={grades.length > 0 ? "6A" : undefined}
          required
          value={name}
        />
      </div>
      {grades.length > 0 && called !== "" && (
        <GradeField grades={grades} onChange={onGrades} picked={gradeKeys} />
      )}
    </div>
  );
}
