"use client";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useAudioKey } from "@zoonk/ui/hooks/use-keyboard";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { formatClock } from "../_utils/clock";
import { useAppLocale } from "../_utils/locale";
import { SpeechStatusIcon, useSpeechActionLabel } from "./speech-parts";
import { type PlaybackTime } from "./speech-player-provider";
import { type SpokenAudioState, useSpokenAudio } from "./use-spoken-audio";
import { type Recording } from "./use-voice-recorder";

function MessageLine({
  lengthMs,
  played,
}: {
  lengthMs: number | null;
  played: PlaybackTime | null;
}) {
  return (
    <>
      <Meter className="h-1 min-w-0 flex-1 rounded-xs">
        <MeterFill
          className="rounded-xs transition-[width] duration-200 ease-linear motion-reduce:transition-none"
          share={played && played.totalMs > 0 ? played.elapsedMs / played.totalMs : 0}
        />
      </Meter>

      {/* The length's room is kept while it isn't known yet, so the line never jumps. */}
      <span className="text-muted-foreground min-w-[4ch] text-end font-mono text-xs tabular-nums">
        {lengthMs !== null && formatClock(lengthMs)}
      </span>
    </>
  );
}

export function RecordingPlayer({
  label,
  lengthMs,
  pending,
  state,
  time,
  toggle,
}: {
  label: string;
  lengthMs: number | null;
  pending?: string;
  state: SpokenAudioState;
  time: PlaybackTime | null;
  toggle: () => void;
}) {
  const audioKey = useAudioKey(() => (pending ? false : toggle()));

  return (
    <div className="flex min-h-11 items-center gap-3">
      <Button
        aria-busy={state.status === "loading" || Boolean(pending)}
        disabled={Boolean(pending)}
        focusableWhenDisabled
        onClick={toggle}
        size="icon-lg"
        type="button"
        {...audioKey}
      >
        {pending ? (
          <Spinner aria-hidden="true" />
        ) : (
          <SpeechStatusIcon idle={<PlayIcon aria-hidden="true" />} state={state} />
        )}
        <span className="sr-only">{label}</span>
      </Button>

      {pending ? (
        <p className="text-muted-foreground min-w-0 flex-1 text-sm" role="status">
          {pending}
        </p>
      ) : (
        <MessageLine lengthMs={lengthMs} played={state.status === "playing" ? time : null} />
      )}
    </div>
  );
}

/**
 * `playsAfter`: the same line said well, which plays once with the take right after it, so the learner
 * hears the two together. Null plays the take alone, and without it nothing plays until it's asked for.
 */
export function TakePlayer({ playsAfter, take }: { playsAfter?: string | null; take: Recording }) {
  const t = useExtracted();
  const { cancel, speak, state } = useSpokenAudio(useAppLocale());
  const [time, setTime] = useState<PlaybackTime | null>(null);
  const label = useSpeechActionLabel(state, t("Play the recording"));
  const source = useRef<string | null>(null);

  const playBoth = useEffectEvent((url: string) => {
    if (playsAfter !== undefined) {
      speak({
        segments: [playsAfter, url].flatMap((audioUrl) =>
          audioUrl ? [{ audioUrl, text: null }] : [],
        ),
      });
    }
  });

  useEffect(() => {
    const url = URL.createObjectURL(take.audio);
    source.current = url;
    playBoth(url);

    return () => {
      cancel();
      URL.revokeObjectURL(url);
      source.current = null;
    };
  }, [cancel, take.audio]);

  function toggle() {
    if (state.status === "playing" || state.status === "loading") {
      cancel();
      return;
    }

    if (!source.current) {
      return;
    }

    setTime(null);
    speak({ onTime: setTime, segments: [{ audioUrl: source.current, text: null }] });
  }

  return (
    <RecordingPlayer
      label={label}
      lengthMs={take.durationMs}
      state={state}
      time={time}
      toggle={toggle}
    />
  );
}
