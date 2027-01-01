import { Door, Doors } from "@/components/look/doors";
import { type PictureOpen } from "@zoonk/learn/_components/picture-card";
import { LanguageFlag, hasLanguageFlag } from "@zoonk/ui/components/language-flag";
import { type LanguageOptions } from "./language-options";

/** What most classes learn, before the rest of them. */
const FIRST = ["es", "en", "fr", "de", "it", "pt"];

export const isFirstLanguage = (code: string) => FIRST.includes(code);

export function listFirstLanguages(languages: LanguageOptions): LanguageOptions {
  return FIRST.flatMap((code) => languages.filter((one) => one.code === code));
}

export function LanguageDoors({
  children,
  languages,
  toOpen,
}: {
  /** After the languages, such as the way to the rest of them. */
  children?: React.ReactNode;
  languages: readonly { code: string; name: string }[];
  toOpen: (code: string) => PictureOpen;
}) {
  return (
    <Doors>
      {languages.map(({ code, name }) =>
        hasLanguageFlag(code) ? (
          <Door
            key={code}
            art={<LanguageFlag className="w-[86cqw]" language={code} />}
            open={toOpen(code)}
            title={name}
          />
        ) : (
          <Door key={code} kind="talk" open={toOpen(code)} title={name} />
        ),
      )}
      {children}
    </Doors>
  );
}
