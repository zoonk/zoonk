import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { isSandboxLanguage } from "../../library/activities/programs/program-languages";

/**
 * A school has no home yet for a program our servers run or for a practice a recording is scored in: both
 * belong to an account today. Those screens leave the lesson, so nobody meets one that can't be done.
 */
export function playsInSchool(step: PlayableLibraryStep): boolean {
  if (step.kind !== "activity") {
    return true;
  }

  const { content } = step;

  return (
    content.template !== "speak" &&
    !(content.template === "codeRunner" && isSandboxLanguage(content.fields.language))
  );
}
