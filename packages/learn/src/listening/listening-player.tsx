"use client";

import { Button } from "@zoonk/ui/components/button";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { HeadphonesIcon, PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { SURFACE_CLASS } from "../_components/surface";

const SECONDS_PER_MINUTE = 60;

type Status = "failed" | "idle" | "loading" | "playing";

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(rest).padStart(2, "0")}`;
}

function usePlaysLeft(left: number): string {
  const t = useExtracted();

  return left <= 0
    ? t("No plays left")
    : t({
        description: "How many more times the learner can play an exam recording.",
        message: "{count, plural, one {# play left} other {# plays left}}",
        values: { count: left },
      });
}

function RecordingTime({
  children,
  elapsedMs,
  totalMs,
}: {
  children: React.ReactNode;
  elapsedMs: number;
  totalMs: number;
}) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-2xs flex flex-wrap justify-between gap-x-3 font-mono tabular-nums">
      <span>
        {t("{elapsed} of {total}", {
          elapsed: formatClock(elapsedMs),
          total: formatClock(totalMs),
        })}
      </span>
      {children}
    </p>
  );
}

/**
 * `plays` null is review: play, pause and replay freely. A play counts once its sound starts, so a
 * recording that fails to load loses none.
 */
export function ListeningPlayer({
  durationMs,
  onEnded,
  onInterrupted,
  onPlayed,
  played,
  plays,
  title,
  url,
}: {
  durationMs: number | null;
  onEnded?: () => void;
  onInterrupted?: () => void;
  onPlayed: () => void;
  played: number;
  plays: number | null;
  title: string | null;
  url: string;
}) {
  const t = useExtracted();
  const leftId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);
  const countedRef = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [totalMs, setTotalMs] = useState(durationMs ?? 0);
  const isReview = plays === null;
  const playsLeft = usePlaysLeft((plays ?? 0) - played);
  const isUsedUp = !isReview && played >= plays;

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  const play = async () => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    if (!isReview || audio.ended) {
      audio.currentTime = 0;
    }

    countedRef.current = false;
    setStatus("loading");

    try {
      await audio.play();
    } catch {
      setStatus("failed");
    }
  };

  const handlePlaying = () => {
    setStatus("playing");

    if (!isReview && !countedRef.current) {
      countedRef.current = true;
      onPlayed();
    }
  };

  const pause = () => {
    audioRef.current?.pause();
    setStatus("idle");
  };

  // A counted play that stops short of its end was cut off: the learner has no pause outside review.
  const handlePause = (event: React.SyntheticEvent<HTMLAudioElement>) => {
    if (isReview || event.currentTarget.ended || !countedRef.current) {
      return;
    }

    countedRef.current = false;
    setStatus("idle");
    onInterrupted?.();
  };

  const handleError = () => {
    setStatus("failed");

    if (!isReview && countedRef.current) {
      onInterrupted?.();
    }
  };

  const nextPlayLabel = played > 0 ? t("Play it again") : t("Play the recording");
  const playLabel = status === "playing" ? t("Playing") : nextPlayLabel;

  return (
    <section aria-label={t("Recording")} className={cn(SURFACE_CLASS, "flex flex-col gap-3 p-4")}>
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- The transcript shows after answering; a caption would give the answers away. */}
      <audio
        onEnded={() => {
          setStatus("idle");
          onEnded?.();
        }}
        onError={handleError}
        onLoadedMetadata={(event) => setTotalMs(event.currentTarget.duration * MS_PER_SECOND)}
        onPause={handlePause}
        onPlaying={handlePlaying}
        onTimeUpdate={(event) => setElapsedMs(event.currentTarget.currentTime * MS_PER_SECOND)}
        preload="auto"
        ref={audioRef}
        src={url}
      />

      <div className="flex items-center gap-3">
        {status === "playing" && isReview ? (
          <Button onClick={pause} size="icon-lg" type="button" variant="outline">
            <PauseIcon aria-hidden="true" />
            <span className="sr-only">{t("Pause")}</span>
          </Button>
        ) : (
          <Button
            aria-describedby={isReview ? undefined : leftId}
            busy={status === "loading"}
            disabled={isUsedUp || status === "playing"}
            focusableWhenDisabled
            icon={
              played > 0 && !isReview ? (
                <RotateCcwIcon aria-hidden="true" />
              ) : (
                <PlayIcon aria-hidden="true" />
              )
            }
            onClick={() => void play()}
            size="icon-lg"
            type="button"
          >
            <span className="sr-only">{playLabel}</span>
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

          <RecordingTime elapsedMs={elapsedMs} totalMs={totalMs}>
            {!isReview && <span id={leftId}>{playsLeft}</span>}
          </RecordingTime>
        </div>
      </div>

      {/* Said once the sound ends, never over the recording. */}
      <p aria-live="polite" className="sr-only">
        {!isReview && played > 0 && status === "idle" && playsLeft}
      </p>

      {status === "failed" && (
        <p className="text-muted-foreground text-sm" role="alert">
          {t("The recording didn’t load. Check your connection and try again.")}
        </p>
      )}
    </section>
  );
}
