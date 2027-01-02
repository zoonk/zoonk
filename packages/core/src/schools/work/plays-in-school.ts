import { isJsonObject } from "@zoonk/utils/json";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { isSandboxLanguage } from "../../library/activities/programs/program-languages";

/**
 * A school has no home yet for a program our servers run, which belongs to an account today. That screen leaves
 * the lesson, so nobody meets one that can't be done.
 */
export function playsInSchool(step: PlayableLibraryStep): boolean {
  return !(
    step.kind === "activity" &&
    step.content.template === "codeRunner" &&
    isSandboxLanguage(step.content.fields.language)
  );
}

/** A talk to somebody, which its student hears again beside an example. Nobody at a school scores one. */
export function isTalk(step: Pick<PlayableLibraryStep, "kind"> & { content?: unknown }): boolean {
  return (
    step.kind === "activity" && isJsonObject(step.content) && step.content.template === "speak"
  );
}
