"use client";

import {
  type DayStepOpen,
  type DayStepOpenerProps,
  DayStepOpenerProvider,
} from "@zoonk/learn/session/day-step-opener";
import { createContext, use } from "react";
import { answerHere, openingHere } from "./tap-answer";
import { useStartStop } from "./use-stop-taps";

const ShownLearnerContext = createContext<string | null>(null);

/** A new plan's first step is a lesson, which is a stop of the goal's first set. */
function OpenDayStep({ beforeOpen, children, goalId, refresh }: DayStepOpenerProps) {
  const learner = use(ShownLearnerContext) ?? "";
  const startStop = useStartStop({ learner, onNext: refresh });

  const open: DayStepOpen = async (step) => {
    const ready = await answerHere(beforeOpen(), openingHere(learner));

    if (ready === "left") {
      return "left";
    }

    if (ready === "failed" || !ready.answer) {
      return "saveFailed";
    }

    const opened = await startStop({ goalId, setId: null, stopKey: `lesson:${step.lessonId}` });
    return opened ? "opened" : "openFailed";
  };

  return children(open);
}

/** `userId`: the learner the page was drawn for, so a tap made for someone who left does nothing. */
export function WebDayStepOpenerProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId: string;
}) {
  return (
    <ShownLearnerContext value={userId}>
      <DayStepOpenerProvider opener={OpenDayStep}>{children}</DayStepOpenerProvider>
    </ShownLearnerContext>
  );
}
