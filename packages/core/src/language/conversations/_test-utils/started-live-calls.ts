import { createGeminiLiveSession } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import { createGptLiveSession } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { vi } from "vitest";

/** What the character was told in each call that started, in order, whichever model is the default. */
export function startedLiveCalls() {
  const gemini = vi.mocked(createGeminiLiveSession).mock;
  const gpt = vi.mocked(createGptLiveSession).mock;

  return [
    ...gemini.calls.map(([session], index) => ({ at: gemini.invocationCallOrder[index], session })),
    ...gpt.calls.map(([session], index) => ({ at: gpt.invocationCallOrder[index], session })),
  ]
    .toSorted((first, second) => (first.at ?? 0) - (second.at ?? 0))
    .map(({ session }) => session);
}
