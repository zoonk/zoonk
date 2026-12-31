"use client";

import { type ActivityTemplateId } from "@zoonk/core/library/activities/activity-templates";
import { useHasPlacedMainAction } from "@zoonk/learn/_components/main-action-slot";
import { useEnterKey, useHeldEnterOnce, useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { useTutorBuddy } from "../questions/tutor-buddy-context";
import { endsInProduct } from "./_utils/lesson-steps";
import { useLessonPrimary, useRunPrimary } from "./lesson-action-bar";
import { useLessonPlayer } from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { useScreenTurns } from "./use-screen-turns";

const OWN_ENTER_TEMPLATES = new Set<ActivityTemplateId>(["play", "speak"]);

export function useLessonKeyboard() {
  const { state, screen } = useLessonPlayer();
  const primary = useLessonPrimary();
  const runPrimary = useRunPrimary();
  const { isPaused } = useLessonInteraction();
  const buddy = useTutorBuddy();
  const turns = useScreenTurns({ keepFocus: true });
  // The screen put its own action in the bar, and Enter is that button's.
  const hasOwnAction = useHasPlacedMainAction();

  useEnterKey(() => {
    if (
      (screen.step?.kind === "activity" && OWN_ENTER_TEMPLATES.has(screen.step.content.template)) ||
      hasOwnAction ||
      endsInProduct(state, screen.step) ||
      isPaused ||
      state.phase === "completed"
    ) {
      return false;
    }

    if (!primary || primary.disabled) {
      return false;
    }

    runPrimary();
  });

  useHeldEnterOnce();

  useShortcut("next", () => {
    if (!turns.forward()) {
      return false;
    }
  });

  useShortcut("previous", () => {
    if (!turns.back()) {
      return false;
    }
  });

  // With nothing of the lesson's open, Esc is the ✕'s (`TaskClose`).
  useShortcut("leave", () => {
    if (isPaused || !buddy?.docked) {
      return false;
    }

    buddy.close();
  });
}
