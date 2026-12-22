"use client";

import { usePoll } from "../_utils/use-poll";
import { type GenerationRun } from "./generation-run";

const FALLBACK_REFRESH_MS = 20_000;
const READY_REFRESH_MS = 2000;

/**
 * Stops after a while, as polling does, and while the run has failed: "Try again" starts it again.
 * A host whose `refresh` throws when a read fails hears, once the work is done, that it can't be
 * shown (`status`), and `restart` reads it again without redoing the work.
 */
export function useRefreshUntilShown({
  readyForMs,
  refresh,
  status,
}: {
  /** How long finished work may take to show; as long as any poll when left out. */
  readyForMs?: number;
  refresh: () => unknown;
  status: GenerationRun["status"];
}) {
  return usePoll({
    active: status !== "failed",
    intervalMs: status === "ready" ? READY_REFRESH_MS : FALLBACK_REFRESH_MS,
    key: status,
    onPoll: refresh,
    startNow: false,
    timeoutMs: status === "ready" ? readyForMs : undefined,
  });
}
