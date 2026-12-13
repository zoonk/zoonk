import { type MapRun } from "@zoonk/core/mind-maps/map-run";
import { safeAsync } from "@zoonk/utils/error";
import { getHookByToken } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";
import { isRunActive, stopStalledRun } from "../_shared/run-activity";
import {
  getChapterMindMapToken,
  getMindMapRequestToken,
  getStandaloneMindMapToken,
} from "./map-tokens";

const tokenFor = {
  chapter: getChapterMindMapToken,
  request: getMindMapRequestToken,
  standalone: getStandaloneMindMapToken,
};

/** The token can already have a holder before its first step records the run on the map. */
export async function findActiveMapRun({
  id,
  kind,
  releaseEnded,
  runId,
}: MapRun): Promise<string | null> {
  const active = releaseEnded
    ? async (owner: string) => {
        const state = await stopStalledRun(owner);
        return state.activity === "alive";
      }
    : isRunActive;

  if (runId && (await active(runId))) {
    return runId;
  }

  const { data: hook, error } = await safeAsync(() => getHookByToken(tokenFor[kind](id)));

  if (HookNotFoundError.is(error)) {
    return null;
  }

  if (error) {
    throw error;
  }

  return hook.runId !== runId && (await active(hook.runId)) ? hook.runId : null;
}
