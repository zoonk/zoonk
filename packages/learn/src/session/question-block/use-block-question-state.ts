"use client";

import { useState } from "react";
import { type Drill, isIdeaFirst } from "../../mistakes/drill/drill-types";
import { type StudyBlockDetail, type StudyQuestionAnswer } from "../session-types";

type DrillStage = "idea" | "open";

function getOpeningStage({ drill, first }: { drill: Drill | null; first: boolean }): DrillStage {
  return first && isIdeaFirst(drill) ? "idea" : "open";
}

export function useBlockDrill({ detail, index }: { detail: StudyBlockDetail; index: number }) {
  const question = detail.questions[index] ?? null;
  const drill = question?.drill ?? null;
  const first = drill !== null && detail.questions[index - 1]?.mistakeId !== question?.mistakeId;
  const opening = { index, stage: getOpeningStage({ drill, first }) };
  const [state, setState] = useState(opening);
  const current = state.index === index ? state : opening;

  if (state.index !== index) {
    setState(opening);
  }

  return {
    /** How many of the block's questions this drill brings back. */
    count: detail.questions.filter((other) => other.mistakeId === question?.mistakeId).length,
    drill,
    first,
    stage: current.stage,
    start: () => setState({ ...current, stage: "open" }),
  };
}

export function useDraftAnswer(index: number) {
  const [draft, setDraft] = useState<{ answer: StudyQuestionAnswer | null; index: number }>({
    answer: null,
    index,
  });

  return {
    answer: draft.index === index ? draft.answer : null,
    set: (answer: StudyQuestionAnswer | null) => setDraft({ answer, index }),
  };
}
