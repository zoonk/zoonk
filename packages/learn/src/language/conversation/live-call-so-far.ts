import {
  type LanguageConversationCompletionInput,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { MAX_SPOKEN_SECONDS } from "@zoonk/core/language/conversations/conversation-turn-limits";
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
  examCuesSent: number;
  metLabels: string[];
  spokenMs: number;
  turns: TranscriptTurn[];
};

export function newCallSoFar(conversation: LanguageConversationView): CallSoFar {
  return {
    connectionId: null,
    examCuesSent: 0,
    metLabels: (conversation.objectives ?? [])
      .filter((objective) => objective.met)
      .map((objective) => objective.label),
    spokenMs: 0,
    turns: [],
  };
}

/** Earlier turns lose their transcript, so the next session's words start turns of their own. */
export function carryCallSoFar({
  before,
  connectionId,
  examCuesSent,
  live,
  metLabels,
  spokenMs,
  turns,
}: CallSoFar & { before: CallSoFar; live: boolean }): CallSoFar {
  if (!live && before.connectionId === null) {
    return startCallOver(before);
  }

  return {
    connectionId: connectionId ?? before.connectionId,
    examCuesSent,
    metLabels,
    spokenMs: before.spokenMs + spokenMs,
    turns: joinTurns(turns).map((turn) => ({ ...turn, startMs: null, transcriptId: null })),
  };
}

/** The goals stay met: the server keeps them for the conversation, whichever call met them. */
export function startCallOver(before: CallSoFar): CallSoFar {
  return {
    connectionId: null,
    examCuesSent: 0,
    metLabels: before.metLabels,
    spokenMs: 0,
    turns: [],
  };
}

export function toCallCompletion({
  connectionId,
  spokenMs,
  turns,
}: CallSoFar): Omit<LanguageConversationCompletionInput, "timeZone"> | null {
  if (!connectionId) {
    return null;
  }

  return {
    connectionId,
    spokenSeconds: Math.min(MAX_SPOKEN_SECONDS, Math.round(spokenMs / MS_PER_SECOND)),
    turns: toConversationTurns(turns),
  };
}
