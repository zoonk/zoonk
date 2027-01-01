"use client";

import { QuestionOptionProvider } from "@zoonk/learn/_components/question-option";
import { getTaskAsideRootProps } from "@zoonk/learn/_components/task-layout";
import { type SaveLesson, useLessonSaves } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Suspense, lazy, useEffect } from "react";
import { getPlayStep } from "../activities/play/play-progress";
import { SpeakScreen } from "../activities/speak/speak-activity";
import { ScreenSaid } from "./_components/screen-said";
import { isDrawnTry } from "./_utils/drawn-steps";
import { isReadStep } from "./_utils/lesson-steps";
import { useCompletionProps } from "./completion/use-completion-props";
import { BuddyAside, LessonAside } from "./lesson-aside";
import { LessonMain, useLessonControls } from "./lesson-main";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { LessonPlayerHeader } from "./lesson-player-header";
import { LessonSounds } from "./lesson-sounds";
import { ScreenBarSlots } from "./screen-bar-slots";

const ReopenSketch = lazy(() =>
  import("../activities/sketch/reopen-sketch").then((module) => ({ default: module.ReopenSketch })),
);

const cannotSave: SaveLesson = async () => null;

/** A saved lesson's end tells its story, which draws the header with the story's dots. */
function useStoryHeader(): boolean {
  const { slots } = useLessonPlayerConfig();
  const props = useCompletionProps();

  return Boolean(
    !slots.completionKeepsHeader && props?.completion.status === "saved" && props.completion.result,
  );
}

export function LessonPlayerShell() {
  const t = useExtracted();
  const { deferred } = useLessonPlayerConfig();
  const step = deferred?.step;

  if (
    deferred &&
    step?.kind === "activity" &&
    (step.content.template === "speak" || step.content.template === "sketch")
  ) {
    const aside = getTaskAsideRootProps();

    return (
      <QuestionOptionProvider>
        <div
          className={cn("bg-background flex h-dvh flex-col", aside.className)}
          data-aside={aside["data-aside"]}
          data-slot="lesson-player"
        >
          <LessonPlayerHeader saves={null} />
          {step.content.template === "sketch" ? (
            <Suspense fallback={<PendingMoment action={t("Open practice")} />}>
              <ReopenSketch
                step={step}
                content={step.content}
                runId={deferred.runId}
                dismiss={deferred.dismiss}
              />
            </Suspense>
          ) : (
            <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ScreenBarSlots>
                <SpeakScreen
                  content={step.content}
                  stepId={step.id}
                  reopened={deferred.runId}
                  dismiss={deferred.dismiss}
                />
              </ScreenBarSlots>
            </main>
          )}
          <BuddyAside />
        </div>
      </QuestionOptionProvider>
    );
  }

  return (
    <QuestionOptionProvider>
      <LessonPlayerFrame />
    </QuestionOptionProvider>
  );
}

/**
 * Reading screens and the map sit on a teacher's dotted paper; questions keep a plain ground for
 * their answers. A language lesson's screens are plain too, except its summary, which looks the
 * same in every lesson.
 */
function useDotPaper(): boolean {
  const { isPageLesson, lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (isPageLesson || state.run.status === "refused" || state.phase === "completed") {
    return false;
  }

  if (lesson.targetLanguage) {
    return state.phase !== "map" && screen.step?.kind === "summary";
  }

  return (
    state.phase === "map" ||
    Boolean(screen.step && isReadStep(screen.step) && !isDrawnTry(screen.step))
  );
}

function LessonPlayerFrame() {
  const { adapters, isPageLesson, slots } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();
  const dotPaper = useDotPaper();
  // The lesson's saves last as long as the lesson, past its end's own header, so a save that fails
  // after the bookmark is gone still says so.
  const lessonSaves = useLessonSaves(adapters.saveLesson ?? cannotSave);
  const saves = adapters.saveLesson ? lessonSaves : null;
  const storyHeader = useStoryHeader();
  const hostDrawsEnd = state.phase === "completed" && Boolean(slots.completion);

  // Both hands are on the instrument, so nothing sits beside the set.
  const isPlaying = getPlayStep(screen) !== null && screen.practice?.view === "exercise";

  const asideRoot =
    state.run.status === "refused" || hostDrawsEnd || isPlaying
      ? undefined
      : getTaskAsideRootProps();

  useEffect(() => {
    if (!slots.completion && state.run.status === "started") {
      void import("./completion/lesson-completion-moment").catch(() => null);
    }
  }, [slots.completion, state.run.status]);

  const mainRef = useLessonControls();

  return (
    <div
      className={cn(
        "ph-no-rageclick bg-background keyboard-fills:h-auto keyboard-fills:min-h-dvh flex h-dvh flex-col overflow-clip",
        "with-aside:data-keyboard:fixed with-aside:data-keyboard:inset-x-0 with-aside:data-keyboard:top-(--task-top) with-aside:data-keyboard:bottom-(--task-bottom) with-aside:data-keyboard:h-auto",
        asideRoot?.className,
      )}
      data-aside={asideRoot?.["data-aside"]}
      data-phase={state.phase}
      data-slot="lesson-player"
    >
      {!storyHeader && <LessonPlayerHeader saves={saves} />}
      <LessonSounds />
      {isPageLesson && <ScreenSaid />}

      <LessonMain
        className={cn(
          "keyboard-fills:overflow-visible scrollbar-gutter-stable",
          dotPaper && "dot-paper",
        )}
        ref={mainRef}
      />

      {asideRoot && <LessonAside />}
    </div>
  );
}
