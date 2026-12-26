import { type WatchedLiveCall, watchLiveCall } from "@zoonk/core/live-calls/watch-live-call";

/** Ends the call when nobody is on it anymore, and says when to look again. */
export async function watchLiveCallStep(input: {
  connectionId: string;
  deadlineAt: Date;
  seenAt: Date | null;
}): Promise<WatchedLiveCall & { isDue: boolean }> {
  "use step";

  const watched = await watchLiveCall(input);
  const isDue = watched.nextCheckAt >= input.deadlineAt;
  return { ...watched, isDue, nextCheckAt: isDue ? input.deadlineAt : watched.nextCheckAt };
}
