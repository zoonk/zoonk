import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { useEffect, useEffectEvent, useRef } from "react";
import { focusLessonAfterTurn } from "../../lesson/_utils/lesson-focus";
import { useLessonPlayer } from "../../lesson/lesson-player-context";
import { answersOnTouch } from "./hands-on-tools";

/**
 * For a tool where touching one thing is the whole answer: what's touched is checked at once, with
 * no second press. In the notebook a try counts, so there the learner still presses Check.
 */
export function useAnswerOnTouch({
  answer,
  content,
  onAnswerChange,
}: {
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
}): (answer: ActivityAnswer | null) => void {
  const { actions, screen } = useLessonPlayer();
  const isAtOnce = answersOnTouch(content) && !screen.notebook;
  const asked = useRef(false);

  const check = useEffectEvent((given: ActivityAnswer | null) => {
    if (!asked.current || !given) {
      return;
    }

    asked.current = false;
    actions.check();

    if (checkActivityAnswer(content, given)) {
      focusLessonAfterTurn();
    }
  });

  // The lesson checks the answer it holds, so the check waits until this one reached it.
  useEffect(() => check(answer), [answer]);

  return (next) => {
    asked.current = isAtOnce && next !== null;
    onAnswerChange(next);
  };
}
