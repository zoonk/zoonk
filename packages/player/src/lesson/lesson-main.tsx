"use client";

import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Activity, Suspense, useRef, useState } from "react";
import { ActivityCanvasSkeleton } from "../activities/_components/activity-canvas";
import { playScreen } from "../activities/play/load-play-screen";
import { type PlayStep, getPlayStep } from "../activities/play/play-progress";
import { SpeakScreen } from "../activities/speak/speak-activity";
import { type ScreenTurn } from "../components/screen-turn";
import {
  LessonEndSaid,
  type ScreenArrival,
  ScreenSaid,
  useScreenArrival,
} from "./_components/screen-said";
import { LESSON_CONTENT_ID } from "./_utils/lesson-focus";
import { LessonAccessScreen } from "./access/lesson-access-screen";
import { LessonCompletion } from "./completion/lesson-completion";
import { isHeardStep } from "./heard/heard-step";
import { LessonActionBar } from "./lesson-action-bar";
import { LessonMapScreen } from "./lesson-map-screen";
import {
  LessonPlayerRuntimeContext,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "./lesson-player-context";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { LessonPrompt } from "./lesson-prompt";
import { LessonStage } from "./lesson-stage";
import { ScreenBarSlots } from "./screen-bar-slots";
import { getScreenRef, useKeptScreens } from "./use-kept-screens";
import { useLessonKeyboard } from "./use-lesson-keyboard";
import { useScreenTurn, useScreenTurns } from "./use-screen-turns";
import { useSkipUnanswerableSteps } from "./use-skip-unanswerable-steps";
import { useSwipeNavigation } from "./use-swipe-navigation";

function PlayedLessonScreen(props: PlayStep) {
  const { PlayScreen } = playScreen.useRequiredModule();
  return <PlayScreen {...props} />;
}

function LessonContent() {
  const t = useExtracted();
  const { companyScreens } = useLessonPlayerConfig();
  const { played, screen, state } = useLessonPlayer();
  const turn = useScreenTurn(state);
  const shown = screen.step && getScreenRef(state, screen.step.id);
  const kept = useKeptScreens(played, shown);
  const playing = getPlayStep(screen);
  const isBridge = screen.practice?.view === "bridge";
  const isCompanyEnd = companyScreens !== null && state.phase === "completed";
  const place = state.phase === "map" ? "map" : `${state.position}:${screen.step?.id}`;
  const arrival = useScreenArrival(isCompanyEnd ? "end" : `${place}:${isBridge}`);

  if (state.run.status === "refused") {
    return <LessonAccessScreen refusal={state.run.refusal} />;
  }

  if (state.phase === "completed") {
    return (
      <>
        {isCompanyEnd && <LessonEndSaid arrival={arrival} />}
        <Suspense fallback={<PendingMoment action={t("Continue")} />}>
          <LessonCompletion />
        </Suspense>
      </>
    );
  }

  if (screen.step?.kind === "activity" && screen.step.content.template === "speak") {
    return (
      <ScreenBarSlots key={screen.step.id}>
        <ScreenSaid arrival={arrival} step={screen.step} />
        <SpeakScreen stepId={screen.step.id} content={screen.step.content} />
      </ScreenBarSlots>
    );
  }

  if (playing) {
    return (
      <Suspense fallback={<ActivityCanvasSkeleton />}>
        {isBridge && screen.step && <ScreenSaid arrival={arrival} step={screen.step} />}
        <PlayedLessonScreen key={shown?.key} {...playing} />
      </Suspense>
    );
  }

  const screens = [...(shown ? [shown] : []), ...kept].map(({ key, stepId }) => {
    const step = state.steps[stepId];
    const isShown = key === shown?.key;

    return (
      step && (
        <LessonScreen
          arrival={isShown ? arrival : null}
          isShown={isShown}
          key={key}
          screenKey={key}
          step={step}
          turn={isShown ? turn : null}
        />
      )
    );
  });

  return (
    <>
      {state.phase === "map" && <LessonMapScreen arrival={arrival} />}
      {screens}
    </>
  );
}

/**
 * A screen out of view reads the lesson as the learner left it, so it doesn't redraw on every
 * change while they work on another screen.
 */
function LessonScreen({
  arrival,
  isShown,
  screenKey,
  step,
  turn,
}: {
  arrival: ScreenArrival | null;
  isShown: boolean;
  screenKey: string;
  step: PlayableLibraryStep;
  turn: ScreenTurn | null;
}) {
  const { companyScreens, lesson } = useLessonPlayerConfig();
  const runtime = useLessonPlayer();
  const [left, setLeft] = useState(runtime);
  const [boardMisses, setBoardMisses] = useState<React.ReactNode>(null);

  if (isShown && left !== runtime) {
    setLeft(runtime);
  }

  return (
    <Activity mode={isShown ? "visible" : "hidden"}>
      <LessonPlayerRuntimeContext value={isShown ? runtime : left}>
        <LessonPrompt step={step}>
          {/* A screen that's heard says its own words. */}
          {arrival && !isHeardStep(step) && <ScreenSaid arrival={arrival} step={step} />}
          <ScreenBarSlots>
            <div
              className="flex flex-1 flex-col"
              data-screen={screenKey}
              data-screen-hidden={isShown ? undefined : ""}
              // A company's lesson can be in another of its page's languages than the reader's.
              lang={companyScreens ? lesson.language : undefined}
            >
              <LessonStage
                isShown={isShown}
                onBoardMisses={setBoardMisses}
                step={step}
                turn={turn}
              />
            </div>
            {isShown && <LessonActionBar boardMisses={boardMisses} />}
          </ScreenBarSlots>
        </LessonPrompt>
      </LessonPlayerRuntimeContext>
    </Activity>
  );
}

/** Every key and swipe that turns a lesson's screens. Returns the ref of the `LessonMain` it reads swipes on. */
export function useLessonControls(): React.RefObject<HTMLElement | null> {
  const ref = useRef<HTMLElement>(null);
  const turns = useScreenTurns();

  useLessonKeyboard();
  useSkipUnanswerableSteps();
  useSwipeNavigation({ onBack: turns.back, onForward: turns.forward, ref });

  return ref;
}

/** The lesson's screens, each with its bar. */
export function LessonMain({
  className,
  ref,
}: {
  className?: string;
  ref: React.RefObject<HTMLElement | null>;
}) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const { companyScreens } = useLessonPlayerConfig();
  const isEnd = screen.isLast || (companyScreens !== null && state.phase === "completed");

  // What a company's lesson ends on comes up where Continue was, and leaves it or starts it again.
  const guard = usePressGuard(isEnd ? "end" : "on", { takesRepeats: !isEnd });

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The lesson observes input after its controls handle it.
    <main
      {...guard}
      aria-label={t("Lesson content")}
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto outline-none",
        className,
      )}
      data-slot="task-frame-body"
      id={LESSON_CONTENT_ID}
      // oxlint-disable-next-line zoonk/held-press-control -- Lesson controls replay their own early presses. The content landmark observes the resulting click.
      onClick={actions.engage}
      onKeyDown={(event) => {
        const lessonKey =
          event.key.length === 1 || event.key === "Enter" || event.key.startsWith("Arrow");

        if (lessonKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
          actions.engage();
        }
      }}
      ref={ref}
      tabIndex={-1}
    >
      <div className="flex min-h-full flex-col">
        <LessonContent />
      </div>
    </main>
  );
}
