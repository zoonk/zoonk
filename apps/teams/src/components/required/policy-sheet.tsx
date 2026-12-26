"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Textarea } from "@zoonk/ui/components/textarea";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MAX_NAME, type PartSheetProps } from "./part-sheet-contract";

const MAX_POLICY = 60_000;

export function PolicySheet({
  busy,
  description,
  example,
  label,
  later,
  onClose,
  onSave,
  part: { policy },
}: PartSheetProps) {
  const t = useExtracted();
  const id = useId();
  const locale = useAppLocale();
  const [title, setTitle] = useState(policy?.title ?? "");
  const [words, setWords] = useState(policy?.words ?? "");

  const [language, setLanguage] = useState<SupportedLocale>(
    SUPPORTED_LOCALES.find((known) => known === policy?.language) ?? locale,
  );

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={title.trim() === "" || words.trim() === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() => onSave({ policy: { language, title: title.trim(), words: words.trim() } })}
      title={label}
    >
      {example}
      <Field>
        <FieldLabel htmlFor={`${id}-title`}>
          {t({ description: "Label of a field with a document's name.", message: "Its name" })}
        </FieldLabel>
        <Input
          id={`${id}-title`}
          maxLength={MAX_NAME}
          onChange={(event) => setTitle(event.target.value)}
          value={title}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-words`}>
          {t({
            description:
              "Label of the field where a company pastes the whole text of its policy, which people read and sign.",
            message: "Its words, all of them",
          })}
        </FieldLabel>
        <Textarea
          className="max-h-[40dvh] min-h-48"
          id={`${id}-words`}
          maxLength={MAX_POLICY}
          onChange={(event) => setWords(event.target.value)}
          value={words}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-language`}>
          {t({
            description: "[language-label] Label over the language a text is in.",
            message: "Language",
          })}
        </FieldLabel>
        <NativeSelect
          id={`${id}-language`}
          onChange={(event) =>
            setLanguage(SUPPORTED_LOCALES.find((known) => known === event.target.value) ?? language)
          }
          value={language}
        >
          {SUPPORTED_LOCALES.map((known) => (
            <NativeSelectOption key={known} value={known}>
              {LOCALE_LABELS[known]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FactSheet>
  );
}
