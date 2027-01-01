import { type LanguageOptions } from "./language-options";

/** What somebody who learns this language may read at home, in the order given. */
export function listReaders({
  languages,
  readers,
  target,
}: {
  languages: LanguageOptions;
  readers: readonly string[];
  target: string;
}): LanguageOptions {
  return readers
    .filter((reader) => reader !== target)
    .flatMap((reader) => languages.filter(({ code }) => code === reader));
}
