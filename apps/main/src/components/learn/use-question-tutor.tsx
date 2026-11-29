"use client";

import { useTutorConfig } from "@/lib/learn/tutor-config";
import { useTutorCards } from "@/lib/learn/use-tutor-cards";
import { type QuestionTutor } from "@zoonk/learn/questions/question-tutor";
import { getQuestionTutor } from "@zoonk/player/questions/item-tutor";
import { useMemo } from "react";
import { type TutorViewer } from "./main-ask-tutor";

/** Pages that use it need the learn catalog (`scope="learn"`). */
export function useQuestionTutor({ buddy, canAsk, goalId }: TutorViewer): QuestionTutor {
  const cards = useTutorCards(goalId);
  const tutor = useTutorConfig({ buddy, canAsk, cards });
  return useMemo(() => getQuestionTutor(tutor), [tutor]);
}
