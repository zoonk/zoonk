"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";

/** Words to paste into an AI that's connected. */
export function PasteThis({ words }: { words: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over words somebody pastes into their own AI, such as Claude.",
          message: "Paste this into your AI",
        })}
      </PageSectionTitle>
      <Surface className="p-4 text-base">{words}</Surface>
      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={() => void copy(words)}>
            {isCopied ? t("Copied") : t("Copy")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </PageSection>
  );
}
