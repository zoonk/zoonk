import { privateActivity } from "../../library/activities/activity-templates";
import { type PlayableLibraryStep } from "../playable-lesson";

export function needsPrivateCheck(step: PlayableLibraryStep) {
  return step.kind === "activity" && privateActivity(step.content);
}
