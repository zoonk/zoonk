/** A company answers only in the languages it offers, the first being its main one. */
export function pickSiteLanguage({
  language,
  languages,
}: {
  language: string;
  languages: readonly string[];
}): string {
  return languages.includes(language) ? language : (languages[0] ?? language);
}
