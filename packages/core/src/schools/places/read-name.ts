import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type Localized } from "./place-schema";

/** A name reads in the person's language when the place wrote it there, else as the place says it. */
export function readName({
  language,
  languages,
  name,
}: {
  language: string;
  languages: string[];
  name: Localized;
}): string {
  const known = [language, ...languages, DEFAULT_LOCALE].find((tag) => name[tag]);
  return (known && name[known]) || Object.values(name)[0] || "";
}
