import { NEED_PARAM, START_PATH } from "./site-paths";

/** What they typed goes along in each address, so every way back finds what it opened. */
function withNeed(path: string, need: string): string {
  const more = `${NEED_PARAM}=${encodeURIComponent(need)}`;
  return need ? `${path}${path.includes("?") ? "&" : "?"}${more}` : path;
}

export function getTriedPath(need: string): string {
  return withNeed(START_PATH, need);
}

/** Of the page's own address. */
export function readNeed(query: Record<string, string | string[] | undefined>): string {
  const need = query[NEED_PARAM];
  return typeof need === "string" ? need : "";
}

export function getTryRunPath(runId: string, need: string): string {
  return withNeed(`${START_PATH}/practice/${runId}`, need);
}

type Side = "answer" | "play";

export function getTogetherPath(readyId: string, need: string, side?: Side): string {
  return withNeed(`${START_PATH}/together/${readyId}${side ? `?side=${side}` : ""}`, need);
}

export function getOtherPhonePath(readyId: string, need: string, side: Side): string {
  return `${getTogetherPath(readyId, need, side)}&invite=1`;
}

export function getTryLessonPath(lessonId: string, need: string): string {
  return withNeed(`${START_PATH}/lesson/${lessonId}`, need);
}
