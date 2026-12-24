"use client";

import { CameraView } from "@/camera/camera-view";
import { useCamera } from "@/camera/use-camera";
import { SchoolLink } from "@/components/app/school-link";
import { getTestPath } from "@/lib/school-paths";
import { sendWaitingSheets } from "@/offline/waiting-sheets";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { buttonVariants } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { ScanPanel } from "./scan-panel";
import { SheetOverlay } from "./sheet-overlay";
import { usePile } from "./use-pile";
import { readPileFiles, useSheetReader } from "./use-sheet-reader";

const TRY_AGAIN_MS = 8000;

/** What was read with no line goes as soon as there is one. */
function useSendSheets() {
  useEffect(() => {
    const again = () => void sendWaitingSheets();
    const timer = setInterval(again, TRY_AGAIN_MS);
    globalThis.addEventListener("online", again);

    return () => {
      clearInterval(timer);
      globalThis.removeEventListener("online", again);
    };
  }, []);
}

/**
 * A pile of tests through the phone, one after another with no tapping. It stops only for a mark it isn't
 * sure of or a sheet with no name. No picture is kept or sent but what a student wrote in words.
 */
export function ScanScreen({ assignmentId, paper }: { assignmentId: string; paper: TestOnPaper }) {
  const t = useExtracted();
  const pile = usePile({ assignmentId, paper });
  const { asked, isAllRead, pagesOf } = pile;
  const toRead = useMemo(() => ({ pages: pagesOf, test: paper.number }), [pagesOf, paper.number]);
  const [files, setFiles] = useState<File[]>([]);
  const isReadingFile = files.length > 0;
  const isOn = asked === null && !isReadingFile && !isAllRead;
  const { retry, state, videoRef } = useCamera({ isOn });
  useSendSheets();

  const reading = useSheetReader({
    isOn: isOn && state === "live",
    onSeen: pile.onSeen,
    toRead,
    videoRef,
  });

  const onPage = useEffectEvent(pile.onStill);

  const onFileEnd = useEffectEvent(({ missed, pages }: { missed: number; pages: number }) => {
    setFiles([]);

    // A scanner takes the questions and the blank backs too, so only a file with no sheet at all is a mistake.
    if (missed === pages) {
      showErrorToast(t("There’s no sheet of this test in that file"));
    }
  });

  useEffect(() => {
    if (files.length > 0) {
      void readPileFiles({ files, onPage: (seen) => onPage(seen), toRead }).then((read) =>
        onFileEnd(read),
      );
    }
  }, [files, toRead]);

  return (
    <div
      className="bg-background flex h-dvh flex-col overflow-hidden landscape:flex-row"
      data-slot="scan"
    >
      <div className="relative min-h-0 min-w-0 flex-1">
        <CameraView
          className="size-full"
          label={t("The tests, through this phone’s camera")}
          onRetry={retry}
          state={isOn ? state : "live"}
          videoRef={videoRef}
        >
          {reading && <SheetOverlay layouts={paper.layouts} reading={reading} />}
        </CameraView>
        <SchoolLink
          aria-label={t("Close")}
          className={cn(
            buttonVariants({ size: "icon-lg", variant: "ghost" }),
            "absolute inset-s-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-black/55 text-white hover:bg-black/70 hover:text-white",
          )}
          href={getTestPath(assignmentId)}
        >
          <XIcon aria-hidden="true" />
        </SchoolLink>
      </div>
      <ScanPanel
        assignmentId={assignmentId}
        hasCamera={state === "asking" || state === "live"}
        isReadingFile={isReadingFile}
        onFiles={setFiles}
        pile={pile}
        students={paper.students}
      />
    </div>
  );
}
