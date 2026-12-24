"use client";

import { type FileAnswer } from "@zoonk/core/schools/work/assignment-content";
import { WORK_DOCUMENTS } from "@zoonk/core/schools/work/work-file-names";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { useCanRecord, useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { CameraIcon, MicIcon, PaperclipIcon, SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TILE_CLASS } from "./work-files";

const LONGEST_VOICE_MINUTES = 5;
const LONGEST_VOICE_MS = LONGEST_VOICE_MINUTES * MS_PER_MINUTE;

const ADD_CLASS = cn(
  TILE_CLASS,
  "border-input text-muted-foreground hover:bg-muted/50 has-focus-visible:border-ring has-focus-visible:ring-ring/50 focus-visible:ring-ring/50 w-full cursor-pointer border border-dashed outline-none focus-visible:ring-[3px] has-focus-visible:ring-[3px]",
);

function PickFile({
  accept,
  children,
  label,
  onPick,
}: React.PropsWithChildren<{ accept: string; label: string; onPick: (files: File[]) => void }>) {
  return (
    <li>
      <label className={ADD_CLASS}>
        {children}
        <span className="sr-only">{label}</span>
        <input
          accept={accept}
          className="sr-only"
          multiple
          onChange={({ target }) => {
            onPick([...(target.files ?? [])]);
            target.value = "";
          }}
          type="file"
        />
      </label>
    </li>
  );
}

function RecordVoice({ onPick }: { onPick: (files: File[]) => void }) {
  const t = useExtracted();

  const { elapsedMs, start, status, stop } = useVoiceRecorder({
    maxMs: LONGEST_VOICE_MS,
    onRecorded: ({ audio }) =>
      onPick([new File([audio], "voice", { type: audio.type || "audio/webm" })]),
  });

  const isRecording = status === "recording";

  return (
    <li>
      <button
        className={cn(ADD_CLASS, isRecording && "border-foreground text-foreground border-solid")}
        onClick={() => (isRecording ? stop() : void start())}
        type="button"
      >
        {isRecording ? (
          <>
            <SquareIcon aria-hidden="true" className="size-6 fill-current" />
            <span className="font-mono text-sm tabular-nums">{formatClock(elapsedMs)}</span>
          </>
        ) : (
          <MicIcon aria-hidden="true" className="size-6" />
        )}
        <span className="sr-only">
          {isRecording ? t("Stop recording") : t("Record your voice")}
        </span>
        {status === "denied" && (
          <span className="px-3 text-center text-sm" role="alert">
            {t("The microphone is off for this page")}
          </span>
        )}
      </button>
    </li>
  );
}

/** One tile for each way the teacher asked for, the last ones in the row of what's already in. */
export function AddWorkFile({
  accepts,
  onPick,
  pending,
}: {
  accepts: readonly FileAnswer[];
  onPick: (files: File[]) => void;
  /** Files still on their way. */
  pending: number;
}) {
  const t = useExtracted();
  const canRecord = useCanRecord();

  return (
    <>
      {Array.from({ length: pending }, (_, index) => (
        <li className={cn(TILE_CLASS, "bg-muted")} key={index}>
          <Spinner />
        </li>
      ))}
      {accepts.includes("photo") && (
        <PickFile accept="image/*" label={t("Add a photo")} onPick={onPick}>
          <CameraIcon aria-hidden="true" className="size-6" />
        </PickFile>
      )}
      {accepts.includes("voice") && canRecord && <RecordVoice onPick={onPick} />}
      {accepts.includes("file") && (
        <PickFile accept={`${WORK_DOCUMENTS},image/*`} label={t("Add a file")} onPick={onPick}>
          <PaperclipIcon aria-hidden="true" className="size-6" />
        </PickFile>
      )}
    </>
  );
}
