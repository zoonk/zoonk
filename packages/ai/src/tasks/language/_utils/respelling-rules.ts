import englishReaders from "../respelling-en.prompt.md";
import spanishReaders from "../respelling-es.prompt.md";
import portugueseReaders from "../respelling-pt.prompt.md";
import rules from "../respelling.prompt.md";

/** Only what a strong model gets wrong from the shared rules, which serve every other reader alone. */
const READER_RULES: Partial<Record<string, string>> = {
  en: englishReaders,
  es: spanishReaders,
  pt: portugueseReaders,
};

export function fillRespellingRules({
  learnerLanguage,
  template,
}: {
  learnerLanguage: string;
  template: string;
}): string {
  const readerRules = READER_RULES[learnerLanguage];
  const filled = readerRules ? `${rules.trim()}\n${readerRules.trim()}` : rules.trim();

  return template.replace("{{RESPELLING_RULES}}", () => filled);
}
