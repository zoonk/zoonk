"use client";

import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { AskTutor, AskTutorScope } from "@zoonk/player/questions/ask-tutor";
import { useTutorConfig } from "../../lib/learn/tutor-config";
import { useTutorCards } from "../../lib/learn/use-tutor-cards";

export type TutorViewer = {
  buddy: LessonTutorConfig["buddy"];
  canAsk: boolean;
  goalId: string | null;
};

function useMainTutor({ buddy, canAsk, goalId }: TutorViewer): LessonTutorConfig {
  const cards = useTutorCards(goalId);
  return useTutorConfig({ buddy, canAsk, cards });
}

/** Pages that render it need the learn catalog (`scope="learn"`). */
export function LearnerAskTutor({
  buddy,
  canAsk,
  goalId,
  ...props
}: Omit<React.ComponentProps<typeof AskTutor>, "tutor"> & TutorViewer) {
  const tutor = useMainTutor({ buddy, canAsk, goalId });
  return <AskTutor {...props} tutor={tutor} />;
}

/** One conversation for a page that places the tutor's entry more than once (`AskTutorEntry`). */
export function LearnerTutorScope({
  buddy,
  canAsk,
  goalId,
  ...props
}: Omit<React.ComponentProps<typeof AskTutorScope>, "tutor"> & TutorViewer) {
  const tutor = useMainTutor({ buddy, canAsk, goalId });
  return <AskTutorScope {...props} tutor={tutor} />;
}
