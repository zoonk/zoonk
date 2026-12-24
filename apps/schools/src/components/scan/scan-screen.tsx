"use client";

import { CameraView } from "@/camera/camera-view";
import { useCamera } from "@/camera/use-camera";
import { SchoolLink } from "@/components/app/school-link";
import { getTestPath } from "@/lib/school-paths";
import { type Doubt } from "@/lib/tests/pile";
import { getWaitingSheets, sendWaitingSheets, subscribeToSheets } from "@/offline/waiting-sheets";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { FileUpIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SheetOverlay } from "./sheet-overlay";
import { type Shown, type Stranger, usePile } from "./use-pile";
import { readPileFiles, useSheetReader } from "./use-sheet-reader";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const TRY_AGAIN_MS = 8000;
const NO_SHEETS: readonly never[] = [];

/** One row nobody could be sure of: the piece of paper, and what it says. */
function AskRow({
  doubt: { bubbles, number, piece },
  name,
  onForget,
  onRow,
}: {
  doubt: Doubt;
  name: string | undefined;
  onForget: () => void;
  onRow: (row: { choice: number | null; number: number }) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-lg font-medium">
          {t("Question {number, number}: which one is it?", { number })}
        </h1>
        <span className="text-muted-foreground shrink-0 text-sm">{name}</span>
      </div>
      {piece && (
        // oxlint-disable-next-line next/no-img-element -- A piece of paper this phone just cut out, which never leaves it.
        <img
          alt={t("The row on the paper")}
          className="ring-border h-20 w-full rounded-xl bg-white object-contain ring-1 ring-inset"
          src={piece}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {LETTERS.slice(0, bubbles).map((letter, choice) => (
          <Button
            className="h-12 min-w-12 flex-1 text-base"
            key={letter}
            onClick={() => onRow({ choice, number })}
            variant="outline"
          >
            {letter}
          </Button>
        ))}
        <Button
          className="h-12 flex-1 text-base"
          onClick={() => onRow({ choice: null, number })}
          variant="outline"
        >
          {t({ description: "A question a student didn't answer.", message: "Blank" })}
        </Button>
      </div>
      <Button className="self-start" onClick={onForget} variant="ghost">
        {t("Read this sheet again")}
      </Button>
    </div>
  );
}

/** A sheet printed with no name on it, or a name the class doesn't have anymore. */
function AskOwner({
  onForget,
  onOwner,
  students,
}: {
  onForget: () => void;
  onOwner: (enrollmentId: string) => void;
  students: TestOnPaper["students"];
}) {
  const t = useExtracted();

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <h1 className="text-lg font-medium">{t("Whose test is this?")}</h1>
      <div
        aria-label={t("Students")}
        className="flex max-h-48 flex-wrap gap-2 overflow-y-auto landscape:max-h-none"
        role="group"
      >
        {students.map(({ enrollmentId, name }) => (
          <Toggle
            key={enrollmentId}
            onPressedChange={() => onOwner(enrollmentId)}
            pressed={false}
            size="lg"
            variant="outline"
          >
            {name.short}
          </Toggle>
        ))}
      </div>
      <Button className="self-start" onClick={onForget} variant="ghost">
        {t("Skip this sheet")}
      </Button>
    </div>
  );
}

function ShownSheet({ shown: { isAgain, name, pages, score, waiting } }: { shown: Shown }) {
  const t = useExtracted();
  const isWhole = pages.read === pages.of;

  const note = [
    isAgain && t("Already read"),
    !isWhole && t("Page {read, number} of {of, number}", { of: pages.of, read: pages.read }),
    isWhole &&
      waiting > 0 &&
      t("{count, plural, one {# written answer to check} other {# written answers to check}}", {
        count: waiting,
      }),
  ].filter(Boolean);

  return (
    <div className="flex items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-lg font-medium">{name.full}</span>
        {score && (
          <BigQuantity>
            {t({
              description: "A student's points in a test, of how many there were.",
              message: "{got, number} of {of, number}",
              values: { got: score.got, of: score.of },
            })}
          </BigQuantity>
        )}
        {note.length > 0 && (
          <span className="text-muted-foreground text-sm">{note.join(" · ")}</span>
        )}
      </div>
      {isWhole && <DoneMark className="size-7 shrink-0" />}
    </div>
  );
}

function StrangerNote({ stranger }: { stranger: Stranger }) {
  const t = useExtracted();

  const words = {
    notInClass: () => t("This sheet isn’t from this class"),
    otherTest: ({ className, title }: Extract<Stranger, { kind: "otherTest" }>) =>
      t({
        description: "A sheet from another test. {title} is its name and {name} its class.",
        message: "This one is from “{title}”, {name}",
        values: { name: className, title },
      }),
    unknownTest: () => t("This sheet is from another test"),
  };

  return (
    <p className="text-lg font-medium text-balance">
      {stranger.kind === "otherTest" ? words.otherTest(stranger) : words[stranger.kind]()}
    </p>
  );
}

/** What a scanner made of the pile, for a school that has one. */
function FileButton({
  isReading,
  onFiles,
}: {
  isReading: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        accept="application/pdf,image/*"
        className="hidden"
        multiple
        onChange={({ target }) => {
          onFiles([...(target.files ?? [])]);
          target.value = "";
        }}
        ref={input}
        type="file"
      />
      <Button
        aria-label={t("Read a file from a scanner")}
        busy={isReading}
        onClick={() => input.current?.click()}
        size="icon-lg"
        variant="outline"
      >
        <FileUpIcon aria-hidden="true" />
      </Button>
    </>
  );
}

/**
 * A pile of tests through the phone, one after another with no tapping. It stops only for a mark it isn't
 * sure of or a sheet with no name. No picture is kept or sent but what a student wrote in words.
 */
export function ScanScreen({ assignmentId, paper }: { assignmentId: string; paper: TestOnPaper }) {
  const t = useExtracted();
  const pile = usePile({ assignmentId, paper });
  const { asked, pagesOf, read, shown, stranger, unread } = pile;
  const toRead = useMemo(() => ({ pages: pagesOf, test: paper.number }), [pagesOf, paper.number]);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const isAllRead = read.count === read.of;
  const isOn = asked === null && !isReadingFile && !isAllRead;
  const { retry, state, videoRef } = useCamera({ isOn });
  const waiting = useSyncExternalStore(subscribeToSheets, getWaitingSheets, () => NO_SHEETS);

  const reading = useSheetReader({
    isOn: isOn && state === "live",
    onSeen: pile.onSeen,
    toRead,
    videoRef,
  });

  useEffect(() => {
    const again = () => void sendWaitingSheets();
    const timer = setInterval(again, TRY_AGAIN_MS);
    globalThis.addEventListener("online", again);

    return () => {
      clearInterval(timer);
      globalThis.removeEventListener("online", again);
    };
  }, []);

  const onStill = useRef(pile.onStill);

  useEffect(() => {
    onStill.current = pile.onStill;
  });

  const openFiles = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }

    setIsReadingFile(true);

    const { missed } = await readPileFiles({
      files,
      onPage: (seen) => onStill.current(seen),
      toRead,
    });

    setIsReadingFile(false);

    if (missed > 0) {
      showErrorToast(
        t("{count, plural, one {# page had} other {# pages had}} no sheet of this test on it", {
          count: missed,
        }),
      );
    }
  };

  const owner = paper.students.find(({ enrollmentId }) => enrollmentId === asked?.enrollmentId);
  const [doubt] = asked?.doubts ?? [];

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
      <div className="flex shrink-0 flex-col landscape:w-80 lg:landscape:w-96">
        <main
          aria-live="polite"
          className="mx-auto flex min-h-44 w-full max-w-xl flex-1 flex-col justify-end gap-5 px-5 pt-5 pb-5 landscape:justify-start"
        >
          {asked && !asked.enrollmentId && (
            <AskOwner onForget={pile.onForget} onOwner={pile.onOwner} students={unread} />
          )}
          {asked?.enrollmentId && doubt && (
            <AskRow
              doubt={doubt}
              key={doubt.number}
              name={owner?.name.short}
              onForget={pile.onForget}
              onRow={pile.onRow}
            />
          )}
          {!asked && stranger && <StrangerNote stranger={stranger} />}
          {!asked && !stranger && shown && <ShownSheet shown={shown} />}
          {!asked && !stranger && !shown && !isAllRead && (
            <p className="text-lg font-medium text-balance">
              {t("Hold the phone over the first test")}
            </p>
          )}
          {!asked && (
            <div className="flex items-center gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Meter className="h-2">
                  <MeterFill
                    className="bg-success"
                    share={read.of > 0 ? read.count / read.of : 0}
                  />
                </Meter>
                <span className="text-muted-foreground flex justify-between font-mono text-sm tabular-nums">
                  <span>{t("{count, number} read", { count: read.count })}</span>
                  <span>{read.of}</span>
                </span>
              </div>
              {!isAllRead && (
                <FileButton isReading={isReadingFile} onFiles={(files) => void openFiles(files)} />
              )}
            </div>
          )}
          {waiting.length > 0 && !navigator.onLine && (
            <p className="text-muted-foreground text-sm">
              {t("Saved on this phone. It sends when there’s internet.")}
            </p>
          )}
          {pile.refused > 0 && (
            <p className="text-destructive-text text-sm" role="alert">
              {t(
                "{count, plural, one {# test wasn’t saved} other {# tests weren’t saved}}. Read them again.",
                { count: pile.refused },
              )}
            </p>
          )}
        </main>
        {isAllRead && !asked && (
          <TaskActionBar>
            <TaskActions>
              <EnterLink className="w-full" href={getTestPath(assignmentId)} link={SchoolLink}>
                <TaskActionLabel>{t("See how it went")}</TaskActionLabel>
              </EnterLink>
            </TaskActions>
          </TaskActionBar>
        )}
      </div>
    </div>
  );
}
