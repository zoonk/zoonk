import { type PlayableLibraryStep } from "../playable-lesson";

export function needsPrivateCheck(step: PlayableLibraryStep) {
  return (
    step.kind === "activity" &&
    (step.content.template === "scene" ||
      (step.content.template === "formulaModel" && Boolean(step.content.fields.setup)))
  );
}
