import { getNumber, getString, isJsonObject } from "@zoonk/utils/json";
import {
  type LiveCallEvent,
  type LiveCallSpeaker,
  type LiveCallWire,
  type WireStep,
} from "./live-call-wire";

/**
 * GPT-Live never says a turn ended, so the character's is over once words stopped this long. The
 * learner's come back 1.3 to 1.8 s late (measured), and an exchange isn't over without them.
 */
const TURN_SETTLED_MS = 2000;

/** Words said after a pause this long come without the space that parts them from the last ones. */
const UTTERANCE_PAUSE_MS = 1000;

/**
 * Measured: GPT-Live now and then takes the opening cue without saying anything. It's sent once
 * more this long after its acknowledgment; sent before that, the character greets twice.
 */
const OPENING_RETRY_MS = 5000;
const OPENING_TRIES = 2;

/** GPT-Live asks the app to look things up, and waits in silence for an answer. */
const NOTHING_TO_LOOK_UP = "Nothing to look up: answer from your role and your notes.";

type Channel = "commentary" | "instructions" | "thinking";

type Heard = { endMs: number; stretch: number; startMs: number };

type Opening = { heardAt: number | null; text: string; tries: number };

function append({
  channel,
  delegationId = null,
  eventId,
  text,
}: {
  channel: Channel;
  delegationId?: string | null;
  eventId?: string;
  text: string;
}): string {
  return JSON.stringify({
    content: text,
    delegation_id: delegationId,
    ...(eventId && { event_id: eventId }),
    type: `session.${channel}.append`,
  });
}

function openingId(tries: number) {
  return `opening-${tries}`;
}

function answerLookup(event: unknown, lookup: string): string[] {
  const delegation = isJsonObject(event) ? event.delegation : null;
  const delegationId = getString(delegation, "id");

  return delegationId ? [append({ channel: "thinking", delegationId, text: lookup })] : [];
}

/**
 * GPT-Live has no "turn done" event, sends the learner's words up to two seconds late, often after
 * the character already answered them, and wants its lookups answered. All of that stays in here.
 */
export function createGptLiveWire({ lookup = NOTHING_TO_LOOK_UP } = {}): LiveCallWire & {
  /** Something the character knows from now on, and says nothing about. */
  tell: (text: string) => string;
} {
  const heard: Record<LiveCallSpeaker, Heard | null> = { character: null, learner: null };
  /** When the exchange's latest words came, while the character's turn is on. */
  let turnAt: number | null = null;
  let opening: Opening | null = null;
  let asked = false;
  /** Whose greeting was dropped: `since` starts the wait for the character's answer instead. */
  let skipped: { since: number | null } | null = null;
  let note: string | null = null;

  /** Instructions are taken in without a word, so the note only waits for the character's turn. */
  const sendNoteBetweenTurns = (): WireStep => {
    if (note === null || turnAt !== null || opening || skipped) {
      return { events: [], replies: [] };
    }

    const message = append({ channel: "instructions", text: note });
    note = null;
    return { events: [{ type: "lastReplyNext" }], replies: [message] };
  };

  /** The learner spoke or wrote first: the greeting would talk over them, so nobody waits for it. */
  const dropOpening = () => {
    skipped ??= opening && { since: null };
    opening = null;
  };

  const readWords = (event: unknown, speaker: LiveCallSpeaker, at: number): LiveCallEvent[] => {
    const text = getString(event, "delta");
    const startMs = getNumber(event, "start_ms");

    if (!text || startMs === null) {
      return [];
    }

    const last = heard[speaker];
    const paused = last !== null && startMs - last.endMs >= UTTERANCE_PAUSE_MS;
    const stretch = (last?.stretch ?? 0) + (paused ? 1 : 0);
    const id = `${speaker}-${stretch}`;
    const words: LiveCallEvent = { id, order: startMs, speaker, text, type: "words" };
    const answered = heard.character !== null && startMs < heard.character.startMs;
    heard[speaker] = { endMs: getNumber(event, "end_ms") ?? startMs, startMs, stretch };

    if (speaker === "learner") {
      dropOpening();
      // Late words of an exchange the character is already answering, not the learner's next ones.
      turnAt = turnAt !== null && answered ? at : turnAt;
      return [words];
    }

    const starts = turnAt === null;
    turnAt = at;
    opening = null;
    skipped = null;
    return starts ? [{ type: "turnStarted" }, words] : [words];
  };

  const acknowledge = (event: unknown, at: number) => {
    if (opening && getString(event, "client_event_id") === openingId(opening.tries)) {
      opening = { ...opening, heardAt: at };
    }
  };

  /** The call waits for the greeting's turn, so one that no answer replaces still ends. */
  const releaseGreeting = ({ since }: { since: number | null }, at: number): WireStep => {
    if (since === null || at - since < OPENING_RETRY_MS) {
      skipped = { since: since ?? at };
      return { events: [], replies: [] };
    }

    skipped = null;
    return { events: [{ type: "turnEnded" }], replies: [] };
  };

  const retryOpening = (at: number): WireStep => {
    if (!opening || opening.heardAt === null || at - opening.heardAt < OPENING_RETRY_MS) {
      return { events: [], replies: [] };
    }

    if (opening.tries >= OPENING_TRIES) {
      opening = null;
      return { events: [{ type: "turnEnded" }], replies: [] };
    }

    const { text } = opening;
    const tries = opening.tries + 1;
    opening = { heardAt: null, text, tries };

    return {
      events: [],
      replies: [append({ channel: "commentary", eventId: openingId(tries), text })],
    };
  };

  const settle = (at: number): WireStep => {
    if (skipped) {
      return releaseGreeting(skipped, at);
    }

    if (turnAt !== null && at - turnAt >= TURN_SETTLED_MS) {
      turnAt = null;
      return { events: [{ type: "turnEnded" }], replies: [] };
    }

    return retryOpening(at);
  };

  return {
    instruct: (text) => append({ channel: "instructions", text }),
    lastReply: (text) => {
      note = text;
      return sendNoteBetweenTurns();
    },
    read: (message, at) => {
      const event: unknown = JSON.parse(message);

      switch (getString(event, "type") ?? "") {
        case "session.started":
          return { events: [{ type: "connected" }], replies: [] };
        case "session.closed":
          return { events: [{ type: "closed" }], replies: [] };
        case "session.input_transcript.delta":
          return { events: readWords(event, "learner", at), replies: [] };
        case "session.output_transcript.delta":
          return { events: readWords(event, "character", at), replies: [] };
        case "session.delegation.created":
          return { events: [], replies: answerLookup(event, lookup) };
        case "session.commentary.appended":
          acknowledge(event, at);
          return { events: [], replies: [] };
        default:
          return { events: [], replies: [] };
      }
    },
    reply: (text) => {
      dropOpening();
      return { events: [], replies: [append({ channel: "commentary", text })] };
    },
    say: (text) => {
      // The first thing the character is asked to say is the call's opening.
      if (!asked) {
        asked = true;
        opening = { heardAt: null, text, tries: 1 };
        return append({ channel: "commentary", eventId: openingId(1), text });
      }

      dropOpening();
      return append({ channel: "commentary", text });
    },
    tell: (text) => append({ channel: "thinking", text }),
    tick: (at) => {
      const settled = settle(at);
      const noted = sendNoteBetweenTurns();

      return {
        events: [...settled.events, ...noted.events],
        replies: [...settled.replies, ...noted.replies],
      };
    },
  };
}
