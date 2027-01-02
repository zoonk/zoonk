"use client";

import { RecordButton } from "@zoonk/learn/speech/record-button";
import { RecordCue } from "@zoonk/learn/speech/record-cue";
import { useRecordNote } from "@zoonk/learn/speech/record-note";
import { TakePlayer } from "@zoonk/learn/speech/recording-player";
import { Button } from "@zoonk/ui/components/button";
import { MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Take, useMicrophoneLine } from "./use-take";

/**
 * A line said where nobody could listen: their voice plays right after `line`, as often as they like, and
 * never leaves the device. Nothing says whether it was right, since only their own ear judged it.
 */
export function HearYourself({
  line,
  take: { isRecording, micProblem, recorder, recording, startRecording },
}: {
  /** The recording of the line, when it has one. */
  line: string | null;
  take: Take;
}) {
  const t = useExtracted();

  const note = useRecordNote({
    recording: isRecording,
    unavailable: useMicrophoneLine(micProblem),
  });

  if (isRecording) {
    return (
      <div className="flex flex-col gap-3">
        <RecordCue recorder={recorder} />
        <RecordButton
          busy={recorder.status === "acquiring"}
          className="self-start"
          elapsedMs={recorder.elapsedMs}
          onStart={() => void startRecording()}
          onStop={recorder.stop}
          recording={recorder.status === "recording"}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {recording && (
          <div className="min-w-0 flex-1">
            <TakePlayer playsAfter={line} take={recording} />
          </div>
        )}
        <Button
          aria-label={t("Say it again")}
          className="size-11"
          onClick={() => void startRecording()}
          size="icon"
          type="button"
          variant="outline"
        >
          <MicIcon aria-hidden="true" />
        </Button>
      </div>
      <div aria-live="polite" className="text-sm empty:hidden">
        {note}
      </div>
    </div>
  );
}
