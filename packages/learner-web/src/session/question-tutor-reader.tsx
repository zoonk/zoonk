"use client";

import { type QuestionTutor } from "@zoonk/learn/questions/question-tutor";
import { useEffect } from "react";
import { type QuestionTutorViewer, useQuestionTutor } from "../components/learn/use-question-tutor";

/** Hands over the buddy for a block that opened without its code. */
export function QuestionTutorReader({
  onTutor,
  viewer,
}: {
  onTutor: (tutor: QuestionTutor) => void;
  viewer: QuestionTutorViewer;
}) {
  const tutor = useQuestionTutor(viewer);
  useEffect(() => onTutor(tutor), [onTutor, tutor]);
  return null;
}
