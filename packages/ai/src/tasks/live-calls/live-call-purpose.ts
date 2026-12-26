import { LIVE_CONVERSATION_PROMPT_VERSION } from "../language/live-conversation-instructions";
import { SPEAK_ON_CALL_PROMPT_VERSION } from "../practice/speak-on-call";

const TASKS = {
  language: { promptVersion: LIVE_CONVERSATION_PROMPT_VERSION, task: "live-conversation" },
  practice: { promptVersion: SPEAK_ON_CALL_PROMPT_VERSION, task: "speak-on-call" },
} as const;

export type LiveCallPurpose = keyof typeof TASKS;

export function getLiveCallTask(purpose: LiveCallPurpose): { promptVersion: string; task: string } {
  return TASKS[purpose];
}
