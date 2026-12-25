"use client";

import {
  MAX_INPUT_LINES,
  MAX_INPUT_LINE_LENGTH,
} from "@zoonk/core/library/activities/programs/program-input";
import { isSameList } from "@zoonk/utils/same-list";
import { z } from "zod";
import { usePracticeState } from "../_utils/use-practice-state";

const textSchema = z.string();

function withoutTrailingBlanks(lines: readonly string[]): readonly string[] {
  const end = lines.findLastIndex((line) => line !== "") + 1;
  return lines.slice(0, end);
}

/**
 * The field holds one line per row, cut to what a run may send, so an activity that reads nothing
 * has no lines at all. Blank rows at the end, such as a Return pressed after the last line, leave
 * the activity's own lines.
 */
function inputLines(text: string, activityInput: readonly string[]): readonly string[] {
  if (activityInput.length === 0) {
    return activityInput;
  }

  const lines = text
    .split("\n")
    .slice(0, MAX_INPUT_LINES)
    .map((line) => line.slice(0, MAX_INPUT_LINE_LENGTH));

  const isActivityInput = isSameList(
    withoutTrailingBlanks(lines),
    withoutTrailingBlanks(activityInput),
  );

  return isActivityInput ? activityInput : lines;
}

/**
 * The lines a run feeds the program: the activity's, or the learner's own once they edit them. The
 * solution shows the activity's input and toggling back restores what the learner typed. `text` is what the field shows; `edit`
 * and `reset` return the new lines.
 */
export function useProgramInput({
  input: activityInput = [],
  showsSolution,
}: {
  input?: readonly string[];
  showsSolution: boolean;
}) {
  const [text, setText] = usePracticeState("text", textSchema, () => activityInput.join("\n"));
  const lines = showsSolution ? activityInput : inputLines(text, activityInput);

  function edit(next: string): readonly string[] {
    setText(next);
    return inputLines(next, activityInput);
  }

  function reset(): readonly string[] {
    setText(activityInput.join("\n"));
    return activityInput;
  }

  return {
    activityInput,
    edit,
    isEdited: !isSameList(lines, activityInput),
    lines,
    reset,
    text: showsSolution ? activityInput.join("\n") : text,
  };
}
