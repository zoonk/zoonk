import { START_PATH } from "./site-paths";

export function getTryRunPath(runId: string): string {
  return `${START_PATH}/practice/${runId}`;
}

type Side = "answer" | "play";

/** The same conversation for two people, with no model. */
export function getTogetherPath(readyId: string, side?: Side): string {
  return `${START_PATH}/together/${readyId}${side ? `?side=${side}` : ""}`;
}

/** The step before one side: what the other phone scans to be the other one. */
export function getOtherPhonePath(readyId: string, side: Side): string {
  return `${getTogetherPath(readyId, side)}&invite`;
}

export function getTryLessonPath(lessonId: string): string {
  return `${START_PATH}/lesson/${lessonId}`;
}
