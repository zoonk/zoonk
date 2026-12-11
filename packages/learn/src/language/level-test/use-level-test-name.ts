"use client";

import { useExtracted } from "next-intl";
import { useLanguageNameInSentence } from "../../_utils/use-language-name";

/** "Level" alone is the game's level, so the test says whose level it finds. */
export function useLevelTestName() {
  const t = useExtracted();
  const languageName = useLanguageNameInSentence();

  return (targetLanguage: string | null) =>
    targetLanguage
      ? t({
          description:
            'The test that finds a learner\'s level in a language, such as "English level test".',
          message: "{language} level test",
          values: { language: languageName(targetLanguage) },
        })
      : t("Language level test");
}
