"use client";

import { CopyWordsBar } from "@zoonk/learn/_components/copy-words-bar";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { useExtracted } from "next-intl";

/** Words to paste into an AI that's connected, so copying them is all there is to do here. */
export function AskYourAI({ words }: { words: string }) {
  return (
    <>
      <Surface className="p-4 text-base">{words}</Surface>
      <CopyWordsBar words={words} />
    </>
  );
}

/** The same words, for after the tool above them is connected. */
export function ThenAskYourAI({ words }: { words: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Under “Connect a tool”: title over the words to paste into it once it's there.",
          message: "Then paste this",
        })}
      </PageSectionTitle>
      <Surface className="flex items-start gap-3 p-4 text-sm">
        <p className="flex-1">{words}</p>
        <CopyButton
          label={t({
            description: "What a copy button copies: a request to paste into an AI.",
            message: "the request",
          })}
          value={words}
        />
      </Surface>
    </PageSection>
  );
}
