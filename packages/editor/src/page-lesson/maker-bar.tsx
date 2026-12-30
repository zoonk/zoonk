"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/**
 * The way on: through the screens, then to try it, and once someone has tried it, onto the page. A
 * lesson that's live already can be published from any of its screens.
 */
export function MakerBar({
  canPublish,
  canTry,
  isLeaving,
  isOffline,
  onNext,
  onPublish,
  onTry,
  publishing,
}: {
  canPublish: boolean;
  /** False while a picture is still on its way. */
  canTry: boolean;
  isLeaving: boolean;
  isOffline: boolean;
  /** Left out at the end. */
  onNext?: () => void;
  onPublish: () => void;
  onTry: () => void;
  publishing: boolean;
}) {
  const t = useExtracted();

  const tryWords = t({
    description: "Opens a lesson its writer is making, as a visitor plays it.",
    message: "Try it",
  });

  return (
    <BottomBar
      note={isOffline && t("Not saved yet. We’ll keep trying, and this device has it meanwhile.")}
    >
      <BottomBarActions>
        {canPublish && (
          <>
            <Button
              busy={isLeaving}
              disabled={!canTry}
              focusableWhenDisabled
              onClick={onTry}
              size="xl"
              variant="outline"
            >
              {tryWords}
            </Button>
            <EnterButton busy={publishing} disabled={!canTry} onClick={onPublish}>
              {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
            </EnterButton>
          </>
        )}
        {!canPublish && onNext && (
          <EnterButton onClick={onNext}>
            {t({ description: "[navigation-action] Goes to a list's next page.", message: "Next" })}
          </EnterButton>
        )}
        {!canPublish && !onNext && (
          <EnterButton busy={isLeaving} disabled={!canTry} onClick={onTry}>
            {tryWords}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
