"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useCopy } from "../_utils/use-copy";
import { EnterButton } from "./enter-button";

/** For a page whose words somebody pastes elsewhere, so copying them is all there is to do on it. */
export function CopyWordsBar({ words }: { words: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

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
