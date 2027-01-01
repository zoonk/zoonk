"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { GradesField } from "@/components/setup/class-doubts";
import { type Asking } from "@/components/setup/list-question";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { LanguageField } from "./language-field";
import { type LanguageOptions } from "./language-options";
import { type ReadClass, type Said } from "./learned-language";
import { type ReaderOptions } from "./list-readers";

/** What we read of one class, put right. */
export function ClassCheckSheet({
  asking,
  hasGrade,
  languages,
  onClose,
  onSave,
  one,
  readers,
  reads,
  to,
}: {
  asking: Asking;
  /** The school doesn't have the class yet, so its grade can still be another. */
  hasGrade: boolean;
  languages: LanguageOptions;
  onClose: () => void;
  onSave: (answer: { gradeKeys: string[]; said: Said }) => void;
  one: ReadClass;
  readers: ReaderOptions;
  /** What they read at home, where the class learns the language its school teaches in. */
  reads: string | undefined;
  /** What it learns now, and null where that can't be another. */
  to: string | null;
}) {
  const t = useExtracted();
  const gradeId = useId();
  const [gradeKeys, setGradeKeys] = useState(one.gradeKeys);
  const [language, setLanguage] = useState(to ?? "");
  const [reader, setReader] = useState(reads ?? "");

  return (
    <FormSheet
      busy={asking.busy}
      canSave={gradeKeys.length > 0}
      onClose={onClose}
      onSubmit={() =>
        onSave({
          gradeKeys,
          said: { ...(reader && { reads: reader }), ...(language && { to: language }) },
        })
      }
      title={one.name}
    >
      {hasGrade && (
        <Field>
          <FieldLabel htmlFor={gradeId}>
            {t({ description: "Over the box with a class's grade.", message: "Grade" })}
          </FieldLabel>
          <GradesField
            asking={asking}
            id={gradeId}
            name={one.name}
            onPick={setGradeKeys}
            picked={gradeKeys}
          />
        </Field>
      )}
      {to !== null && (
        <LanguageField
          hasNone
          label={t({
            description: "[language-label] Over the box with what a class learns.",
            message: "Language",
          })}
          languages={languages}
          onChange={setLanguage}
          value={language}
        />
      )}
      {reads && language === to && (
        <LanguageField
          label={t("What they read at home")}
          languages={readers}
          onChange={setReader}
          value={reader}
        />
      )}
    </FormSheet>
  );
}
