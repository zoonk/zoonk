import { START_PATH } from "./site-paths";

export function getTryRunPath(runId: string): string {
  return `${START_PATH}/practice/${runId}`;
}

/** The same conversation for two people, with no model. */
export function getTogetherPath(readyId: string, side?: "answer" | "play"): string {
  return `${START_PATH}/together/${readyId}${side ? `?side=${side}` : ""}`;
}

export function getTryLessonPath(lessonId: string): string {
  return `${START_PATH}/lesson/${lessonId}`;
}
