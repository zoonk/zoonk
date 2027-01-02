import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { NO_LANGUAGE } from "./learned-language";

/** What a class learns, or reads at home. */
export function LanguageField({
  hasNone = false,
  label,
  languages,
  onChange,
  value,
}: {
  /** It can have none. */
  hasNone?: boolean;
  label: string;
  languages: readonly { code: string; name: string }[];
  onChange: (code: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        className="w-full"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {languages.map(({ code, name }) => (
          <NativeSelectOption key={code} value={code}>
            {name}
          </NativeSelectOption>
        ))}
        {hasNone && (
          <NativeSelectOption value={NO_LANGUAGE}>
            {t({
              description:
                "Last choice of a list of languages, for a class that won't learn one here.",
              message: "No language",
            })}
          </NativeSelectOption>
        )}
      </NativeSelect>
    </Field>
  );
}
