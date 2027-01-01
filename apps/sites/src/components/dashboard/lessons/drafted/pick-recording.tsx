"use client";

import { RECORDING_LIMITS } from "@zoonk/core/brands/draft-asks/contract";
import {
  type ScreenRecording,
  canRecordScreen,
  recordScreen,
} from "@zoonk/editor/recording/record-screen";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { MonitorIcon, SquareIcon, VideoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";

const PLACE_CLASS =
  "bg-muted/30 hover:bg-muted/60 flex h-auto min-h-52 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-dashed px-6 py-10 text-center whitespace-normal shadow-none";

function VideoInput({
  capture,
  children,
  className,
  onFile,
}: {
  capture?: "environment";
  children: React.ReactNode;
  className?: string;
  onFile: (file: File) => void;
}) {
  return (
    <FileButton
      accept="video/*"
      capture={capture}
      className={className}
      onChange={(event) => {
        const [file] = event.target.files ?? [];

        if (file) {
          onFile(file);
        }

        // The same file can be picked again.
        event.target.value = "";
      }}
    >
      {children}
    </FileButton>
  );
}

export function PickRecording({ onFile }: { onFile: (file: File) => void }) {
  const t = useExtracted();
  const [isRecording, setIsRecording] = useState(false);
  const recording = useRef<ScreenRecording | null>(null);

  useEffect(() => () => recording.current?.stop(), []);

  async function record() {
    recording.current = await recordScreen({ longestMs: RECORDING_LIMITS.seconds * MS_PER_SECOND });

    if (recording.current) {
      setIsRecording(true);
      const file = await recording.current.done;
      setIsRecording(false);
      onFile(file);
    }
  }

  const how = (
    <span className="text-muted-foreground text-sm font-normal">
      {t("Do one thing with it, start to finish. Up to 3 minutes.")}
    </span>
  );

  if (isRecording) {
    return (
      <Button className={PLACE_CLASS} onClick={() => recording.current?.stop()} variant="outline">
        <SquareIcon aria-hidden="true" className="fill-destructive text-destructive mb-2 size-6" />
        <span className="text-base font-medium">
          {t({
            description: "[screen] Ends a recording of the screen.",
            id: "stopScreenRecording",
            message: "Stop recording",
          })}
        </span>
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {canRecordScreen() ? (
        <Button className={PLACE_CLASS} onClick={() => void record()} variant="outline">
          <MonitorIcon aria-hidden="true" className="text-muted-foreground mb-2 size-6" />
          <span className="text-base font-medium">{t("Record your screen")}</span>
          {how}
        </Button>
      ) : (
        <VideoInput capture="environment" className={PLACE_CLASS} onFile={onFile}>
          <VideoIcon aria-hidden="true" className="text-muted-foreground mb-2 size-6" />
          <span className="text-base font-medium">{t("Open the camera")}</span>
          {how}
        </VideoInput>
      )}
      <VideoInput onFile={onFile}>{t("Choose a video")}</VideoInput>
    </div>
  );
}
