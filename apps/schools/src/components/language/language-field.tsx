import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { TTS_SUPPORTED_LANGUAGE_CODES, getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";

export function LanguageField({
  id,
  initial,
  onChange,
}: {
  id: string;
  initial: string | null;
  onChange?: (code: string) => void;
}) {
  const t = useExtracted();
  const userLanguage = useAppLocale();

  const languages = TTS_SUPPORTED_LANGUAGE_CODES.map((targetLanguage) => ({
    code: targetLanguage,
    name: getLanguageName({ targetLanguage, userLanguage }),
  })).toSorted((a, b) => a.name.localeCompare(b.name, userLanguage));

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
