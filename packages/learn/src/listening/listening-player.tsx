"use client";

import { Button } from "@zoonk/ui/components/button";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { HeadphonesIcon, PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { SURFACE_CLASS } from "../_components/surface";

const SECONDS_PER_MINUTE = 60;

type Status = "failed" | "idle" | "loading" | "playing";

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(rest).padStart(2, "0")}`;
}

/** A mock counts plays on the server. `record` resolves false when it had none left. */
export type ServedPlays = { limit: number; played: number; record: () => Promise<boolean> };

/**
 * Plays, pauses and goes on from there. With `mock`, a play runs to its end and asking past the limit
 * says why it can't. A play counts once its sound starts, so a recording that fails to load loses none.
 */
export function ListeningPlayer({
  durationMs,
  mock,
  title,
  url,
}: {
  durationMs: number | null;
  mock: ServedPlays | null;
  title: string | null;
  url: string;
}) {
  const t = useExtracted();
  const audioRef = useRef<HTMLAudioElement>(null);
  const countedRef = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [refused, setRefused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [totalMs, setTotalMs] = useState(durationMs ?? 0);
  const replays = mock !== null && mock.played > 0;

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  const play = async () => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    if (mock && mock.played >= mock.limit) {
      setRefused(true);
      return;
    }

    const startAt = mock || audio.ended ? 0 : audio.currentTime;

    // A failed recording stays failed until it's loaded again: `play` alone never asks for the file.
    if (audio.error) {
      audio.load();
    }

    audio.currentTime = startAt;

    countedRef.current = false;
    setStatus("loading");

    try {
      await audio.play();
    } catch {
      setStatus("failed");
    }
  };

  const handlePlaying = async () => {
    setStatus("playing");

    if (!mock || countedRef.current) {
      return;
    }

    countedRef.current = true;

    if (!(await mock.record())) {
      audioRef.current?.pause();
      setRefused(true);
    }
  };

  const playLabel = replays ? t("Play it again") : t("Play the recording");

  return (
    <section aria-label={t("Recording")} className={cn(SURFACE_CLASS, "flex flex-col gap-3 p-4")}>
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- The transcript shows after answering; a caption would give the answers away. */}
      <audio
        onError={() => setStatus("failed")}
        onLoadedMetadata={(event) => setTotalMs(event.currentTarget.duration * MS_PER_SECOND)}
        onPause={() => setStatus((current) => (current === "failed" ? current : "idle"))}
        onPlaying={() => void handlePlaying()}
        onTimeUpdate={(event) => setElapsedMs(event.currentTarget.currentTime * MS_PER_SECOND)}
        preload="auto"
        ref={audioRef}
        src={url}
      />

      <div className="flex items-center gap-3">
        {status === "playing" && !mock ? (
          <Button
            onClick={() => audioRef.current?.pause()}
            size="icon-lg"
            type="button"
            variant="outline"
          >
            <PauseIcon aria-hidden="true" />
            <span className="sr-only">{t("Pause")}</span>
          </Button>
        ) : (
          <Button
            busy={status === "loading"}
            disabled={status === "playing"}
            focusableWhenDisabled
            icon={replays ? <RotateCcwIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
            onClick={() => void play()}
            size="icon-lg"
            type="button"
          >
            <span className="sr-only">{status === "playing" ? t("Playing") : playLabel}</span>
          </Button>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="flex items-center gap-2 text-sm font-medium">
            <LineMarker aria-hidden="true">
              <HeadphonesIcon className="size-4" />
            </LineMarker>
            <span className="truncate">{title ?? t("Recording")}</span>
          </p>

          <Meter>
            <MeterFill share={totalMs > 0 ? elapsedMs / totalMs : 0} />
          </Meter>

          <p className="text-muted-foreground text-2xs font-mono tabular-nums">
            {t("{elapsed} of {total}", {
              elapsed: formatClock(elapsedMs),
              total: formatClock(totalMs),
            })}
          </p>
        </div>
      </div>

      {status === "failed" && (
        <p className="text-muted-foreground text-sm" role="alert">
          {t("The recording didn’t load. Check your connection and try again.")}
        </p>
      )}

      {refused && (
        <p className="text-muted-foreground text-sm" role="alert">
          {t("You can’t play it again. A mock exam follows the real exam’s rules.")}
        </p>
      )}
    </section>
  );
}
