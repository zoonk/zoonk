"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** It can't tell a dropped connection from a failure on Zoonk's side, so it blames neither. */
export function PageErrorMessage({
  homeLink,
  inFrame = false,
  onRetry,
}: {
  homeLink?: React.ReactNode;
  inFrame?: boolean;
  onRetry: () => void;
}) {
  const t = useExtracted("shell");
  const Root = inFrame ? "div" : "main";

  return (
    <Root
      className={cn(
        "flex w-full flex-col",
        inFrame ? "flex-1" : ["min-h-dvh px-(--page-gutter)", FRAME_GUTTER_CLASS],
      )}
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-start justify-center px-5 py-16 text-start">
        <span className="text-muted-foreground flex [&_svg]:size-6">
          <TriangleAlertIcon aria-hidden="true" />
        </span>

        <h1 className="text-title mt-5">{t("This page didn’t load")}</h1>

        <p className="text-lead mt-3">{t("Check your connection and try again.")}</p>

        {homeLink && <div className="mt-8 flex flex-col items-start gap-2">{homeLink}</div>}
      </div>

      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={onRetry}>{t("Try again")}</EnterButton>
        </BottomBarActions>
      </BottomBar>
    </Root>
  );
}
