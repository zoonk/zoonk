"use client";

import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { DropdownMenuItem, DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import { AudioLinesIcon, FlipHorizontalIcon, MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { type PlaySet } from "./use-play-set";

/** What a set adds to its screen's "…". */
export function usePlayMenu({
  hasStrings,
  isFlipped,
  onFlip,
  set: { playAlong, session, snapshot, start },
}: {
  hasStrings: boolean;
  isFlipped: boolean;
  onFlip: (isFlipped: boolean) => void;
  set: PlaySet;
}) {
  const t = useExtracted();
  const { isAlong, stage } = snapshot;
  const canTune = hasStrings && !isAlong && stage === "playing";

  useQuestionOption(
    useMemo(
      () => (
        <>
          <DropdownMenuSwitchItem
            checked={isAlong}
            onCheckedChange={(along) => (along ? playAlong() : void start())}
          >
            <MicOffIcon aria-hidden="true" />
            {t("Play along")}
          </DropdownMenuSwitchItem>

          {hasStrings && (
            <DropdownMenuSwitchItem checked={isFlipped} onCheckedChange={onFlip}>
              <FlipHorizontalIcon aria-hidden="true" />
              {t("Left-handed")}
            </DropdownMenuSwitchItem>
          )}

          {canTune && (
            <DropdownMenuItem onClick={session.tune}>
              <AudioLinesIcon aria-hidden="true" />
              {t("Tune")}
            </DropdownMenuItem>
          )}
        </>
      ),
      [canTune, hasStrings, isAlong, isFlipped, onFlip, playAlong, session, start, t],
    ),
  );
}
