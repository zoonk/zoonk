"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createOnDemandContent } from "../_components/on-demand-content";
import { SheetHeader } from "../_components/sheet-header";
import { SURFACE_CLASS } from "../_components/surface";
import { TASK_MAIN_ACTION_CLASS } from "../_components/task-action-class";
import { useReadyLessons } from "./ready-lessons-context";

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
 * The lessons anyone can play now, with search: a sheet on a phone, a dialog on a computer. Opened by
 * `children`, its one trigger; nothing where no lesson is ready in the learner's language.
 */
function ReadyLessonsSheet({ children }: { children: React.ReactElement }) {
  const t = useExtracted();
  const title = useTryLessonWords();
  const lessons = useReadyLessons();

  if (!lessons) {
    return null;
  }

  return (
    <Drawer>
      <DrawerTrigger
        onFocus={preloadLessons}
        onPointerDown={preloadLessons}
        onPointerEnter={preloadLessons}
        render={children}
      />

      <DrawerPopup opensOnField={false}>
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

        <LessonList
          fallback={
            <div className="grid min-h-[50dvh] place-items-center">
              <Spinner aria-label={t("Loading")} />
            </div>
          }
          render={({ ReadyLessonList }) => <ReadyLessonList {...lessons} />}
        />
      </DrawerPopup>
    </Drawer>
  );
}

/** The start page's way to play before any goal: one row between the goal's box and the examples. */
export function TryLessonRow({ className }: { className?: string }) {
  const title = useTryLessonWords();

  return (
    <ReadyLessonsSheet>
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
    </ReadyLessonsSheet>
  );
}

/** A wait's one way out: a lesson that's ready, played while the learner's own is written. */
export function PlayLessonNowButton() {
  const t = useExtracted();

  return (
    <ReadyLessonsSheet>
      <Button
        className={TASK_MAIN_ACTION_CLASS}
        icon={<PlayIcon aria-hidden="true" />}
        size="xl"
        variant="outline"
      >
        {t({
          description:
            "Opens a list of lessons that are already written, to play one while the learner's own first lesson is still being written.",
          message: "Play a lesson now",
        })}
      </Button>
    </ReadyLessonsSheet>
  );
}
