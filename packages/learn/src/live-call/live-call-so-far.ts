import { type ConversationTurn } from "@zoonk/core/live-calls/conversation-turn-contract";
import { MAX_SPOKEN_SECONDS } from "@zoonk/core/live-calls/conversation-turn-limits";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type TranscriptTurn, joinTurns, toConversationTurns } from "./live-call-transcript";

/**
 * What "Call again" hands the next connection, in memory only, once a connection of the call went
 * live (until then there's no call to save, so a retry starts over): a call that continues keeps
 * its turns on screen and completes with all of them under `connectionId`, the latest connection
 * the screen saw.
 */
export type CallSoFar = {
  connectionId: string | null;
  /** How many of the task's timed cues went out. */
  cuesSent: number;
  spokenMs: number;
  turns: TranscriptTurn[];
};

export const NO_CALL_YET: CallSoFar = { connectionId: null, cuesSent: 0, spokenMs: 0, turns: [] };

/** What a finished call saves. */
export type CallSummary = {
  connectionId: string;
  spokenSeconds: number;
  turns: ConversationTurn[];
};

/** Earlier turns lose their transcript, so the next session's words start turns of their own. */
export function carryCallSoFar({
  before,
  connectionId,
  cuesSent,
  live,
  spokenMs,
  turns,
}: CallSoFar & { before: CallSoFar; live: boolean }): CallSoFar {
  if (!live && before.connectionId === null) {
    return NO_CALL_YET;
  }

  return {
    connectionId: connectionId ?? before.connectionId,
    cuesSent,
    spokenMs: before.spokenMs + spokenMs,
    turns: joinTurns(turns).map((turn) => ({ ...turn, startMs: null, transcriptId: null })),
  };
}

export function toCallSummary({ connectionId, spokenMs, turns }: CallSoFar): CallSummary | null {
  if (!connectionId) {
    return null;
  }

  return {
    connectionId,
    spokenSeconds: Math.min(MAX_SPOKEN_SECONDS, Math.round(spokenMs / MS_PER_SECOND)),
    turns: toConversationTurns(turns),
  };
}
