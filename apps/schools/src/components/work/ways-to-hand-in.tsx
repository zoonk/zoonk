"use client";

import { type FileAnswer } from "@zoonk/core/schools/work/file-answers";
import { WORK_DOCUMENTS } from "@zoonk/core/schools/work/work-file-names";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { useCanRecord, useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { Door, Doors } from "../look/doors";

const LONGEST_VOICE_MINUTES = 5;
const LONGEST_VOICE_MS = LONGEST_VOICE_MINUTES * MS_PER_MINUTE;

/** One row, each a short word under its picture, and as wide as a third of it even when it's alone. */
const A_ROW = 3;

type Pick = (files: File[]) => void;

/** What a door opens. It stands after the doors, which are a list. */
function FilePicker({
  accept,
  onPick,
  ref,
}: {
  accept: string;
  onPick: Pick;
  ref: React.Ref<HTMLInputElement>;
}) {
  return (
    <input
      accept={accept}
      className="hidden"
      multiple
      onChange={({ target }) => {
        onPick([...(target.files ?? [])]);
        target.value = "";
      }}
      ref={ref}
      type="file"
    />
  );
}

function VoiceDoor({ onPick }: { onPick: Pick }) {
  const t = useExtracted();

  const { elapsedMs, start, status, stop } = useVoiceRecorder({
    maxMs: LONGEST_VOICE_MS,
    onRecorded: ({ audio }) =>
      onPick([new File([audio], "voice", { type: audio.type || "audio/webm" })]),
  });

  if (status === "recording") {
    return (
      <Door
        art={<SquareIcon aria-hidden="true" className="size-[45%] fill-current" />}
        open={{ onClick: stop }}
        title={t({
          description: "[voice] Ends a recording of somebody's voice.",
          message: "Stop recording",
        })}
      >
        <span className="font-mono tabular-nums">{formatClock(elapsedMs)}</span>
      </Door>
    );
  }

  return (
    <Door
      kind="readAloud"
      open={{ onClick: () => void start() }}
      title={t({
        description: "[noun] A student records their voice to hand it in.",
        message: "Voice",
      })}
    >
      {status === "denied" && <span role="alert">{t("The microphone is off for this page")}</span>}
    </Door>
  );
}

/** One picture for each way the teacher asked for. */
export function WaysToHandIn({
  accepts,
  onPick,
  onWrite,
}: {
  accepts: readonly FileAnswer[];
  onPick: Pick;
  /** Left out once there's a box to write in. */
  onWrite?: () => void;
}) {
  const t = useExtracted();
  const canRecord = useCanRecord();
  const photos = useRef<HTMLInputElement>(null);
  const documents = useRef<HTMLInputElement>(null);

  return (
    <div className="max-w-column">
      <Doors
        style={{
          gridTemplateColumns: `repeat(${Math.max(A_ROW, accepts.length)}, minmax(0, 1fr))`,
        }}
      >
        {accepts.includes("photo") && (
          <Door
            kind="file"
            open={{ onClick: () => photos.current?.click() }}
            title={t({
              description: "[noun] A student takes a photo of what they did to hand it in.",
              message: "Photo",
            })}
          />
        )}
        {accepts.includes("voice") && canRecord && <VoiceDoor onPick={onPick} />}
        {onWrite && (
          <Door
            kind="writing"
            open={{ onClick: onWrite }}
            title={t({
              description: "A student writes their answer here to hand it in.",
              message: "Write",
            })}
          />
        )}
        {accepts.includes("file") && (
          <Door
            kind="worksheet"
            open={{ onClick: () => documents.current?.click() }}
            title={t({
              description: "[noun] A student picks a file from their device to hand it in.",
              message: "File",
            })}
          />
        )}
      </Doors>
      <FilePicker accept="image/*" onPick={onPick} ref={photos} />
      <FilePicker accept={`${WORK_DOCUMENTS},image/*`} onPick={onPick} ref={documents} />
    </div>
  );
}
