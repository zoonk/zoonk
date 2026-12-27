"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { MainActionInBar } from "@zoonk/learn/_components/main-action-slot";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { PlayIcon } from "lucide-react";
import { LESSON_PRIMARY_ID } from "../_utils/lesson-focus";

/** Makes it happen on the drawing, from where Continue is once it has. */
export function DrawnPlayAction({
  children,
  disabled,
  onPress,
}: {
  children: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <MainActionInBar>
      <EnterButton
        data-slot="drawn-play-action"
        disabled={disabled}
        id={LESSON_PRIMARY_ID}
        onClick={onPress}
      >
        {/* A main action has one glyph, which is ⏎ where there are keys. */}
        <PlayIcon aria-hidden="true" className="pointer-fine:hidden" />
        <TaskActionLabel>{children}</TaskActionLabel>
      </EnterButton>
    </MainActionInBar>
  );
}
