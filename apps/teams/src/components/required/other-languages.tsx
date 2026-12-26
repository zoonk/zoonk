"use client";

import { WriteInLanguage } from "@/components/courses/write-in-language";
import { type WritingCost } from "@/components/courses/writing-price";
import { useLanguageInSentence } from "@/components/given/given-title";
import { addWordsLanguageAction } from "@/lib/actions/training-actions";
import { OTHER_LANGUAGES_ID } from "@/lib/required-paths";
import { type WordsGap } from "@zoonk/core/teams/languages/words-gap";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { LanguagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { useOtherLanguageWords } from "./use-other-language-words";

/** A policy is a page or a few, which costs about a tenth of what a lesson does at the most. */
const WORDS_IN_LESSONS = 0.1;

function WriteWords({
  company,
  cost,
  language,
  onAsked,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  language: SupportedLocale;
  onAsked?: () => Promise<void>;
  trainingId: string;
}) {
  return (
    <WriteInLanguage
      cost={cost}
      language={language}
      lessons={WORDS_IN_LESSONS}
      onAsked={onAsked}
      write={() => addWordsLanguageAction(company, { language, trainingId })}
    />
  );
}

/** Each language some people read and the company's own words aren't in, with the press that has them written in it. */
export function OtherLanguageNotes({
  company,
  cost,
  gap,
  onAsked,
  trainingId,
}: {
  company: string;
  /** Null for whoever may not have anything written. */
  cost: WritingCost | null;
  gap: WordsGap;
  onAsked?: () => Promise<void>;
  trainingId: string;
}) {
  const t = useExtracted();
  const { what, who } = useOtherLanguageWords();
  const nameOf = useLanguageInSentence();

  return gap.readers.map((reader) => (
    <li className="flex items-start gap-2" key={reader.language}>
      <LanguagesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="flex flex-col items-start gap-2">
        {t({
          description:
            "Two sentences: {who} is “Rosa reads Spanish” and {what} is “Your policy is in English”.",
          message: "{who}. {what}.",
          values: { what: what(gap), who: who(reader) },
        })}
        {reader.state === "onItsWay" &&
          t({
            description:
              "After “Your policy is in English”: it's being written in {language}, which some people read.",
            message: "It’s being written in {language}.",
            values: { language: nameOf(reader.language) },
          })}
        {reader.state === "missing" && cost && isValidLocale(reader.language) && (
          <WriteWords
            company={company}
            cost={cost}
            language={reader.language}
            onAsked={onAsked}
            trainingId={trainingId}
          />
        )}
      </span>
    </li>
  ));
}

/** On a page, where nothing around them is a list. Today's row about it opens the page here. */
export function OtherLanguages(
  props: Omit<React.ComponentProps<typeof OtherLanguageNotes>, "onAsked">,
) {
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (globalThis.location.hash === `#${OTHER_LANGUAGES_ID}`) {
      list.current?.scrollIntoView({ block: "center" });
    }
  }, []);

  return (
    <ul
      className="text-muted-foreground flex flex-col gap-3 text-sm"
      id={OTHER_LANGUAGES_ID}
      ref={list}
    >
      <OtherLanguageNotes {...props} />
    </ul>
  );
}
