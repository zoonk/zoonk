"use client";

import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useState } from "react";
import { type PlayerLinkComponent } from "../player-context";
import { VisitChoicesProvider } from "../preview/visit-choices";
import { BoardBeatContext } from "./board-beat";
import { HeardBoardScreen } from "./heard/heard-board-screen";
import { isHeardStep } from "./heard/heard-step";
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
const CALM = { showsStreak: false };

function noMisses() {
  return null;
}

function OnlyScreen({ beat, turn }: { beat: number; turn: number | null }) {
  const { screen } = useLessonPlayer();

  return isHeardStep(screen.step) ? (
    <HeardBoardScreen isShown={beat > 0} step={screen.step} turn={turn} />
  ) : (
    screen.step && <LessonStage isShown onBoardMisses={noMisses} step={screen.step} turn={null} />
  );
}

/**
 * One screen of a lesson to look at, such as on a class's board. `lesson` holds only that screen, and
 * nothing in it can be pressed: whoever shows it plays it, a beat at a time.
 */
export function LessonScreenView({
  beat = 0,
  lesson,
  linkComponent,
  turn = null,
}: {
  /** How much of what happens on the screen was shown (`countBeats`). */
  beat?: number;
  lesson: PlayableLibraryLesson;
  linkComponent: PlayerLinkComponent;
  /** Says a screen that's heard again each time it changes. Null where nothing speaks. */
  turn?: number | null;
}) {
  const [shown, setShown] = useState({ beat, opened: 0 });

  // Going back hides what was shown, so the screen starts again.
  if (shown.beat !== beat) {
    setShown({ beat, opened: beat < shown.beat ? shown.opened + 1 : shown.opened });
  }

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <div data-slot="lesson-to-look-at" inert>
          <LessonPlayerProvider
            adapters={NOBODY}
            key={`${lesson.steps[0]?.id ?? ""}:${String(shown.opened)}`}
            lesson={lesson}
            linkComponent={linkComponent}
            routes={NOWHERE}
            rules={CALM}
            viewer={NO_VIEWER}
          >
            <BoardBeatContext value={beat}>
              <OnlyScreen beat={beat} turn={turn} />
            </BoardBeatContext>
          </LessonPlayerProvider>
        </div>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
