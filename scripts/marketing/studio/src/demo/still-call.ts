import { type ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type ComponentProps } from "react";

type LiveCall = ComponentProps<typeof ConversationLive>["call"];

const ignore = () => null;
const empty = () => Promise.resolve(null);

/** The app's call screen in the middle of a call that nothing connects. */
export function toStillCall({
  characterSpeaking = false,
  elapsedSeconds,
  metLabels = [],
  turns,
}: Pick<LiveCall, "elapsedSeconds" | "turns"> & {
  characterSpeaking?: boolean;
  metLabels?: string[];
}): LiveCall {
  return {
    continuing: false,
    elapsedSeconds,
    end: ignore,
    error: null,
    finish: empty,
    getCallSoFar: () => ({
      connectionId: null,
      examCuesSent: 0,
      metLabels,
      spokenMs: elapsedSeconds * MS_PER_SECOND,
      turns: turns.map((turn) => ({ ...turn, startMs: null, transcriptId: null })),
    }),
    leave: ignore,
    limit: null,
    metLabels,
    micBlocked: false,
    microphoneProblem: null,
    muted: false,
    onTyping: ignore,
    phase: "live",
    reconnecting: false,
    sendText: ignore,
    settle: empty,
    start: () => Promise.resolve(),
    toggleMute: ignore,
    turn: {
      characterSpeaking,
      greeted: true,
      learnerSpeaking: false,
      quietHint: false,
      reason: null,
      saidGoodbye: false,
      spokeOutLoud: true,
    },
    turns,
  };
}
