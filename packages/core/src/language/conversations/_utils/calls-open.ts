import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { cacheLife } from "next/cache";
import { readFlag } from "../../../flags/read-flag";

function readCallsPaused(): Promise<boolean> {
  return readFlag("calls-paused", false);
}

async function readSharedCallsPaused(): Promise<boolean> {
  "use cache";
  // Lifting a pause should reach every screen within minutes.
  cacheLife("minutes");

  return readCallsPaused();
}

/** A fresh check for starting or connecting a call, so a pause holds at once. */
export async function canStartCalls(): Promise<boolean> {
  return isLiveCallAvailable() && !(await readCallsPaused());
}

/** Display reads only; a start uses the fresh `canStartCalls`. */
export async function readCallsOpen(): Promise<boolean> {
  return isLiveCallAvailable() && !(await readSharedCallsPaused());
}
