"use client";

import { type QuestionTutor } from "@zoonk/learn/questions/question-tutor";
import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { getQuestionTutor } from "@zoonk/player/questions/item-tutor";
import { useMemo } from "react";
import { useTutorConfig } from "../../lib/learn/tutor-config";
import { useTutorCards } from "../../lib/learn/use-tutor-cards";
import { type TutorViewer } from "./learner-ask-tutor";

export type QuestionTutorViewer = TutorViewer & { suggestions: LessonTutorConfig["suggestions"] };

/** Pages that use it need the learn catalog (`scope="learn"`). */
export function useQuestionTutor({
  buddy,
  canAsk,
  goalId,
  suggestions,
}: QuestionTutorViewer): QuestionTutor {
  const cards = useTutorCards(goalId);
  const tutor = useTutorConfig({ buddy, canAsk, cards, suggestions });
  return useMemo(() => getQuestionTutor(tutor), [tutor]);
}
