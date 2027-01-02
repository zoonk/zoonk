"use client";

import { type TextToRead } from "@zoonk/core/schools/reading/reading-texts";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";

/** The text itself, for a teacher about to give it, and how its level was measured. */
export function TextPreview({
  text: { author, language, level, measure, source, text, words },
}: {
  text: TextToRead;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3">
      <p
        className="bg-muted/50 max-h-72 overflow-y-auto rounded-2xl p-4 text-base leading-7 whitespace-pre-line"
        lang={language}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- It scrolls, so a keyboard has to reach it.
        tabIndex={0}
      >
        {text}
      </p>
      <QuietDisclosure
        label={t({
          description: "Opens where a text comes from and how hard it is to read.",
          message: "About this text",
        })}
      >
        <p className="text-muted-foreground pt-2 text-sm leading-6">
          <FactSegments
            facts={[
              t("{words, number} words", { words }),
              `${measure} ${level}`,
              author && source
                ? {
                    content: (
                      <a className="underline" href={source} rel="noreferrer" target="_blank">
                        {author}
                      </a>
                    ),
                    key: "author",
                  }
                : author,
            ]}
          />
        </p>
      </QuietDisclosure>
    </div>
  );
}
