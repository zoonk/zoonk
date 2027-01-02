"use client";

import { Button } from "@zoonk/ui/components/button";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SpeechStatusIcon, useSpeechActionLabel } from "../../speech/speech-parts";
import { useSpokenAudio } from "../../speech/use-spoken-audio";

export function SpeakButton({
  language,
  personal = false,
  text,
}: {
  language: string;
  personal?: boolean;
  text: string;
}) {
  const t = useExtracted();
  const speech = useSpokenAudio(language);
  const { status } = speech.state;
  const label = useSpeechActionLabel(speech.state, t("Listen to {text}", { text }));

  if (!speech.isAvailable) {
    return null;
  }

  return (
    <Button
      aria-busy={status === "loading"}
      className="shrink-0"
      onClick={
        status === "loading" || status === "playing"
          ? speech.cancel
          : () => speech.speak({ segments: [{ audioUrl: null, personal, text }] })
      }
      size="icon"
      variant="outline"
    >
      <SpeechStatusIcon idle={<Volume2Icon aria-hidden="true" />} state={speech.state} />
      <span className="sr-only">{label}</span>
    </Button>
  );
}
