"use client";

import { Button } from "@zoonk/ui/components/button";
import { SnailIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { SpeechStatusIcon, withoutFailure } from "./speech-parts";
import { type SpokenAudioState } from "./use-spoken-audio";

export type ListenPace = "normal" | "slow";

export type Listen = {
  /** The pace the learner last heard, whose button shows how the sound is doing. */
  pace: ListenPace;
  press: (pace: ListenPace) => void;
  state: SpokenAudioState;
};

/** "Listen" and "Slowly". The screen says a failure with `SpeechFailedNote`, whose button retries. */
export function ListenButtons({ disabled, listen }: { disabled?: boolean; listen: Listen }) {
  const t = useExtracted();
  const { pace, press } = listen;
  const state = withoutFailure(listen.state);

  const iconFor = (button: ListenPace, idle: ReactNode) =>
    button === pace ? <SpeechStatusIcon idle={idle} state={state} /> : idle;

  return (
    <>
      <Button
        aria-busy={pace === "normal" && state.status === "loading"}
        disabled={disabled}
        onClick={() => press("normal")}
        size="sm"
        type="button"
        variant="outline"
      >
        {iconFor("normal", <Volume2Icon aria-hidden="true" />)}
        {t({ description: "[play-sound] A button that plays a sound.", message: "Listen" })}
      </Button>
      <Button
        aria-busy={pace === "slow" && state.status === "loading"}
        disabled={disabled}
        onClick={() => press("slow")}
        size="sm"
        type="button"
        variant="outline"
      >
        {iconFor("slow", <SnailIcon aria-hidden="true" />)}
        {t("Slowly")}
      </Button>
    </>
  );
}
