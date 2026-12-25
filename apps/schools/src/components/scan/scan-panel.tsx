"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTestPath } from "@/lib/school-paths";
import { getWaitingSheets, subscribeToSheets } from "@/offline/waiting-sheets";
import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { FileXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSyncExternalStore } from "react";
import { AskBlank, AskOwner, AskRow } from "./ask-person";
import { FileButton } from "./file-button";
import { ShownSheet, StrangerNote } from "./shown-sheet";
import { type Pile } from "./use-pile";

/** What the sheet in front of the camera said, or what a person has to say about it. */
function NowRead({
  isWaiting,
  pile,
  students,
}: {
  /** The camera is on and nothing else is being read. */
  isWaiting: boolean;
  pile: Pile;
  students: TestPile["students"];
}) {
  const t = useExtracted();
  const { asked, read, shown, stranger, unread } = pile;

  if (asked && !asked.enrollmentId) {
    return (
      <AskOwner
        nameStrip={asked.read.nameStrip}
        onForget={pile.onForget}
        onOwner={pile.onOwner}
        students={unread}
      />
    );
  }

  const [doubt] = asked?.doubts ?? [];
  const owner = students.find(({ enrollmentId }) => enrollmentId === asked?.enrollmentId);

  if (asked?.isBlank) {
    return (
      <AskBlank name={owner?.name.full ?? ""} onBlank={pile.onBlank} onLeaveOut={pile.onLeaveOut} />
    );
  }

  if (asked && doubt) {
    return (
      <AskRow
        doubt={doubt}
        key={doubt.number}
        name={owner?.name.short}
        onForget={pile.onForget}
        onRow={pile.onRow}
      />
    );
  }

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

/** Whose test isn't whole yet. A page left at the bottom of a bag is found now, or never. */
function MissingPages({ missing }: { missing: Pile["missing"] }) {
  const t = useExtracted();

  return (
    missing.length > 0 && (
      <ul className="flex max-h-24 flex-col gap-1 overflow-y-auto text-sm">
        {missing.flatMap(({ name, pages, sheet }) =>
          pages.map((page) => (
            <li className="flex items-center gap-2" key={`${sheet}:${page}`}>
              <FileXIcon aria-hidden="true" className="text-warning-text size-4 shrink-0" />
              {t("{name}: page {page, number} is missing", { name: name.full, page })}
            </li>
          )),
        )}
      </ul>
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
        <Meter className="h-2">
          <MeterFill className="bg-success" share={read.of > 0 ? read.count / read.of : 0} />
        </Meter>
        <span className="text-muted-foreground flex justify-between font-mono text-sm tabular-nums">
          <span>{t("{count, number} read", { count: read.count })}</span>
          <span>{read.of}</span>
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
  pile,
  students,
  ...progress
}: Omit<React.ComponentProps<typeof PileProgress>, "pile"> & {
  assignmentId: string;
  pile: Pile;
  students: TestPile["students"];
}) {
  const t = useExtracted();
  const waiting = useSyncExternalStore(subscribeToSheets, getWaitingSheets, getWaitingSheets);
  const { asked, isAllRead, read, refused } = pile;

  // Somebody is away on most test days, so the way on doesn't wait for the last one.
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
          students={students}
        />
        {!asked && <MissingPages missing={pile.missing} />}
        {!asked && <PileProgress pile={pile} {...progress} />}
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
            <EnterLink className="w-full" href={getTestPath(assignmentId)} link={SchoolLink}>
              <TaskActionLabel>{t("See how it went")}</TaskActionLabel>
            </EnterLink>
          </TaskActions>
        </TaskActionBar>
      )}
    </div>
  );
}
