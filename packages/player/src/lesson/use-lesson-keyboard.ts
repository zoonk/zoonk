"use client";

import { type ActivityTemplateId } from "@zoonk/core/library/activities/activity-templates";
import { useEnterKey, useHeldEnterOnce, useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { useTutorBuddy } from "../questions/tutor-buddy";
import { useLessonPrimary, useRunPrimary } from "./lesson-action-bar";
import { useLessonPlayer } from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { useScreenTurns } from "./use-screen-turns";

/** Their screens bind Enter to their own bar. */
const OWN_ENTER_TEMPLATES = new Set<ActivityTemplateId>(["play", "speak"]);

export function useLessonKeyboard() {
  const { state, screen } = useLessonPlayer();
  const primary = useLessonPrimary();
  const runPrimary = useRunPrimary();
  const { getOwnTurns, isPaused } = useLessonInteraction();
  const buddy = useTutorBuddy();
  const turns = useScreenTurns({ keepFocus: true });

  useEnterKey(() => {
    if (
      (screen.step?.kind === "activity" && OWN_ENTER_TEMPLATES.has(screen.step.content.template)) ||
      getOwnTurns() ||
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
