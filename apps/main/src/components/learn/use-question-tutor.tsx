"use client";

import { useTutorConfig } from "@/lib/learn/tutor-config";
import { useTutorCards } from "@/lib/learn/use-tutor-cards";
import { type QuestionTutor } from "@zoonk/learn/question-tutor";
import { type LessonTutorConfig } from "@zoonk/player/lesson/types";
import { getQuestionTutor } from "@zoonk/player/tutor/item";
import { useMemo } from "react";
import { type TutorViewer } from "./main-ask-tutor";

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
