"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { PlayIcon } from "lucide-react";
import { LESSON_PRIMARY_ID } from "../../lesson/_utils/lesson-focus";
import { useBoardPress } from "../../lesson/board-beat";

/**
 * The bar's main action while the screen waits for something other than Check: a program to run, a
 * drawing to play, a sound to hear. The screen has one main action at a time and its order needs no
 * words. On a class's board, whoever shows the screen presses it from their own device.
 */
export function ActivityBarAction({
  busy,
  children,
  disabled = false,
  onPress,
  plays = false,
}: {
  busy?: boolean;
  children: string;
  disabled?: boolean;
  onPress: () => void;
  /** Pressing it makes something happen on the screen, to be watched or heard. */
  plays?: boolean;
}) {
  if (useBoardPress({ disabled, onPress })) {
    return null;
  }

  return (
    <MainActionInBar>
      <EnterButton
        busy={busy}
        data-slot="activity-bar-action"
        disabled={disabled}
        id={LESSON_PRIMARY_ID}
        onClick={onPress}
      >
        {/* A main action has one glyph, which is ⏎ where there are keys. */}
        {plays && <PlayIcon aria-hidden="true" className="pointer-fine:hidden" />}
        <TaskActionLabel>{children}</TaskActionLabel>
      </EnterButton>
    </MainActionInBar>
  );
}
