/** The stop Up next shows, by its key; without it, the one that comes next. */
export const SESSION_STOP_PARAM = "stop";

/** A stop other than a lesson whose content is being written: its questions, a mock's paper, an essay's question. */
export const SESSION_WRITING_PARAM = "writing";

/** The story a skip told, handed over in this tab by its id. */
export const SESSION_STORY_PARAM = "story";

export type StopWait = "essay" | "mockPaper" | "questions";

export function readSessionStopParam(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function readStopWaitParam(value: unknown): StopWait | null {
  return value === "essay" || value === "mockPaper" || value === "questions" ? value : null;
}
