"use client";

import { sameInput } from "@zoonk/core/library/activities/programs/program-input";
import { useState } from "react";

/** The field holds one line per row, so an activity that reads nothing has no lines at all. */
function inputLines(text: string, activityInput: readonly string[]): readonly string[] {
  return activityInput.length === 0 ? activityInput : text.split("\n");
}

/**
 * The lines a run feeds the program: the activity's, or the learner's own once they edit them. A
 * checked answer ran on the activity's, so it shows those. `edit` and `reset` return the new lines.
 */
export function useProgramInput({
  input: activityInput = [],
  isChecked,
}: {
  input?: readonly string[];
  isChecked: boolean;
}) {
  const [text, setText] = useState(() => activityInput.join("\n"));
  const lines = isChecked ? activityInput : inputLines(text, activityInput);

  function edit(next: string): readonly string[] {
    setText(next);
    return inputLines(next, activityInput);
  }

  function reset(): readonly string[] {
    setText(activityInput.join("\n"));
    return activityInput;
  }

  return { activityInput, edit, isEdited: !sameInput(lines, activityInput), lines, reset };
}
