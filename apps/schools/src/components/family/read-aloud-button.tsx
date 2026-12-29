"use client";

import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SquareIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useReadAloud } from "./use-read-aloud";

/** Hears a message or a report, for someone who reads slowly, or whose eyes are on the road. */
export function ReadAloudButton({
  fetchRecording,
  language,
  lines,
}: {
  fetchRecording?: () => Promise<Blob | null>;
  language: string;
  lines: readonly string[];
}) {
  const t = useExtracted();
  const { play, status, stop } = useReadAloud(fetchRecording);
  const isPlaying = status === "playing";

  const icons = {
    failed: <VolumeXIcon aria-hidden="true" />,
    idle: <Volume2Icon aria-hidden="true" />,
    loading: <Spinner aria-hidden="true" />,
    playing: <SquareIcon aria-hidden="true" className="fill-current" />,
  };

  return (
    <Button
      aria-busy={status === "loading"}
      aria-label={
        isPlaying
          ? t("Stop")
          : t({ description: "[play-sound] A button that plays a sound.", message: "Listen" })
      }
      className="size-14 shrink-0 rounded-full [&_svg]:size-6!"
      onClick={() => (isPlaying || status === "loading" ? stop() : void play({ language, lines }))}
      size="icon-lg"
      type="button"
      variant="outline"
    >
      {icons[status]}
      {status === "failed" && (
        <span className="sr-only" role="status">
          {t("This device can’t read it aloud")}
        </span>
      )}
    </Button>
  );
}
