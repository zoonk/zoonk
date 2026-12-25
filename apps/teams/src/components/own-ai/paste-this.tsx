"use client";

import { CopyWordsBar } from "@zoonk/learn/_components/copy-words-bar";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { useExtracted } from "next-intl";

export function PasteThis({ tool, words }: { tool: string; words: string }) {
  const t = useExtracted();

  return (
    <>
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Title over words somebody pastes into their own AI. {tool} is its name, such as Claude.",
            message: "Paste this into {tool}",
            values: { tool },
          })}
        </PageSectionTitle>
        <Surface className="p-4 text-base">{words}</Surface>
      </PageSection>
      <CopyWordsBar words={words} />
    </>
  );
}
