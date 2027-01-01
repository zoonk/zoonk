import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { type LanguageOptions } from "./language-options";

export function LanguageField({
  room,
  initial,
  languages,
  onChange,
}: {
  room: string;
  languages: LanguageOptions;
  initial: string | null;
  onChange?: (code: string) => void;
}) {
  const t = useExtracted();

  return (
    <NativeSelect
      // On a small phone the class beside it keeps "26 students" on one line.
      className="max-sm:max-w-42"
      required
      defaultValue={initial ?? ""}
      aria-label={t("Language for {name}", { name: room })}
      onChange={(event) => onChange?.(event.target.value)}
    >
      <NativeSelectOption value="">{t("Choose a language")}</NativeSelectOption>
      {languages.map(({ code, name }) => (
        <NativeSelectOption key={code} value={code}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
