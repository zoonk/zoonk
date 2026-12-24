"use client";

import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { type PlayerLinkComponent } from "../player-context";
import { VisitChoicesProvider } from "../preview/visit-choices";
import { useLessonPlayer } from "./lesson-player-context";
import { LessonPlayerProvider } from "./lesson-player-provider";
import {
  type LessonPlayerAdapters,
  type LessonPlayerRoutes,
  type PlayableLibraryLesson,
} from "./lesson-player-types";
import { LessonStage } from "./lesson-stage";

const FAILED = { status: "failed" } as const;

/** Nothing pressed here reaches anyone. */
const NOBODY: LessonPlayerAdapters = {
  checkStep: async () => FAILED,
  completeLesson: async () => FAILED,
  startLesson: async () => ({ reason: "failed" }),
};

const NOWHERE: LessonPlayerRoutes = {
  exit: "/",
  exitTo: null,
  mistakes: "/",
  nextLesson: null,
  seePlan: () => "/",
  signUp: "/",
};

const NO_VIEWER = { learnerId: null };

function noMisses() {
  return null;
}

function OnlyScreen() {
  const { screen } = useLessonPlayer();

  return (
    screen.step && <LessonStage isShown onBoardMisses={noMisses} step={screen.step} turn={null} />
  );
}

/**
 * One screen of a lesson to look at, such as on a class's board. `lesson` holds only that screen, laid out
 * without its answers, and nothing in it can be pressed.
 */
export function LessonScreenView({
  lesson,
  linkComponent,
}: {
  lesson: PlayableLibraryLesson;
  linkComponent: PlayerLinkComponent;
}) {
  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <div data-slot="lesson-to-look-at" inert>
          <LessonPlayerProvider
            adapters={NOBODY}
            key={lesson.steps[0]?.id}
            lesson={lesson}
            linkComponent={linkComponent}
            routes={NOWHERE}
            showsStreak={false}
            viewer={NO_VIEWER}
          >
            <OnlyScreen />
          </LessonPlayerProvider>
        </div>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
