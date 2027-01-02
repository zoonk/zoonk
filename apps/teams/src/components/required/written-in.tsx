"use client";

import { useCompany } from "@/components/app/company-context";
import { useLanguageInSentence } from "@/components/given/given-title";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Said = { language: string };

/** What a company wrote, in the reader's language when somebody had it written in it, with the company's own a press away. */
export function useWrittenIn<Words extends Said>({
  own,
  shown,
}: {
  own: Words | null;
  shown: Words;
}): { said: Words; swap: () => void; swapsTo: Words | null } {
  const [isOwn, setIsOwn] = useState(false);
  const said = isOwn && own ? own : shown;

  return { said, swap: () => setIsOwn((before) => !before), swapsTo: own && (isOwn ? shown : own) };
}

/** Says, in the reader's language, that these words aren't in it, or that they were written in another first. */
export function WrittenIn<Words extends Said>({
  said,
  swap,
  swapsTo,
}: ReturnType<typeof useWrittenIn<Words>>) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLanguageInSentence();
  const company = useCompany()?.current.name ?? "";
  const isTheirs = said.language === locale;

  if (isTheirs && !swapsTo) {
    return null;
  }

  const wrote = isTheirs && swapsTo ? swapsTo.language : said.language;

  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <p>
        {t({
          description:
            "Over a company's own policy, for somebody who reads another language. {company} wrote it in {language}, such as English.",
          message: "{company} wrote this in {language}.",
          values: { company, language: nameOf(wrote) },
        })}
      </p>
      {swapsTo && (
        <Button onClick={swap} size="sm" type="button" variant="outline">
          {t({
            description:
              "A button. Shows the same words in another language. {language} is that language, such as English.",
            message: "Read it in {language}",
            values: { language: nameOf(swapsTo.language) },
          })}
        </Button>
      )}
    </div>
  );
}
