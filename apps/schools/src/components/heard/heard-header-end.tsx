"use client";

import { usePlacedQuestionOption } from "@zoonk/learn/_components/question-option";
import { TaskHeaderEnd } from "../safety/raised-hand";

/** The end of a header whose menu also has a way for whoever can't listen now, whose questions then show their words. */
export function HeardHeaderEnd() {
  return <TaskHeaderEnd option={usePlacedQuestionOption()} />;
}
