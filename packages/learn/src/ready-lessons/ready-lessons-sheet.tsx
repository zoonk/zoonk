"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
  createDrawerHandle,
} from "@zoonk/ui/components/drawer";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { createOnDemandContent } from "../_components/on-demand-content";
import { SheetHeader } from "../_components/sheet-header";
import { SURFACE_CLASS } from "../_components/surface";
import { TASK_MAIN_ACTION_CLASS } from "../_components/task-action-class";
import { getTaskMainAction } from "../_utils/task-focus";
import { usePageVisit } from "../_utils/use-page-visit";
import {
  ReadyLessonsContext,
  type ReadyLessonsOffer,
  type ReadyLessonsSheetControl,
  useReadyLessons,
} from "./ready-lessons-context";

const lessonList = createOnDemand(() => import("./ready-lesson-list"));

const LessonList = createOnDemandContent(lessonList);

function preloadLessons() {
  void lessonList.load();
}

/** "Try a lesson" names the same thing everywhere: a row, a sheet and a lesson's end. */
function useTryLessonWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Over a list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course.",
    message: "Try a lesson",
  });
}

/**
 * The lessons anyone can play now, with search: a sheet on a phone, a dialog on a computer. It shows
 * what it was opened with, since a wait that ends takes both its button and its lessons away.
 */
function ReadyLessonsSheet({ handle, opener }: ReadyLessonsSheetControl) {
  const t = useExtracted();
  const title = useTryLessonWords();
  // Back from a lesson picked here returns to the page, not to the list.
  const { visit } = usePageVisit();

  return (
    <Drawer handle={handle} key={visit}>
      {({ payload: offer }) => (
        <DrawerPopup
          // Its wait can end under it, so closing goes to what took the opener's place, such as Start.
          finalFocus={() => opener.current ?? getTaskMainAction() ?? true}
          opensOnField={false}
        >
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>
              {t({
                description:
                  "Under the title of a list of real lessons that are already written, so they open at once.",
                message: "These lessons are ready to play now, no waiting.",
              })}
            </DrawerDescription>
          </SheetHeader>

          {offer && (
            <LessonList
              fallback={
                <div className="grid min-h-[50dvh] place-items-center">
                  <Spinner aria-label={t("Loading")} />
                </div>
              }
              render={({ ReadyLessonList }) => <ReadyLessonList {...offer} />}
            />
          )}
        </DrawerPopup>
      )}
    </Drawer>
  );
}

/**
 * The lessons a page offers to play now. It holds their sheet, so put it around everything the page
 * can turn into: the sheet stays open when the wait it was opened from ends.
 */
export function ReadyLessonsProvider({
  children,
  ...offer
}: ReadyLessonsOffer & { children: React.ReactNode }) {
  const handle = useFirstValue(() => createDrawerHandle<ReadyLessonsOffer>());
  const opener = useRef<HTMLButtonElement>(null);

  return (
    <ReadyLessonsContext value={{ ...offer, sheet: { handle, opener } }}>
      {children}
      <ReadyLessonsSheet handle={handle} opener={opener} />
    </ReadyLessonsContext>
  );
}

/** Makes `children` open the lessons; nothing where none is ready in the learner's language. */
function ReadyLessonsTrigger({ children }: { children: React.ReactElement }) {
  const lessons = useReadyLessons();

  if (!lessons) {
    return null;
  }

  const { sheet, ...offer } = lessons;

  return (
    <DrawerTrigger
      handle={sheet.handle}
      onFocus={preloadLessons}
      onPointerDown={preloadLessons}
      onPointerEnter={preloadLessons}
      payload={offer}
      ref={sheet.opener}
      render={children}
    />
  );
}

/** The start page's way to play before any goal: one row between the goal's box and the examples. */
export function TryLessonRow({ className }: { className?: string }) {
  const title = useTryLessonWords();

  return (
    <ReadyLessonsTrigger>
      <button
        className={cn(
          SURFACE_CLASS,
          "press hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full items-center gap-3 p-3 text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
          className,
        )}
        data-slot="try-lesson-row"
        type="button"
      >
        <span
          aria-hidden="true"
          className="border-border flex size-9 shrink-0 items-center justify-center rounded-full border"
        >
          <PlayIcon className="size-4" />
        </span>
        <span className="flex-1 text-base font-medium">{title}</span>
        <RowChevron />
      </button>
    </ReadyLessonsTrigger>
  );
}

function usePlayLessonNowWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Opens a list of lessons that are already written, to play one while the learner's own first lesson is still being written.",
    message: "Play a lesson now",
  });
}

/** A wait's one way out: a lesson that's ready, played while the learner's own is written. */
export function PlayLessonNowButton() {
  const label = usePlayLessonNowWords();

  return (
    <ReadyLessonsTrigger>
      <Button
        className={TASK_MAIN_ACTION_CLASS}
        icon={<PlayIcon aria-hidden="true" />}
        size="xl"
        variant="outline"
      >
        {label}
      </Button>
    </ReadyLessonsTrigger>
  );
}

/** Beside a main action: what a guest can still play while their own lesson needs an account. */
export function PlayLessonNowAction() {
  const label = usePlayLessonNowWords();

  return (
    <ReadyLessonsTrigger>
      <QuietAction icon={<PlayIcon aria-hidden="true" />}>{label}</QuietAction>
    </ReadyLessonsTrigger>
  );
}
