"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { COPY } from "./copy";
import { SPEAKER_ITEMS, SPEAKER_TIMES } from "./speaker-run";

const CREDITS =
  "Recordings: GuitarSet, TinySOL, vocadito and LibriSpeech (CC BY 4.0); Karoryfer, Versilian and Freepats samples (CC0).";

/** Plays the laptop test's sounds in order; the phone follows by its own clock from the first one. */
export function ListeningSoundsPage({ src }: { src: string }) {
  const [seconds, setSeconds] = useState(0);
  const since = seconds - SPEAKER_TIMES.start;
  const next = SPEAKER_ITEMS.findIndex((item) => item.at > since);
  const current = (next === -1 ? SPEAKER_ITEMS.length : next) - 1;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold text-balance">{COPY.soundsTitle}</h1>
      <p className="text-muted-foreground">{COPY.soundsHint}</p>

      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Single notes and chords have no words to caption; the list below names each one. */}
      <audio
        aria-label={COPY.soundsTitle}
        className="w-full"
        controls
        onTimeUpdate={(event) => setSeconds(event.currentTarget.currentTime)}
        preload="auto"
        src={src}
      />

      <ol className="divide-y text-sm">
        {SPEAKER_ITEMS.map((item, index) => (
          <li
            className={cn(
              "flex justify-between gap-3 py-1.5",
              index === current ? "font-medium" : "text-muted-foreground",
            )}
            key={item.at}
          >
            {item.sound}
            <span>{item.truth}</span>
          </li>
        ))}
      </ol>

      <p className="text-muted-foreground text-xs">{CREDITS}</p>
    </main>
  );
}
