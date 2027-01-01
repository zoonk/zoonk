import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { type LanguageOptions } from "./language-options";
import { type ReaderOptions } from "./list-readers";

/** A class that comes without one: the report may name a language we don't teach. */
export const NO_LANGUAGE = "none";

export function LanguageField({
  room,
  initial,
  languages,
  onChange,
}: {
  room: string;
  languages: LanguageOptions;
  initial: string | null;
  onChange: (code: string) => void;
}) {
  const t = useExtracted();

  return (
    <NativeSelect
      required
      defaultValue={initial ?? ""}
      aria-label={t("Language for {name}", { name: room })}
      onChange={(event) => onChange(event.target.value)}
    >
      <NativeSelectOption value="">{t("Choose a language")}</NativeSelectOption>
      {languages.map(({ code, name }) => (
        <NativeSelectOption key={code} value={code}>
          {name}
        </NativeSelectOption>
      ))}
      <NativeSelectOption value={NO_LANGUAGE}>
        {t({
          description: "Last choice of a list of languages, for a class that won't learn one here.",
          message: "No language",
        })}
      </NativeSelectOption>
    </NativeSelect>
  );
}

/** Where a class learns the language its school teaches in, its lessons are in the one its students read at home. */
export function ReaderField({
  onChange,
  readers,
  room,
}: {
  onChange: (code: string) => void;
  readers: ReaderOptions;
  room: string;
}) {
  const t = useExtracted();

  return (
    <NativeSelect
      required
      defaultValue=""
      aria-label={t("What {name} reads at home", { name: room })}
      onChange={(event) => onChange(event.target.value)}
    >
      <NativeSelectOption value="">{t("What do they read at home?")}</NativeSelectOption>
      {readers.map(({ code, name }) => (
        <NativeSelectOption key={code} value={code}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
