import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type LanguageOptions } from "./language-options";

/** A course is read in one of the app's own languages, far fewer than those somebody can learn. */
export type ReaderOptions = { code: SupportedLocale; name: string }[];

/** What somebody who learns this language may read at home, in the order given. */
export function listReaders({
  languages,
  readers,
  target,
}: {
  languages: LanguageOptions;
  readers: readonly string[];
  target: string;
}): ReaderOptions {
  return readers.flatMap((code) => {
    const name = languages.find((one) => one.code === code)?.name;
    return name && code !== target && isValidLocale(code) ? [{ code, name }] : [];
  });
}
