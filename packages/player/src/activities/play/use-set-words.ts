"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { useExtracted } from "next-intl";

/** What a set calls playing: a singer sings. */
export function useSetWords({ instrument }: Pick<PlayScore, "instrument">) {
  const t = useExtracted();
  const isSung = instrument.drawing.kind === "height";

  return {
    along: isSung ? t("Sing along") : t("Play along"),
    playedAlong: isSung ? t("You sang along") : t("You played along"),
    whatWasPlayed: isSung ? t("What you sang") : t("What you played"),
  };
}
