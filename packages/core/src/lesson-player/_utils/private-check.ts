import { privateActivity } from "../../library/activities/activity-templates";
import { type LessonStepAnswer } from "../contract";
import { playedTurns } from "../lesson-run";
import { type PlayableLibraryStep } from "../playable-lesson";

/** Its answers stay on the server for the apps that play it without its guide. */
export function needsPrivateCheck(step: PlayableLibraryStep, answer?: LessonStepAnswer) {
  return step.kind === "activity" && !playedTurns(answer) && privateActivity(step.content);
}
