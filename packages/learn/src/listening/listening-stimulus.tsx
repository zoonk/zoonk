"use client";

import { type ListeningSetView } from "@zoonk/core/library/listening/listening-set-view";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ListeningPlayer, type ServedPlays } from "./listening-player";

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
              <p>{keepSpacedMarks(turn.text)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** What the exam says about the part shows only in a mock: practice needs just the recording. */
export function ListeningStimulus({
  mock = null,
  set,
}: {
  mock?: ServedPlays | null;
  set: ListeningSetView;
}) {
  if (!set.audio) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      {mock && set.task && <p className="text-muted-foreground text-sm">{set.task}</p>}

      <ListeningPlayer
        durationMs={set.audio.durationMs}
        mock={mock}
        title={set.title}
        url={set.audio.url}
      />

      {set.transcript && <ListeningTranscript transcript={set.transcript} />}
    </div>
  );
}
