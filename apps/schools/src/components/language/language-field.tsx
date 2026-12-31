import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { type LanguageOptions } from "./language-options";

export function LanguageField({
  id,
  initial,
  languages,
  onChange,
}: {
  id: string;
  languages: LanguageOptions;
  initial: string | null;
  onChange?: (code: string) => void;
}) {
  const t = useExtracted();

  return (
    <NativeSelect
      name={id}
      required
      defaultValue={initial ?? ""}
      aria-label={t("Language")}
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
