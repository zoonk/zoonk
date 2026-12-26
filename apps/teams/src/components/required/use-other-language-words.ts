import { useLanguageInSentence } from "@/components/given/given-title";
import { useNames } from "@/components/people/use-names";
import { type WordsGap } from "@zoonk/core/teams/languages/words-gap";
import { useExtracted } from "next-intl";

type Reader = WordsGap["readers"][number];

/** “Rosa reads Spanish. Your policy is in English.” */
export function useOtherLanguageWords() {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const toNames = useNames();

  return {
    what: ({ hasPolicy, language }: Pick<WordsGap, "hasPolicy" | "language">) =>
      hasPolicy
        ? t({
            description:
              "After “Rosa reads Spanish”: the policy a company wrote and asks its people to sign is in another language. {language} is that one, such as English.",
            message: "Your policy is in {language}",
            values: { language: nameOf(language) },
          })
        : t({
            description:
              "After “Rosa reads Spanish”: what a company wrote for its people about a course is in another language. {language} is that one, such as English.",
            message: "What you wrote for them is in {language}",
            values: { language: nameOf(language) },
          }),
    who: ({ language, names, people }: Reader) =>
      t({
        description:
          "{names} is one name or more, of people at a company. {language} is the language they read, such as Spanish.",
        message: "{count, plural, one {{names} reads {language}} other {{names} read {language}}}",
        values: { count: people, language: nameOf(language), names: toNames(names) },
      }),
  };
}
