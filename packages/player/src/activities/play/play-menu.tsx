"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { DropdownMenuItem, DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import { AudioLinesIcon, FlipHorizontalIcon, MicOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { type useLeftHanded } from "./left-handed";
import { type PlaySet } from "./use-play-set";

/** What a set adds to its screen's "…". */
export function usePlayMenu({
  leftHanded,
  score,
  set: { isAlongToTheEnd, playAlong, session, snapshot, start },
}: {
  leftHanded: ReturnType<typeof useLeftHanded>;
  score: PlayScore;
  set: PlaySet;
}) {
  const t = useExtracted();
  const hasStrings = "strings" in score.instrument.drawing;
  const { change, isOn: isFlipped, isSaving } = leftHanded;
  const { isAlong, stage } = snapshot;
  const canTune = hasStrings && !isAlong && stage === "playing";

  useQuestionOption(
    useMemo(
      () => (
        <>
          <DropdownMenuSwitchItem
            checked={isAlongToTheEnd}
            onCheckedChange={(along) => (along ? playAlong() : void start())}
          >
            <MicOffIcon aria-hidden="true" />
            {t("No microphone")}
          </DropdownMenuSwitchItem>

          {hasStrings && (
            <DropdownMenuSwitchItem
              checked={isFlipped}
              disabled={isSaving}
              onCheckedChange={change}
            >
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
      [
        canTune,
        change,
        hasStrings,
        isAlongToTheEnd,
        isFlipped,
        isSaving,
        playAlong,
        session,
        start,
        t,
      ],
    ),
  );
}
