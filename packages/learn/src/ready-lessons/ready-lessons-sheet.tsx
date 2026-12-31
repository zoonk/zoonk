"use client";

import { type Allowance } from "@zoonk/core/entitlements/contract";
import { BusyContent, Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
  createDrawerHandle,
} from "@zoonk/ui/components/drawer";
import { QUIET_ACTION_LINK_CLASS, QuietAction } from "@zoonk/ui/components/quiet-action";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { HelpLimitNotice, LessonLimitNotice, needsAccount } from "../_components/help-limit-notice";
import { AllowanceCells } from "../_components/limit-row";
import { useLeftWords } from "../_components/limit-row-words";
import { createOnDemandContent } from "../_components/on-demand-content";
import { ProgressRing } from "../_components/progress-ring";
import { SheetHeader } from "../_components/sheet-header";
import { SURFACE_CLASS } from "../_components/surface";
import { TASK_MAIN_ACTION_CLASS } from "../_components/task-action-class";
import { useFormatProgressShare } from "../_utils/percent";
import { getTaskMainAction } from "../_utils/task-focus";
import { usePageVisit } from "../_utils/use-page-visit";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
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
  const lessons = useReadyLessons();
  // Back from a lesson picked here returns to the page, not to the list. It closes too once a start
  // made elsewhere, such as in another tab, was the learner's last.
  const { visit } = usePageVisit();

  return (
    <Drawer handle={handle} key={lessons?.limit ? "limit" : visit}>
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

/** As thin as the plain play mark's line, once drawn at its size. */
const RING_STROKE = 6;

const ROW_CLASS = cn(
  SURFACE_CLASS,
  "press hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full items-center gap-3 p-3 text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
);

function RowContent({
  children,
  end,
  share,
}: {
  children: React.ReactNode;
  end?: React.ReactNode;
  /** How much of a lesson they left is done, from 0 to 1. */
  share?: number;
}) {
  return (
    <>
      {share === undefined ? (
        <span
          aria-hidden="true"
          className="border-border flex size-9 shrink-0 items-center justify-center rounded-full border"
        >
          <PlayIcon className="size-4" />
        </span>
      ) : (
        // The ring keeps a margin inside its box: a step larger, it's as wide as the plain mark.
        <ProgressRing className="-m-0.5 size-10" share={share} strokeWidth={RING_STROKE}>
          <PlayIcon className="size-4" />
        </ProgressRing>
      )}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 grow text-base font-medium">{children}</span>
        {end}
      </span>
      <RowChevron />
    </>
  );
}

function UnfinishedLessonRow({
  href,
  lesson,
}: {
  href: string;
  lesson: NonNullable<Allowance["unfinishedLesson"]>;
}) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();

  return (
    <LearnLink className={ROW_CLASS} href={href} lessonWritten>
      <RowContent share={lesson.share}>
        {lesson.title}{" "}
        <span className="sr-only">
          {t({
            description:
              'After the title of a lesson the learner left halfway: how much of it they did. {percent} is like "40%".',
            message: "{percent} done",
            values: { percent: formatShare(lesson.share) },
          })}
        </span>
      </RowContent>
    </LearnLink>
  );
}

/** Every ready lesson, with how many they can start once few are left. */
function ReadyLessonsRow() {
  const title = useTryLessonWords();
  const leftWords = useLeftWords();
  const left = useReadyLessons()?.left;

  return (
    <ReadyLessonsTrigger>
      <button className={ROW_CLASS} data-slot="try-lesson-row" type="button">
        <RowContent
          end={
            left && (
              <span className="text-muted-foreground flex items-center gap-3 font-mono text-xs tabular-nums">
                <AllowanceCells allowance={left} />
                {leftWords(left.left)}
              </span>
            )
          }
        >
          {title}
        </RowContent>
      </button>
    </ReadyLessonsTrigger>
  );
}

/**
 * The way to play before any goal, where a goal is typed: the lesson they left, then every ready
 * one, or at the learner's limit what gets them more.
 */
export function TryLessonRow({ className }: { className?: string }) {
  const routes = useLearnRoutes();
  const lessons = useReadyLessons();

  if (!lessons) {
    return null;
  }

  const { hrefOf, limit, unfinished } = lessons;
  const LimitNotice = limit && needsAccount(limit) ? HelpLimitNotice : LessonLimitNotice;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {unfinished && <UnfinishedLessonRow href={hrefOf(unfinished.id)} lesson={unfinished} />}
      {limit ? (
        <LimitNotice limit={limit} linkComponent={LearnLink} routes={routes} />
      ) : (
        <ReadyLessonsRow />
      )}
    </div>
  );
}

const PLAY_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "group/busy",
  TASK_MAIN_ACTION_CLASS,
);

/**
 * A wait's one way out: a lesson that's ready, played while the learner's own is written. At their
 * limit it opens the one they left, and goes when there's none. `quiet` beside a main action.
 */
export function PlayLessonNowButton({ quiet = false }: { quiet?: boolean }) {
  const t = useExtracted();
  const lessons = useReadyLessons();
  const icon = <PlayIcon aria-hidden="true" />;

  const label = t({
    description:
      "Opens a list of lessons that are already written, to play one while the learner's own first lesson is still being written.",
    message: "Play a lesson now",
  });

  if (lessons?.limit) {
    return (
      lessons.unfinished && (
        <LearnLink
          className={quiet ? QUIET_ACTION_LINK_CLASS : PLAY_LINK_CLASS}
          href={lessons.hrefOf(lessons.unfinished.id)}
          lessonWritten
        >
          <BusyContent icon={icon}>{label}</BusyContent>
        </LearnLink>
      )
    );
  }

  return (
    <ReadyLessonsTrigger>
      {quiet ? (
        <QuietAction icon={icon}>{label}</QuietAction>
      ) : (
        <Button className={TASK_MAIN_ACTION_CLASS} icon={icon} size="xl" variant="outline">
          {label}
        </Button>
      )}
    </ReadyLessonsTrigger>
  );
}
