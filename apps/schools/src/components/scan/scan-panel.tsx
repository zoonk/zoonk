"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTestPath } from "@/lib/school-paths";
import { getWaitingSheets, subscribeToSheets } from "@/offline/waiting-sheets";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useSyncExternalStore } from "react";
import { FileButton } from "./file-button";
import { ShownSheet, StrangerNote } from "./shown-sheet";
import { type Pile } from "./use-pile";

/** What the sheet in front of the camera said, or what to do before the first one. */
function NowRead({
  isWaiting,
  pile: { read, shown, stranger },
}: {
  /** The camera is on and nothing else is being read. */
  isWaiting: boolean;
  pile: Pile;
}) {
  const t = useExtracted();

  if (stranger) {
    return <StrangerNote stranger={stranger} />;
  }

  if (shown) {
    return <ShownSheet shown={shown} />;
  }

  return (
    isWaiting && (
      <p className="text-lg font-medium text-balance">
        {read.count > 0
          ? t("Hold the phone over the next test")
          : t("Hold the phone over the first test")}
      </p>
    )
  );
}

/** How much of the pile is read, and the way in for a school's scanner. */
function PileProgress({
  hasCamera,
  isReadingFile,
  onFiles,
  pile: { isAllRead, read },
}: {
  hasCamera: boolean;
  isReadingFile: boolean;
  onFiles: (files: File[]) => void;
  pile: Pile;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex min-w-40 flex-1 flex-col gap-2">
        <Meter className="h-2.5">
          <MeterFill className="bg-success" share={read.of > 0 ? read.count / read.of : 0} />
        </Meter>
        <span className="text-sm font-medium tabular-nums">
          {t({
            description: "How many of a class's paper tests were read, of all of them.",
            message: "{count, number} of {of, number} read",
            values: { count: read.count, of: read.of },
          })}
        </span>
      </div>
      {!isAllRead && (
        <FileButton hasWords={!hasCamera} isReading={isReadingFile} onFiles={onFiles} />
      )}
    </div>
  );
}

export function ScanPanel({
  assignmentId,
  onLeave,
  pile,
  ...progress
}: Omit<React.ComponentProps<typeof PileProgress>, "pile"> & {
  assignmentId: string;
  /** Asks about the pages still to read before any result. Null when there's none. */
  onLeave: (() => void) | null;
  pile: Pile;
}) {
  const t = useExtracted();
  const waiting = useSyncExternalStore(subscribeToSheets, getWaitingSheets, getWaitingSheets);
  const { asked, isAllRead, read, refused } = pile;

  // Somebody is away on most test days, so the way on doesn't wait for the last one.
  const words = <TaskActionLabel>{t("See how it went")}</TaskActionLabel>;
  const isMostRead = read.count >= read.of / 2 && read.count > 0;

  return (
    <div className="flex shrink-0 flex-col landscape:w-80 lg:landscape:w-96">
      <main
        aria-live="polite"
        className="mx-auto flex min-h-48 w-full max-w-xl flex-1 flex-col justify-end gap-5 px-5 pt-5 pb-5 landscape:justify-start"
      >
        <NowRead
          isWaiting={!isAllRead && progress.hasCamera && !progress.isReadingFile}
          pile={pile}
        />
        <PileProgress pile={pile} {...progress} />
        {waiting.length > 0 && !navigator.onLine && (
          <p className="text-muted-foreground text-sm">
            {t("Saved on this device. It sends when there’s internet.")}
          </p>
        )}
        {refused > 0 && (
          <p className="text-destructive-text text-sm" role="alert">
            {t(
              "{count, plural, one {# test wasn’t saved. Read it again.} other {# tests weren’t saved. Read them again.}}",
              { count: refused },
            )}
          </p>
        )}
      </main>
      {isMostRead && !asked && !progress.isReadingFile && (
        <TaskActionBar>
          <TaskActions>
            {onLeave ? (
              <EnterButton className="w-full" onClick={onLeave}>
                {words}
              </EnterButton>
            ) : (
              <EnterLink className="w-full" href={getTestPath(assignmentId)} link={SchoolLink}>
                {words}
              </EnterLink>
            )}
          </TaskActions>
        </TaskActionBar>
      )}
    </div>
  );
}
