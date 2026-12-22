import { type ConversationTurn } from "@zoonk/core/language/conversations/conversation-contract";
import {
  MAX_CONVERSATION_TURNS,
  MAX_CONVERSATION_TURN_LENGTH,
} from "@zoonk/core/language/conversations/conversation-turn-limits";

/** `transcriptId`: the transcript its words come from; null for a typed reply or an earlier call. */
export type TranscriptTurn = ConversationTurn & { transcriptId: string | null };

/** Words of one transcript carry their own spaces; a new one from the same speaker doesn't. */
export function addWords(
  turns: readonly TranscriptTurn[],
  { id, speaker, text }: { id: string; speaker: ConversationTurn["speaker"]; text: string },
): TranscriptTurn[] {
  const last = turns.at(-1);

  if (last?.speaker !== speaker || last.transcriptId === null) {
    return [...turns, { speaker, text, transcriptId: id }];
  }

  const joint = last.transcriptId === id ? "" : " ";

  return [
    ...turns.slice(0, -1),
    { speaker, text: `${last.text}${joint}${text}`, transcriptId: id },
  ];
}

export function addTypedReply(turns: readonly TranscriptTurn[], text: string): TranscriptTurn[] {
  return [...turns, { speaker: "learner", text, transcriptId: null }];
}

export function toConversationTurns(turns: readonly TranscriptTurn[]): ConversationTurn[] {
  return turns
    .map((turn) => ({
      speaker: turn.speaker,
      text: turn.text.trim().slice(0, MAX_CONVERSATION_TURN_LENGTH),
    }))
    .filter((turn) => turn.text.length > 0)
    .slice(-MAX_CONVERSATION_TURNS);
}
