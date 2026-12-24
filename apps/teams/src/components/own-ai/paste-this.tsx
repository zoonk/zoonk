"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";

/** Words to paste into an AI that's connected, named as whoever connected it knows it. */
export function PasteThis({ tool, words }: { tool: string; words: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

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
      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={() => void copy(words)}>
            {isCopied ? t("Copied") : t("Copy")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
