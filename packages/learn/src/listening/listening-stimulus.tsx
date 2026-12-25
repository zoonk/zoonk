"use client";

import { type ListeningSetView } from "@zoonk/core/library/listening/listening-set-view";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ListeningPlayer } from "./listening-player";
import { useListeningPlays } from "./use-listening-plays";

/** `record` resolves false when the mock had no play left (another page used the last one). */
export type ServedPlays = { played: number; record: () => Promise<boolean> };

function ListeningTranscript({
  transcript,
}: {
  transcript: NonNullable<ListeningSetView["transcript"]>;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <section aria-label={t("Transcript")} className="flex flex-col gap-3">
      <Button
        aria-controls={contentId}
        aria-expanded={open}
        className="self-start"
        onClick={() => setOpen(!open)}
        size="sm"
        type="button"
        variant="outline"
      >
        {t("Transcript")}
        <FoldChevron inline />
      </Button>

      {open && (
        <ol className="flex flex-col gap-3 text-sm" id={contentId}>
          {transcript.map((turn, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Turns never move, and one speaker may say the same words twice.
            <li className="flex flex-col gap-0.5" key={index}>
              {transcript[index - 1]?.speaker !== turn.speaker && (
                <span className="font-medium">{turn.speaker}</span>
              )}
              <p>{turn.text}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function ListeningStimulus({
  playsKey,
  practice = false,
  served = null,
  set,
}: {
  playsKey: string;
  practice?: boolean;
  served?: ServedPlays | null;
  set: ListeningSetView;
}) {
  const local = useListeningPlays({ playsKey, restartOnce: practice });
  const { onEnded, onInterrupted, onPlayed } = local;
  const played = Math.max(local.played, served?.played ?? 0);

  const answered = set.transcript !== null;

  // A play the mock refused remounts the player, which stops its sound.
  const [refused, setRefused] = useState(0);

  if (!set.audio) {
    return null;
  }

  const handlePlayed = () => {
    onPlayed();

    void served?.record().then((allowed) => {
      if (!allowed) {
        setRefused((count) => count + 1);
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {set.task && <p className="text-muted-foreground text-sm">{set.task}</p>}

      <ListeningPlayer
        key={refused}
        durationMs={set.audio.durationMs}
        onEnded={onEnded}
        onInterrupted={onInterrupted}
        onPlayed={handlePlayed}
        played={played}
        plays={answered ? null : set.plays}
        title={set.title}
        url={set.audio.url}
      />

      {set.transcript && <ListeningTranscript transcript={set.transcript} />}
    </div>
  );
}
