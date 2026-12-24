import { type ConversationTurn } from "@zoonk/core/language/conversations/conversation-contract";
import {
  MAX_CONVERSATION_TURNS,
  MAX_CONVERSATION_TURN_LENGTH,
} from "@zoonk/core/language/conversations/conversation-turn-limits";
import { type LiveCallEvent } from "./live-call-wire";

/**
 * Words as they came, which `toConversationTurns` joins into turns. `transcriptId`: the stretch of
 * speech they belong to. `order`: higher for speech that started later. Both are null for a typed
 * reply or an earlier connection's turn.
 */
export type TranscriptTurn = ConversationTurn & {
  order: number | null;
  transcriptId: string | null;
};

/** Late words go before what was said after them, but never past a typed reply. */
export function addWords(
  turns: readonly TranscriptTurn[],
  { id, order, speaker, text }: Omit<Extract<LiveCallEvent, { type: "words" }>, "type">,
): TranscriptTurn[] {
  const before = turns.findLastIndex((turn) => turn.order === null || turn.order <= order) + 1;

  return turns.toSpliced(before, 0, { order, speaker, text, transcriptId: id });
}

/** Words of one stretch carry their own spaces; a new stretch from the same speaker may not. */
function getJoint(last: TranscriptTurn, next: TranscriptTurn): string {
  const spaced = /\s$/u.test(last.text) || /^\s/u.test(next.text);
  return last.transcriptId === next.transcriptId || spaced ? "" : " ";
}

/** Whatever a speaker said before the other one spoke is one turn; a typed reply stands alone. */
export function joinTurns(turns: readonly TranscriptTurn[]): TranscriptTurn[] {
  return turns.reduce<TranscriptTurn[]>((joined, turn) => {
    const last = joined.at(-1);

    if (last?.speaker !== turn.speaker || !last.transcriptId || !turn.transcriptId) {
      joined.push(turn);
    } else {
      joined.splice(-1, 1, { ...turn, text: `${last.text}${getJoint(last, turn)}${turn.text}` });
    }

    return joined;
  }, []);
}

export function addTypedReply(turns: readonly TranscriptTurn[], text: string): TranscriptTurn[] {
  return [...turns, { order: null, speaker: "learner", text, transcriptId: null }];
}

export function toConversationTurns(turns: readonly TranscriptTurn[]): ConversationTurn[] {
  return joinTurns(turns)
    .map((turn) => ({
      speaker: turn.speaker,
      text: turn.text.trim().slice(0, MAX_CONVERSATION_TURN_LENGTH),
    }))
    .filter((turn) => turn.text.length > 0)
    .slice(-MAX_CONVERSATION_TURNS);
}
