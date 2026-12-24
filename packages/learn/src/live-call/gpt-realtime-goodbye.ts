import { type LiveCallWire, type WireStep } from "./live-call-wire";

/** Our server may still add to what the character answered for this long. */
const MORE_WORDS_MS = 3000;

/**
 * The goodbye of a call on GPT Realtime. The character's answer to the person's last line comes out
 * whole first, with whatever our server adds to it, so no line goes without what it changed.
 */
export function withGoodbye(wire: Omit<LiveCallWire, "lastReply" | "reply">): LiveCallWire {
  let goodbye: string | null = null;
  /** What they said since it was asked for. `overAt`: when the character was done with it. */
  let line: { overAt: number | null } | null = null;

  const follow = (step: WireStep, at: number): WireStep => {
    for (const { type } of step.events) {
      if (type === "lineOver" || (line && type === "turnStarted")) {
        line = { overAt: null };
      }

      if (line && type === "turnEnded") {
        line = { overAt: at };
      }
    }

    return step;
  };

  const takeGoodbye = (at: number): string | null => {
    const overAt = line?.overAt ?? null;
    const taken = overAt !== null && at - overAt >= MORE_WORDS_MS ? goodbye : null;
    goodbye = taken === null ? goodbye : null;
    return taken;
  };

  return {
    ...wire,
    lastReply: (text) => {
      goodbye = text;
      line = null;
      return { events: [], replies: [] };
    },
    read: (message, at) => follow(wire.read(message, at), at),
    reply: (text) => {
      line = { overAt: null };
      return { events: [], replies: [wire.say(text)].flat() };
    },
    say: (text, options) => {
      // Any other words are the goodbye itself, or come instead of it.
      goodbye = options?.isForLastLine ? goodbye : null;
      return wire.say(text, options);
    },
    tick: (at) => {
      const step = follow(wire.tick(at), at);
      const words = takeGoodbye(at);

      return words === null
        ? step
        : {
            events: [...step.events, { type: "lastReplyNext" }],
            replies: [...step.replies, wire.say(words)].flat(),
          };
    },
  };
}
