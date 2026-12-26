"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** Under a link that opens nothing: the way in that needs none. */
export function ToFamilyDoor() {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink href="/family">{t("Send me a code")}</EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}
