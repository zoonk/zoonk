"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useLanguageInSentence } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { addWordsLanguageAction } from "@/lib/actions/training-actions";
import { type WordsGap } from "@zoonk/core/teams/languages/words-gap";
import { Button } from "@zoonk/ui/components/button";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { LanguagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOtherLanguageWords } from "./use-other-language-words";

function WriteWords({
  company,
  cost,
  language,
  onAsked,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  language: string;
  onAsked?: () => Promise<void>;
  trainingId: string;
}) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const toPrice = useWritingPrice(cost);
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const known = SUPPORTED_LOCALES.find((locale) => locale === language);

  return (
    known && (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          busy={pending}
          onClick={() =>
            change(
              async () => {
                const asked = await addWordsLanguageAction(company, {
                  language: known,
                  trainingId,
                });

                await onAsked?.();
                return asked;
              },
              { refusals },
            )
          }
          size="sm"
          variant="outline"
        >
          {t({
            description:
              "A button. Has a course written in a language some people read. {language} is that language.",
            message: "Write it in {language}",
            values: { language: nameOf(language) },
          })}
        </Button>
        {cost.kind === "company" && toPrice(1)}
      </span>
    )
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
        {reader.state === "missing" && cost && (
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

/** On a page, where nothing around them is a list. */
export function OtherLanguages(
  props: Omit<React.ComponentProps<typeof OtherLanguageNotes>, "onAsked">,
) {
  return (
    <ul className="text-muted-foreground flex flex-col gap-3 text-sm">
      <OtherLanguageNotes {...props} />
    </ul>
  );
}
