import { LIVE_CONVERSATION_PROMPT_VERSION } from "../language/live-conversation-instructions";

/** What a call is for, by the task its voice is recorded as in our AI spend. */
const TASKS = {
  language: { promptVersion: LIVE_CONVERSATION_PROMPT_VERSION, task: "live-conversation" },
} as const;

export type LiveCallPurpose = keyof typeof TASKS;

export function getLiveCallTask(purpose: LiveCallPurpose): { promptVersion: string; task: string } {
  return TASKS[purpose];
}
