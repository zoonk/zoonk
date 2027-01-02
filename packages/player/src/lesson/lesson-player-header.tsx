"use client";

import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSegments,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "@zoonk/learn/_components/task-header";
import { TaskHeaderMiddle } from "@zoonk/learn/_components/task-layout";
import { LessonSaveButton } from "@zoonk/learn/saved-lessons/lesson-save-button";
import { type LessonSaves } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { Button } from "@zoonk/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTrigger,
} from "@zoonk/ui/components/popover";
import { CloudOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getTuneTitle } from "../activities/play/play-tune";
import { useTutorBuddy } from "../questions/tutor-buddy-context";
import { useCompletionProps } from "./completion/use-completion-props";
import { isHeardStep } from "./heard/heard-step";
import { getHeaderSegments } from "./lesson-header-segments";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { LessonScreenMenu } from "./lesson-screen-menu";

function LessonClose() {
  const t = useExtracted();
  const { linkComponent, routes } = useLessonPlayerConfig();
  const { screen } = useLessonPlayer();
  const { isPaused } = useLessonInteraction();
  const buddy = useTutorBuddy();

  const confirm = screen.unsentAnswer
    ? {
        cancel: t("Keep writing"),
        confirm: t("Leave"),
        description: t("Your answer hasn’t been checked, so it won’t be kept."),
        title: t("Leave for now?"),
      }
    : null;

  return (
    <TaskClose
      confirm={confirm}
      escHeld={isPaused || Boolean(buddy?.docked)}
      href={routes.exit}
      link={linkComponent}
    />
  );
}

function UnsavedAnswers() {
  const t = useExtracted();
  const { state } = useLessonPlayer();

  return (
    <>
      <StatusRegion className="sr-only">{state.unsavedAnswers && t("Not saved yet")}</StatusRegion>

      {state.unsavedAnswers && (
        <Popover>
          <PopoverTrigger
            render={
              <Button className="text-muted-foreground shrink-0" size="icon-bar" variant="ghost" />
            }
          >
            <CloudOffIcon aria-hidden="true" />
            <span className="sr-only">{t("Not saved yet")}</span>
          </PopoverTrigger>

          <PopoverContent align="end" className="w-64">
            <PopoverDescription className="text-popover-foreground">
              {t("Some answers aren’t saved yet. We’ll keep trying while this lesson is open.")}
            </PopoverDescription>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

/** What the lesson's header ends with on every screen, the story's header at its end included. */
function LessonHeaderEnd({ saves }: { saves: LessonSaves | null }) {
  const { slots } = useLessonPlayerConfig();
  const { screen } = useLessonPlayer();

  return (
    <>
      <UnsavedAnswers />
      {slots.renderHeaderItem?.(screen.step)}
      {saves && <LessonBookmark saves={saves} />}
      {slots.headerAction?.({ stepId: screen.step?.id ?? null })}
      <LessonScreenMenu />
      {slots.headerEnd && <span className="ms-2 flex">{slots.headerEnd}</span>}
    </>
  );
}

function LessonBookmark({ saves }: { saves: LessonSaves }) {
  const { lesson, saved } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();

  const saveState = {
    saved: state.run.status === "started" ? state.run.saved : (saved ?? false),
    target: lesson.id,
  };

  return (
    <LessonSaveButton
      className="shrink-0"
      labelled={false}
      onToggle={() => saves.toggle(saveState)}
      saved={saves.isSaved(saveState)}
      size="icon-bar"
      variant="ghost"
    />
  );
}

function getProgressValue(segments: readonly string[], current: number): number {
  return segments.length === 0 ? 0 : Math.round((current / segments.length) * 100);
}

export function LessonProgress() {
  const t = useExtracted();
  const { played, screen } = useLessonPlayer();
  const label = t("Lesson progress");

  const segments = getHeaderSegments(played, screen.segments);
  const current = screen.progress.current;

  return (
    <TaskHeaderSegments
      label={label}
      segments={segments}
      value={getProgressValue(segments, current)}
    />
  );
}

/** `saves` is null where the lesson can't be saved. */
export function LessonPlayerHeader({ saves }: { saves: LessonSaves | null }) {
  const { companyScreens, lesson, slots } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();
  const end = useCompletionProps();
  const tune = getTuneTitle({ screen, state });

  const endShowsTitle = Boolean(
    slots.completionTitled && end && end.completion.status !== "failed",
  );

  if (state.run.status === "refused" && state.run.refusal.reason === "notFound") {
    return (
      <TaskHeader>
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <LessonClose />
          </TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>
    );
  }

  if (companyScreens) {
    return (
      <TaskHeader data-slot="lesson-player-header">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <LessonClose />
          </TaskHeaderSide>

          <TaskHeaderMiddle className="w-[min(58vw,22rem)] flex-col **:data-[slot=task-header-segments]:pb-0">
            <TaskHeaderTitle spoken title={lesson.title} />
            {state.phase !== "completed" && (
              // The list beside the lesson says how far it is.
              <div className="with-aside:group-data-aside/task:hidden w-full">
                <LessonProgress />
              </div>
            )}
          </TaskHeaderMiddle>

          <TaskHeaderSide align="end">
            <div className="with-aside:group-data-aside/task:hidden empty:hidden">
              {slots.headerEnd}
            </div>
          </TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>
    );
  }

  return (
    <TaskHeader data-slot="lesson-player-header">
      <div className="scrollbar-gutter-stable overflow-hidden">
        <TaskHeaderBar data-lesson="">
          <TaskHeaderSide align="start">
            <LessonClose />
          </TaskHeaderSide>

          <TaskHeaderMiddle>
            <TaskHeaderTitle
              spoken={endShowsTitle || isHeardStep(screen.step)}
              title={tune ?? lesson.title}
            />
          </TaskHeaderMiddle>

          <TaskHeaderSide align="end">
            <LessonHeaderEnd saves={saves} />
          </TaskHeaderSide>
        </TaskHeaderBar>

        {state.phase !== "completed" && <LessonProgress />}
      </div>
    </TaskHeader>
  );
}
