"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { useExtracted } from "next-intl";
import { EnterButton } from "./enter-button";

/** For a page whose words somebody pastes elsewhere, so copying them is all there is to do on it. */
export function CopyWordsBar({ words }: { words: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton onClick={() => void copy(words)}>
          {isCopied ? t("Copied") : t("Copy")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
