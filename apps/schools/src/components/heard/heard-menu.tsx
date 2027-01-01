"use client";

import { usePlacedQuestionOption } from "@zoonk/learn/_components/question-option";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";

/** For whoever can't listen now, whose questions then show their words. */
export function HeardMenu() {
  const option = usePlacedQuestionOption();
  return option && <TaskHeaderMenu>{option}</TaskHeaderMenu>;
}
