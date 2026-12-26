import { type ConversationTurn } from "../../language/_utils/conversation-transcript";

/** Every reply bills the call so far again, so only its most recent turns go. */
const MAX_TOKENS = 8192;

/** A token is at least one UTF-8 byte, so bytes bound it; each turn adds its own framing. */
const TURN_TOKENS = 8;

const encoder = new TextEncoder();

function countTokens(text: string): number {
  return encoder.encode(text).length + TURN_TOKENS;
}

function toStep({ speaker, text }: ConversationTurn) {
  return {
    content: [{ text, type: "text" as const }],
    type: speaker === "learner" ? ("user_input" as const) : ("model_output" as const),
  };
}

export function getGeminiLiveStartupInput(turns: readonly ConversationTurn[]) {
  const tokens = turns.map((turn) => countTokens(turn.text));

  const start = turns.findIndex(
    (_turn, index) => tokens.slice(index).reduce((total, count) => total + count, 0) <= MAX_TOKENS,
  );

  return start === -1 ? [] : turns.slice(start).map((turn) => toStep(turn));
}
