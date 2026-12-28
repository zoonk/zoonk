"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";

/** Words to paste into an AI that's connected, so copying them is all there is to do here. */
export function AskYourAI({ words }: { words: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return (
    <>
      <Surface className="p-4 text-base">{words}</Surface>
      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={() => void copy(words)} size="lg">
            {isCopied ? t("Copied") : t("Copy")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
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
